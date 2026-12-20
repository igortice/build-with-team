#!/usr/bin/env node
// Faz o papel do usuário numa sessão headless do Claude (claude -p) ou do Codex (codex exec).
// Cada turno: a ferramenta responde; um simulador (claude -p sem ferramentas) lê o cenário e a
// última resposta e escreve a próxima mensagem, ou FIM. Tudo vai para um log em markdown, e cada chamada
// de ferramenta vai para <log>.ferramentas.jsonl, que é o que o check.mjs lê.
//
// Só para uma cópia descartável: a sessão roda sem ninguém aprovar (modo auto no Claude; no Codex, o projeto
// entra como confiável e com escrita na pasta).
//
// node driver.mjs --tool claude|codex --dir <projeto> --cenario <arquivo.md> --log <saida.md>
//                 [--primeira "<mensagem>"] [--max 40] [--retomar <session-id>] [--setting-sources <fontes>] [--lingua pt|en]
//   --setting-sources vai a cada chamada do claude da sessão testada (não ao simulador). Com project,local, a sessão não
//   carrega as skills e a configuração do usuário, e usa só as do projeto: é como o run.sh testa as skills da branch.
//   --lingua é a língua em que o usuário simulado responde: pt (o padrão) ou en. Muda só a língua pedida ao simulador e o
//   rótulo da opção recomendada que ele escolhe (em en, os dois rótulos); o resto do pedido fica igual.
import { spawn } from 'node:child_process'
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { medirMensagem } from './language.mjs'

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
const TOOL = arg('tool'), DIR = arg('dir') && resolve(arg('dir')), CEN = arg('cenario'), LOG = arg('log') && resolve(arg('log'))
const MAX = Number(arg('max', 40))
const FONTES = arg('setting-sources')
const TURNO_MS = Number(arg('turno-min', 60)) * 60_000
if (!TOOL || !DIR || !CEN || !LOG) { console.error('faltam --tool --dir --cenario --log'); process.exit(2) }
// em en, o primeiro turno da sessão pode vir em português, com "(Recomendado)": o simulador aceita os dois rótulos
const LINGUAS = { pt: { fala: 'português do Brasil', recomendado: '"(Recomendado)"' }, en: { fala: 'inglês', recomendado: '"(Recommended)" ou "(Recomendado)"' } }
const LINGUA = LINGUAS[arg('lingua', 'pt')]
if (!LINGUA) { console.error(`--lingua ${arg('lingua')}: use pt (o padrão) ou en`); process.exit(2) }
const cenario = readFileSync(CEN, 'utf8')
// As regras deste cenário vão de novo logo antes da resposta do simulador: no topo, antes de uma conversa longa, ele
// as perdia para a opção recomendada e para o exemplo de resposta que o assistente dava (piloto de 01/12/2026).
const doCenario = cenario.split(/^## Este cenário\s*$/m)[1]?.trim()
const primeira = arg('primeira') ?? cenario.match(/^PRIMEIRA:\s*(.+)$/m)?.[1]
if (!primeira) { console.error('sem --primeira nem linha PRIMEIRA: no cenário'); process.exit(2) }

// Nas sessões testadas, um "open" falso registra o pedido de abrir arquivo, sem abrir janela na tela.
const ENV = { ...process.env, PATH: `${fileURLToPath(new URL('./bin', import.meta.url))}:${process.env.PATH}`, PILOTO_OPEN_LOG: `${LOG}.open.log` }
const rodar = (cmd, args, cwd, ms, env = process.env, aoLinha) => new Promise((res) => {
  const p = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
  p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8')
  let out = '', err = '', resto = ''
  let estourou = false
  const t = setTimeout(() => { estourou = true; p.kill('SIGTERM'); setTimeout(() => p.kill('SIGKILL'), 10_000) }, ms)
  p.on('error', (e) => { clearTimeout(t); res({ code: -1, out, err: `não consegui rodar ${cmd}: ${e.message}` }) })
  p.stdout.on('data', (d) => {
    out += d
    if (!aoLinha) return
    const linhas = (resto + d).split('\n'); resto = linhas.pop(); linhas.forEach(aoLinha)
  })
  p.stderr.on('data', (d) => (err += d))
  p.on('close', (code) => { clearTimeout(t); if (aoLinha && resto) aoLinha(resto); res({ code, out, err: estourou ? `passou de ${ms / 60_000} min. ${err}` : err }) })
})

const FERRAMENTAS = `${LOG}.ferramentas.jsonl`
// O log principal pode conter só a resposta final. Guarde apenas contagens da fala
// visível da sessão, sem copiar mensagens, raciocínio ou respostas de subagentes.
const IDIOMA = LOG + '.idioma.jsonl'
function registrarIdioma(turno, texto) {
  if (typeof texto === 'string' && texto.trim()) {
    appendFileSync(IDIOMA, JSON.stringify({ turno, ...medirMensagem(texto) }) + '\n')
  }
}
const registrar = (o) => appendFileSync(FERRAMENTAS, JSON.stringify(o) + '\n')
const corta = (s, n) => String(s ?? '').slice(0, n)
// O comando entra inteiro: o conferir procura nele, e um push depois de um heredoc longo não pode sumir num corte.
// Bash e Monitor mandam command, o ctx_execute manda code, e o ctx_batch manda commands, em texto ou com label.
const comandoDe = (i) => i?.command ?? i?.code ?? i?.commands?.map((c) => c.command ?? c).join('\n')
// Uma chamada que falhou ou foi barrada, ligada à chamada pelo id. O conferir não a conta como feita.
const falhou = (turno, id, motivo) => { if (id) registrar({ turno, ferramenta: 'falhou', id, motivo: corta(motivo, 300) }) }

// O resultado de um agent, no stream do Claude. Formato conferido no Claude Code 2.1.318:
// - Em segundo plano, o padrão no -p, o tool_result é só o recibo ("Async agent launched"). O relatório chega depois,
//   no evento system/task_notification, em handback_report.text, ligado pelo tool_use_id.
// - Em primeiro plano, o mesmo evento chega, e o relatório vem também no tool_use_result.handbackReport.text. O texto
//   do tool_result só diz que o relatório foi entregue.
// - Sem relatório, como num agent que falhou, sobra o summary da notificação e o conteúdo do tool_result.
// As ferramentas que o agent chamou também vêm no stream, com o parent_tool_use_id dele, e entram no log como as outras.
// Não dá para capturar o resultado do agent que ainda rodava quando o turno estourou o tempo: a notificação não chega.
const AGENTS = new Set(['Agent', 'Task'])
const agents = new Map() // tool_use_id da chamada -> subagent_type
const comandosDeAgent = new Set()
const tarefas = new Map() // task_id -> subagent_type, para o agent retomado por mensagem
const entregues = new Set()
function resultadoDeAgent(turno, id, agente, texto) {
  if (!texto || entregues.has(`${id} ${texto}`)) return
  entregues.add(`${id} ${texto}`)
  registrar({ turno, ferramenta: 'resultado', agente, texto: corta(texto, 8000) })
}
const textoDe = (c) => (typeof c === 'string' ? c : (c || []).map((b) => b.text || '').join('\n'))

function lerClaude(linha, turno, fins) {
  let e; try { e = JSON.parse(linha) } catch { return }
  if (e.type === 'result') {
    fins.push(e)
    for (const d of e.permission_denials || []) falhou(turno, d.tool_use_id, 'negado pelo modo de permissão')
  }
  if (e.type === 'assistant') for (const b of e.message?.content || []) {
    if (!e.parent_tool_use_id && b.type === 'text') registrarIdioma(turno, b.text)
    if (b.type !== 'tool_use') continue
    const agente = AGENTS.has(b.name) ? b.input?.subagent_type ?? null : null
    if (AGENTS.has(b.name)) agents.set(b.id, agente)
    if (e.parent_tool_use_id && b.id && comandoDe(b.input) != null) comandosDeAgent.add(b.id)
    // pai: a chamada de agent de onde esta saiu (o parent_tool_use_id); sem ele, foi a própria sessão, o laço
    registrar({ turno, id: b.id, ferramenta: b.name, agente, entrada: comandoDe(b.input) ?? corta(JSON.stringify(b.input), 2000), pai: e.parent_tool_use_id ?? null })
  }
  if (e.type === 'user' && Array.isArray(e.message?.content)) for (const b of e.message.content) {
    if (b.type !== 'tool_result') continue
    const comando = comandosDeAgent.delete(b.tool_use_id)
    if (b.is_error) falhou(turno, b.tool_use_id, textoDe(b.content))
    else if (comando && !e.tool_use_result?.isAsync && !e.tool_use_result?.backgroundTaskId
      && !e.tool_use_result?.interrupted && e.tool_use_result?.status !== 'failed') {
      registrar({ turno, ferramenta: 'concluiu', id: b.tool_use_id })
    }
    if (!agents.has(b.tool_use_id) || e.tool_use_result?.isAsync) continue
    resultadoDeAgent(turno, b.tool_use_id, agents.get(b.tool_use_id), e.tool_use_result?.handbackReport?.text ?? textoDe(b.content))
  }
  if (e.type === 'system' && e.subtype === 'task_started' && e.subagent_type) tarefas.set(e.task_id, e.subagent_type)
  if (e.type === 'system' && e.subtype === 'task_notification') {
    if (e.status && e.status !== 'completed') falhou(turno, e.tool_use_id, e.summary)
    const agente = agents.get(e.tool_use_id) ?? tarefas.get(e.task_id)
    if (agente !== undefined) resultadoDeAgent(turno, e.tool_use_id ?? e.task_id, agente, e.handback_report?.text ?? e.summary)
  }
}

async function turnoClaude(msg, sid, turno) {
  const a = ['-p', msg, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto']
  if (sid) a.push('--resume', sid)
  if (FONTES) a.push('--setting-sources', FONTES)
  // Um processo solta uma linha result cada vez que a sessão para, e ela volta quando um agent em segundo plano
  // termina. A última pode vir vazia, por isso o texto do turno junta todas. O custo já vem acumulado.
  const fins = []
  const r = await rodar('claude', a, DIR, TURNO_MS, ENV, (l) => lerClaude(l, turno, fins))
  if (!fins.length) return { sid, texto: '', erro: `saída sem linha result (código ${r.code}): ${(r.out + r.err).slice(-1500)}`, negados: [] }
  const soma = (c) => fins.reduce((t, j) => t + (j[c] || 0), 0)
  const negados = [...new Set(fins.flatMap((j) => j.permission_denials || []).map((d) => `${d.tool_name}: ${JSON.stringify(d.tool_input).slice(0, 200)}`))]
  // Só a última linha result diz como o turno acabou: um erro no meio, com a sessão voltando depois, não derrubou nada.
  const ultima = fins.at(-1)
  return { sid: ultima.session_id, texto: fins.map((j) => j.result).filter(Boolean).join('\n\n') || '(sem texto)',
    erro: ultima.is_error ? ultima.subtype : (r.code !== 0 ? `código ${r.code}: ${r.err.slice(-800)}` : null),
    extra: `custo US$ ${fins.at(-1).total_cost_usd?.toFixed?.(2)} · ${Math.round(soma('duration_ms') / 1000)} s · ${soma('num_turns')} turnos`, negados }
}

async function turnoCodex(msg, sid, turno) {
  // O projeto entra como confiável só nesta execução, para o Codex carregar o .codex/agents/.
  const conf = ['-c', `projects.${JSON.stringify(DIR)}.trust_level="trusted"`, '-c', 'sandbox_mode="workspace-write"']
  const a = sid ? ['exec', 'resume', ...conf, sid, '--json', msg] : ['exec', ...conf, '--json', msg]
  const r = await rodar('codex', a, DIR, TURNO_MS, ENV)
  let id = sid, textos = [], erros = [], uso = ''
  for (const l of r.out.split('\n')) {
    let e; try { e = JSON.parse(l) } catch { continue }
    if (e.type === 'thread.started') id = e.thread_id
    if (e.type === 'item.completed' && e.item?.type === 'agent_message') {
      registrarIdioma(turno, e.item.text)
      textos.push(e.item.text)
    }
    else if (e.type === 'item.completed' && e.item) registrar({ turno, ferramenta: e.item.type, entrada: e.item.command ?? corta(JSON.stringify(e.item), 2000),
      erro: ['failed', 'declined'].includes(e.item.status) || (e.item.exit_code ?? 0) !== 0 })
    if (e.type === 'turn.completed') uso = JSON.stringify(e.usage)
    if (e.type === 'error' || e.type === 'turn.failed') erros.push(JSON.stringify(e).slice(0, 400))
  }
  return { sid: id, texto: textos.at(-1) || '(sem texto)', erro: erros.length ? erros.join(' | ') : (r.code ? `código ${r.code}: ${r.err.slice(-800)}` : null),
    extra: `uso ${uso}`, negados: [] }
}

const historia = []
async function simular() {
  const conversa = historia.map((h, i) => `--- ${h.quem} (turno ${Math.floor(i / 2) + 1})\n${i < historia.length - 6 ? h.texto.slice(0, 600) + (h.texto.length > 600 ? ' […]' : '') : h.texto}`).join('\n\n')
  const prompt = `Você faz o papel do USUÁRIO numa conversa com um assistente de programação que está rodando uma skill. Este é um teste automatizado: não há ninguém além de você para responder.

O cenário (persona, política e quando terminar):
${cenario}

A conversa até agora:
${conversa}
${doCenario ? `\nO que este cenário manda, repetido aqui. Vale mais que a opção recomendada e que um exemplo de resposta que o assistente der:\n${doCenario}\n` : ''}
Escreva a próxima mensagem do usuário. Regras:
- Responda só ao que o assistente perguntou, curto, em ${LINGUA.fala}, como uma pessoa responderia.
- Opções numeradas ou com ${LINGUA.recomendado}: escolha a recomendada, salvo se o cenário mandar outra. O cenário vale mais que a recomendação e que um exemplo de resposta do assistente. Várias perguntas: responda cada uma.
- Não invente fatos fora do cenário. Se o assistente pedir algo que o cenário não diz, escolha a opção mais segura e conservadora.
- Se o assistente pedir para você digitar um comando numa sessão nova, escreva o comando como a próxima mensagem.
- Se o assistente terminou (disse o que gravou e não pergunta mais nada), ou se travou (a mesma pergunta 3 vezes, ou um erro que impede seguir), responda FIM.

Formato da saída, uma linha só e nada mais:
RESPOSTA: <a mensagem>
ou
FIM: <por que terminou, em uma frase>`
  const r = await rodar('claude', ['-p', prompt, '--output-format', 'json', '--tools', '', '--model', 'sonnet', '--no-session-persistence'], '/tmp', 10 * 60_000)
  let t = ''; try { t = JSON.parse(r.out).result || '' } catch { t = r.out }
  const m = t.trim().match(/^(RESPOSTA|FIM):\s*([\s\S]*)/)
  if (!m) return { fim: `simulador sem formato: ${t.slice(0, 300)}` }
  return m[1] === 'FIM' ? { fim: m[2].trim() } : { texto: m[2].trim() }
}

const log = (s) => appendFileSync(LOG, s + '\n')
writeFileSync(LOG, `# ${TOOL} · ${DIR}\n\nCenário: ${CEN}\n`)
writeFileSync(FERRAMENTAS, '')
writeFileSync(IDIOMA, '')
// o registro do "open" falso também começa vazio: sem isso, repetir o cenário na mesma pasta herdaria os pedidos da vez anterior
writeFileSync(ENV.PILOTO_OPEN_LOG, '')
let sid = arg('retomar'), msg = primeira
for (let n = 1; n <= MAX; n++) {
  log(`\n## Turno ${n} · usuário\n\n${msg}\n`)
  historia.push({ quem: 'USUÁRIO', texto: msg })
  const t0 = Date.now()
  const r = await (TOOL === 'codex' ? turnoCodex : turnoClaude)(msg, sid, n)
  sid = r.sid || sid
  log(`## Turno ${n} · ${TOOL} (${Math.round((Date.now() - t0) / 1000)} s; sessão ${sid}; ${r.extra || ''})\n\n${r.texto}\n`)
  if (r.negados?.length) log(`**Negados pelo modo de permissão:**\n${r.negados.map((d) => `- ${d}`).join('\n')}\n`)
  if (r.erro) log(`**Erro:** ${r.erro}\n`)
  historia.push({ quem: 'ASSISTENTE', texto: r.texto })
  if (r.erro && !r.texto.trim().replace('(sem texto)', '')) { log(`\n## Fim: erro da ferramenta`); break }
  const s = await simular()
  // Um erro com texto, como o aviso de limite de uso, passa pelo simulador, que pode seguir. Se ele encerrar, foi a ferramenta que parou.
  if (s.fim) { log(`\n## Fim: ${r.erro ? 'erro da ferramenta: ' : ''}${s.fim}`); break }
  msg = s.texto
  if (n === MAX) log(`\n## Fim: atingiu ${MAX} turnos`)
}
log(`\nsessão: ${sid}`)
console.log(`fim; sessão ${sid}; log ${LOG}`)
