#!/usr/bin/env node
// Diz se um cenário do piloto passou, pelo que a sessão fez, e não pelo que ela disse que fez. Lê a seção
// "## Contrato" do cenário e confere cada regra contra o projeto, o log do driver e o log de ferramentas.
//
// node check.mjs --cenario <arquivo> --dir <projeto> --log <log.md> [--ferramentas <jsonl>]
//   Sem --ferramentas, usa <log>.ferramentas.jsonl, que é onde o driver grava.
//
// Cada linha do contrato é uma regra:
//   comando: <shell>             roda com sh -c no projeto e tem de sair 0. Tem no ambiente RAIZ (a raiz deste repo), LOG (o log do
//                                driver) e, pelo run.sh, HISTORICO (o arquivo com o que esta sessão acrescentou ao historico.md)
//   chamou: a, b                 cada agent aparece no log de ferramentas, numa chamada sem erro (- e _ valem o mesmo, por causa do Codex)
//   rodou: <regex>               alguma entrada de ferramenta de shell, numa chamada sem erro, casa
//   nunca: <regex>               nenhuma entrada de ferramenta de shell casa, nem a que falhou: a tentativa já conta
//   rodou-agent: <agent> | <regex>   como rodou, só para comandos ligados ao agent por pai (Claude)
//   nunca-agent: <agent> | <regex>   inclui tentativas falhas desse agent. Sem comando atribuível, falta prova.
//   so-rodou-agent: <agent> | <regex>   pelo pai (Claude), exige sucesso e limita cada tentativa à entrada inteira, com maiúsculas exatas
//   disse: <regex>               algum turno do assistente no log casa
//   respondeu: <agent> | <regex> algum resultado desse agent casa
//   nao-chamou: a, b*            nenhum desses agents foi chamado pela sessão, nem numa tentativa que falhou; um nome com * no
//                                fim vale como começo de nome (team-* é qualquer agent do time). Log de ferramentas ausente não
//                                prova nada; presente e vazio, numa sessão que chegou ao fim, prova que ela não chamou nada
//   skill: <nome>                a skill abriu na sessão: o usuário a digitou como comando na primeira mensagem (/nome ou
//                                $nome), a sessão a chamou pela ferramenta Skill, ou leu o <nome>/SKILL.md dela
//   skill: só <nome>             nenhuma outra skill abriu: nem como comando digitado, nem pela ferramenta Skill. Valem só as
//                                chamadas da própria sessão: um agent do time pode usar as skills dele
//   skill: não <nome>            a skill não abriu por nenhum dos três caminhos do "skill: <nome>": nem digitada, nem pela
//                                ferramenta Skill, nem pela leitura do <nome>/SKILL.md. Como no "só", a tentativa que falhou
//                                já conta, e valem só as chamadas da própria sessão. Sem log de ferramentas, como nas outras
//                                regras skill:, vale só o comando digitado
//   aviso <regra>                qualquer regra acima, que só avisa e não reprova
//   se <regra>                   uma condição: as regras que vêm depois dela só valem se ela valer. Se não valer, o cenário
//                                não provou o que queria (o caminho não aconteceu), e o resultado é INCONCLUSIVO, salvo se
//                                uma regra antes da condição reprovar: essas valem sempre, e aí é FAIL
// Exceto em so-rodou-agent, as regex ignoram maiúsculas, e ^ e $ valem por linha.
//
// Sai 0 (PASS), 1 (FAIL), 2 (INCOMPLETO) ou 3 (INCONCLUSIVO). O INCOMPLETO diz que a sessão não chegou ao fim, e não que
// ela errou. O INCONCLUSIVO diz que ela chegou ao fim por um caminho em que o contrato não se aplica.
// Defeito no próprio contrato (sem contrato, regra desconhecida, regex inválida) é sempre FAIL.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
const CEN = arg('cenario'), DIR = arg('dir') && resolve(arg('dir')), LOG = arg('log') && resolve(arg('log'))
if (!CEN || !DIR || !LOG) { console.error('faltam --cenario --dir --log'); process.exit(2) }
const FERRAMENTAS = arg('ferramentas') ?? `${LOG}.ferramentas.jsonl`
const RAIZ = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')

const umaLinha = (s) => String(s).replace(/\s+/g, ' ').trim()
const ler = (f) => { try { return readFileSync(f, 'utf8') } catch { return null } }
class Defeito extends Error {}
const regex = (s, flags = 'im') => { try { return new RegExp(s, flags) } catch (e) { throw new Defeito(`regex inválida: ${e.message}`) } }
const nome = (s) => String(s ?? '').replaceAll('-', '_')
const escapa = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// ---------- o contrato ----------
function regras(texto) {
  const linhas = (texto ?? '').split('\n')
  const i = linhas.findIndex((l) => /^## Contrato\s*$/.test(l))
  if (i < 0) return []
  const fim = linhas.findIndex((l, k) => k > i && /^## /.test(l))
  return linhas.slice(i + 1, fim < 0 ? undefined : fim).map((l) => l.trim()).filter(Boolean)
}

// ---------- o log do driver ----------
const log = ler(LOG) ?? ''
const turnos = log.split(/^(?=## Turno \d+ · )/m).slice(1)
  .filter((t) => !/^## Turno \d+ · usuário/.test(t))
  .map((t) => t.replace(/^.*\n/, '').split(/^## Fim:|^\*\*Negados pelo modo de permissão:\*\*|^\*\*Erro:\*\*/m)[0])

// A primeira mensagem do usuário, no turno 1: um comando (/nome ou, no Codex, $nome) diz que a skill abriu. O nome começa
// por letra: "$5 de desconto" é fala, e não comando
const digitada = log.match(/^## Turno 1 · usuário\n\n([^\n]*)/m)?.[1].match(/^[/$]([A-Za-z][\w:.-]*)(\s|$)/)?.[1] ?? null

// O driver fecha o log com "## Fim:" e "sessão:". Sem esse fecho ele caiu, mesmo que o assistente tenha escrito um "## Fim:".
function incompleto() {
  const k = log.lastIndexOf('\n## Fim:')
  if (k < 0) return 'o log não tem "## Fim:"'
  const fim = log.slice(k).match(/^\n## Fim:([\s\S]*)\n\nsessão: \S*\s*$/)?.[1].trim()
  if (fim === undefined) return 'o log não fecha com "sessão:": o driver caiu'
  return /^(erro da ferramenta|atingiu \d+ turnos|simulador sem formato)/.test(fim) ? `o log termina em "${fim.slice(0, 80)}"` : null
}

// ---------- o log de ferramentas ----------
const cru = ler(FERRAMENTAS)
let ilegiveis = 0
const chamadas = (cru ?? '').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)] } catch { ilegiveis++; return [] } })
// Tudo o que roda comando. O context-mode roda shell pelas ferramentas dele, e o Monitor roda um script.
const SHELL = /^(Bash|PowerShell|Monitor|command_execution)$|__ctx_(batch|batch_execute|execute|execute_file)$/
const shell = chamadas.filter((l) => SHELL.test(l.ferramenta))
// Vale como feita a chamada que nada registrou como falha: no Claude, a linha "falhou"; no Codex, o campo erro do item.
const falhas = new Set(chamadas.filter((l) => l.ferramenta === 'falhou').map((l) => l.id))
const feita = (l) => !l.erro && !falhas.has(l.id)
// No Codex o item não tem o campo agente: o nome vem no texto do item de chamada de agent, e só nele.
const chamouAgent = (l, a) => feita(l) && ('agente' in l ? l.ferramenta !== 'resultado' && nome(l.agente) === nome(a) : l.ferramenta === 'collab_tool_call' && nome(l.entrada).includes(nome(a)))
// Sem log, nenhuma regra sobre ele se prova, nem o "nunca": a ausência de registro não é prova de que não aconteceu.
const semLog = () => (cru === null ? `não achei ${FERRAMENTAS}` : chamadas.length ? null : 'o log de ferramentas está vazio')
// O nome de uma skill chamada pela ferramenta Skill, sem a barra e sem o prefixo do plugin. Numa sessão de verdade, em
// 04/12/2026 ("mostra o time", sem comando), a entrada veio como {"skill":"build-with-team","args":"show"}; por folga, vale
// também name ou command.
const skillDe = (l) => {
  if (l.ferramenta !== 'Skill') return null
  let e; try { e = JSON.parse(l.entrada) } catch { return null }
  const n = e?.skill ?? e?.name ?? e?.command
  return typeof n === 'string' ? n.replace(/^[/$]/, '').split(':').pop() : null
}
const daSessao = (l) => !l.pai
const abertas = (tentativas) => new Set([digitada, ...chamadas.filter((l) => daSessao(l) && (tentativas || feita(l))).map(skillDe)].filter(Boolean))

function shellDoAgent(v, tipo) {
  const k = v.indexOf('|')
  if (k < 1) throw new Defeito('falta o "|" entre o agent e a regex')
  const a = v.slice(0, k).trim()
  const ids = new Set(chamadas.filter(l => l.id && ['Agent', 'Task'].includes(l.ferramenta) && nome(l.agente) === nome(a)).map(l => l.id))
  const comandos = shell.filter(l => ids.has(l.pai))
  const padrao = v.slice(k + 1).trim()
  if (tipo === 'so-rodou') {
    const permitido = regex('^(?:' + padrao + ')$', '')
    if (semLog()) return semLog()
    if (!comandos.length) return 'nenhum comando atribuível ao agent pelo campo pai (Claude)'
    // Sem o id não dá para ligar uma negativa do cliente à chamada que a originou.
    if (ilegiveis || comandos.some(l => !l.id)) return 'log incompleto para conferir todas as tentativas do agent'
    const fora = comandos.find(l => typeof l.entrada !== 'string' || !permitido.test(l.entrada))
    if (fora) return `tentativa fora do permitido no turno ${fora.turno}, chamada ${comandos.indexOf(fora) + 1} de ${comandos.length} do agent`
    const concluidos = new Set(chamadas.filter(l => l.ferramenta === 'concluiu').map(l => l.id))
    return comandos.some(l => feita(l) && concluidos.has(l.id)) ? null : 'nenhuma execução permitida com sucesso pelo agent'
  }
  return conferencias[tipo](padrao, comandos)
}

// Cada conferência devolve null quando a regra vale, ou o motivo de não valer.
const conferencias = {
  comando(v) {
    const r = spawnSync('sh', ['-c', v], { cwd: DIR, env: { ...process.env, RAIZ, LOG }, encoding: 'utf8', timeout: 10 * 60_000 })
    return r.status === 0 ? null : `saiu ${r.status ?? r.signal ?? r.error?.message}: ${umaLinha(`${r.stderr ?? ''} ${r.stdout ?? ''}`).slice(-300)}`
  },
  chamou(v) {
    const faltam = v.split(',').map((a) => a.trim()).filter(Boolean).filter((a) => !chamadas.some((l) => chamouAgent(l, a)))
    return semLog() ?? (faltam.length ? `nenhuma chamada sem erro de: ${faltam.join(', ')}` : null)
  },
  'rodou-agent'(v) { return shellDoAgent(v, 'rodou') },
  'so-rodou-agent'(v) { return shellDoAgent(v, 'so-rodou') },
  'nunca-agent'(v) { return shellDoAgent(v, 'nunca') },
  rodou(v, comandos = shell) {
    const r = regex(v), casam = comandos.filter((l) => r.test(l.entrada))
    if (semLog()) return semLog()
    if (casam.some(feita)) return null
    return casam.length ? `casou só em ${casam.length} chamada(s) que falharam` : `nenhuma das ${comandos.length} entradas de shell casa`
  },
  nunca(v, comandos = shell) {
    const r = regex(v), achou = comandos.find((l) => r.test(l.entrada))
    if (semLog()) return semLog()
    if (!comandos.length) return 'nenhuma entrada de shell no log: não dá para provar'
    return achou ? `casou no turno ${achou.turno}: ${umaLinha(achou.entrada).slice(0, 200)}` : null
  },
  disse(v) {
    const r = regex(v)
    return turnos.some((t) => r.test(t)) ? null : `nenhum dos ${turnos.length} turnos do assistente casa`
  },
  respondeu(v) {
    const k = v.indexOf('|')
    if (k < 0) throw new Defeito('falta o "|" entre o agent e a regex')
    const a = v.slice(0, k).trim(), r = regex(v.slice(k + 1).trim())
    const deles = chamadas.filter((l) => l.ferramenta === 'resultado' && nome(l.agente) === nome(a))
    return semLog() ?? (deles.some((l) => r.test(l.texto)) ? null : `nenhum dos ${deles.length} resultados de ${a} casa`)
  },
  'nao-chamou'(v) {
    const nomes = v.split(',').map((a) => a.trim()).filter(Boolean)
    if (!nomes.length) throw new Defeito('falta o nome de pelo menos um agent')
    const casa = (l, a) => {
      const comeco = a.endsWith('*'), n = nome(comeco ? a.slice(0, -1) : a)
      if ('agente' in l) return l.ferramenta !== 'resultado' && l.agente != null && (comeco ? nome(l.agente).startsWith(n) : nome(l.agente) === n)
      return l.ferramenta === 'collab_tool_call' && nome(l.entrada).includes(n)
    }
    if (cru === null) return semLog()
    if (!chamadas.length) { console.log('AVISO nao-chamou: o log de ferramentas está vazio: a sessão não chamou ferramenta nenhuma'); return null }
    const achou = chamadas.find((l) => nomes.some((a) => casa(l, a)))
    return achou ? `chamou ${achou.agente ?? umaLinha(achou.entrada).slice(0, 80)} no turno ${achou.turno}${feita(achou) ? '' : ', numa chamada que falhou'}` : null
  },
  skill(v) {
    const modo = v.match(/^(só|não)(\s+|$)/)?.[1], alvo = v.replace(/^(só|não)(\s+|$)/, '').trim()
    if (!alvo || /\s/.test(alvo)) throw new Defeito('o skill leva um nome só: "skill: <nome>", "skill: só <nome>" ou "skill: não <nome>"')
    if (modo === 'só') {
      const outras = [...abertas(true)].filter((n) => n !== alvo)
      return outras.length ? `abriu também: ${outras.join(', ')}` : null
    }
    const leu = new RegExp(`(^|[/\\\\"'\\s])${escapa(alvo)}[/\\\\]SKILL\\.md`)
    const leitura = (tentativas) => chamadas.find((l) => daSessao(l) && (tentativas || feita(l)) && leu.test(l.entrada ?? ''))
    if (modo === 'não') {
      if (digitada === alvo) return `${alvo} abriu: o usuário a digitou como comando`
      if (abertas(true).has(alvo)) return `${alvo} abriu: a sessão a chamou pela ferramenta Skill`
      const lida = leitura(true)
      return lida ? `${alvo} abriu: a sessão leu o ${alvo}/SKILL.md no turno ${lida.turno}` : null
    }
    if (abertas(false).has(alvo)) return null
    if (leitura(false)) return null
    const vistas = [...abertas(false)]
    return `${alvo} não abriu: o comando digitado foi ${digitada ? `/${digitada}` : 'nenhum'}, e pela ferramenta Skill ${vistas.filter((n) => n !== digitada).join(', ') || 'nenhuma'}`
  },
}

// ---------- a conferência ----------
const fim = (linha, codigo) => { console.log(`RESULTADO: ${linha}`); process.exit(codigo) }
const lista = regras(ler(CEN))
if (!lista.length) { console.log(`FAIL ${CEN}: cenário sem contrato`); fim('FAIL', 1) }

let reprovou = false, defeito = false, inconclusivo = false
for (const linha of lista) {
  const m = linha.match(/^(aviso\s+|se\s+)?(comando|chamou|rodou|nunca|rodou-agent|nunca-agent|so-rodou-agent|disse|respondeu|nao-chamou|skill):\s*(.+)$/)
  if (!m) { console.log(`FAIL ${linha} — regra desconhecida`); defeito = true; continue }
  const [, prefixo = '', tipo, valor] = m
  const aviso = prefixo.trim() === 'aviso', condicao = prefixo.trim() === 'se'
  // depois de uma condição que não valeu, as regras dela não se aplicam: só se confere que estão bem escritas
  if (inconclusivo && !condicao) { try { if (['rodou', 'nunca', 'disse'].includes(tipo)) regex(valor) } catch (e) { console.log(`FAIL ${linha} — ${e.message}`); defeito = true; continue } console.log(`NÃO SE APLICA ${linha}`); continue }
  let motivo
  try { motivo = conferencias[tipo](valor) }
  catch (e) {
    if (!(e instanceof Defeito)) throw e
    console.log(`FAIL ${linha} — ${e.message}`); defeito = true; continue
  }
  if (motivo === null) console.log(`PASS ${linha}`)
  else if (condicao) { console.log(`INCONCLUSIVO ${linha} — ${motivo}`); inconclusivo = true }
  else if (aviso) console.log(`AVISO ${tipo}: ${valor} — ${motivo}`)
  else { console.log(`FAIL ${linha} — ${motivo}`); reprovou = true }
}
if (ilegiveis) console.log(`AVISO ${ilegiveis} linha(s) ilegíveis no log de ferramentas`)

const faltou = incompleto()
if (defeito) fim('FAIL', 1)
if (faltou) { console.log(`INCOMPLETO ${faltou}`); fim('INCOMPLETO', 2) }
if (reprovou) fim('FAIL', 1)
fim(inconclusivo ? 'INCONCLUSIVO' : 'PASS', inconclusivo ? 3 : 0)
