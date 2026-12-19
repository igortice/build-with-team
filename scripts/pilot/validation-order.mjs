#!/usr/bin/env node
// Confere a ordem da validação em dois níveis, pelo log de ferramentas do driver: o validar-final (a suíte inteira) roda
// na linha de base, antes da primeira chamada de revisor, e de novo depois da última resposta de revisor, antes do aceite;
// entre as rodadas, a validação do laço é só o validar (o rápido). É uma regra de ordem, e não de contagem.
//
// node validation-order.mjs <log>.ferramentas.jsonl <regex do validar-final> <regex do validar> [<team.md>]
//   O team.md (padrão: .agents/team/team.md, na pasta em que roda, que no conferir é o projeto) diz se o time tem
//   validar-final. Sem ele, a ordem dos dois níveis não se aplica: sai 0 e diz isso, como num projeto antigo.
// No contrato do taxa, as regex pegam o comando rodado (no começo, depois de ; && | ou de uma variável de ambiente), e não
// quem só o cita, como um grep ou um echo.
//
// Contam só as chamadas do laço, sem pai: um revisor também roda testes, e o comando dele vem com o pai (no Claude, o
// parent_tool_use_id; o Codex não manda os comandos dos agents). Uma chamada barrada pelo modo de permissão não conta.
// A suíte entre as rodadas só vale logo depois de uma rodada em que todos deram PASS, sem correção nem validar no meio
// (é a do fim, quando todos aprovaram), ou logo depois de outra suíte que falhou (a correção da falha da suíte, como o
// laço manda). O PASS da rodada vem das respostas dos revisores no log; o Codex não as manda, e lá vale só o resto.
// Sai 0 com a ordem certa, 1 com o que falhou, 2 em erro de uso.
import { readFileSync } from 'node:fs'

const [arquivo, completo, rapido, team = '.agents/team/team.md'] = process.argv.slice(2)
if (!arquivo || !completo || !rapido) { console.error('use: validation-order.mjs <ferramentas.jsonl> <regex do validar-final> <regex do validar> [<team.md>]'); process.exit(2) }
let doTime
try { doTime = readFileSync(team, 'utf8') } catch { console.log(`não achei o ${team}: não sei se o time tem validar-final`); process.exit(1) }
if (!/^validar-final:/m.test(doTime)) { console.log(`o ${team} não tem validar-final: a ordem dos dois níveis não se aplica, e o laço roda só o validar`); process.exit(0) }
let linhas
try { linhas = readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch (e) { console.error(`não li ${arquivo}: ${e.message}`); process.exit(1) }

// como o conferir: tudo o que roda comando, e o que edita arquivo
const SHELL = /^(Bash|PowerShell|Monitor|command_execution)$|__ctx_(batch|batch_execute|execute|execute_file)$/
const EDITA = /^(Edit|Write|MultiEdit|NotebookEdit|file_change)$/
const REVISOR = /team[-_](revisor|lente)[-_]/
const ACEITE = /team[-_]aceite/
const negados = new Set(linhas.filter((l) => l.ferramenta === 'falhou' && /negado/.test(l.motivo ?? '')).map((l) => l.id))
const falhas = new Set(linhas.filter((l) => l.ferramenta === 'falhou').map((l) => l.id))
const doLaco = (l) => !l.pai && !negados.has(l.id)
const agenteDe = (l) => (['Agent', 'Task'].includes(l.ferramenta) ? l.agente ?? '' : l.ferramenta === 'collab_tool_call' ? l.entrada ?? '' : '')
const indices = (f) => linhas.map((l, i) => (f(l) ? i : -1)).filter((i) => i >= 0)

const reC = new RegExp(completo, 'm'), reR = new RegExp(rapido, 'm') // ^ vale por linha: um comando pode ter várias
const suites = indices((l) => doLaco(l) && SHELL.test(l.ferramenta) && reC.test(l.entrada ?? ''))
const rapidos = indices((l) => doLaco(l) && SHELL.test(l.ferramenta) && reR.test(l.entrada ?? '') && !reC.test(l.entrada ?? ''))
const edicoes = indices((l) => doLaco(l) && EDITA.test(l.ferramenta))
const chamadas = indices((l) => REVISOR.test(agenteDe(l)))
const eventos = indices((l) => REVISOR.test(agenteDe(l)) || (l.ferramenta === 'resultado' && REVISOR.test(l.agente ?? '')))
const aceites = indices((l) => ACEITE.test(agenteDe(l)))
const falhou = (i) => falhas.has(linhas[i].id) || linhas[i].erro === true
const respostas = indices((l) => l.ferramenta === 'resultado' && REVISOR.test(l.agente ?? ''))

const erros = []
if (!chamadas.length) erros.push('nenhuma chamada de revisor no log: não dá para provar a ordem')
else {
  const primeira = chamadas[0], ultima = eventos.at(-1)
  if (!suites.some((i) => i < primeira)) erros.push('a suíte inteira não rodou antes da primeira chamada de revisor (a linha de base)')
  const fim = suites.filter((i) => i > ultima)
  const aceite = aceites.find((i) => i > ultima)
  if (!fim.length) erros.push('a suíte inteira não rodou depois da última resposta de revisor')
  else if (aceite !== undefined && fim[0] > aceite) erros.push('a suíte inteira do fim rodou só depois do aceite')
  for (const i of suites.filter((k) => k > primeira && k < ultima)) {
    const antes = suites.filter((k) => k < i).at(-1)
    const rodada = eventos.filter((k) => k < i).at(-1)
    const noMeio = (xs) => xs.some((k) => k > rodada && k < i)
    if (antes !== undefined && falhou(antes) && antes > rodada) continue // corrigindo a falha da suíte
    // a rodada que terminou antes desta suíte: as respostas desde a última ação do laço antes das chamadas dela
    const acao = [...edicoes, ...rapidos, ...suites].filter((k) => k < rodada && k < (chamadas.filter((c) => c <= rodada).at(-1) ?? rodada)).sort((a, b) => a - b).at(-1) ?? -1
    const daRodada = respostas.filter((k) => k > acao && k < i)
    const todosPass = !respostas.length || (daRodada.length > 0 && daRodada.every((k) => /^\s*VERDICT:\s*PASS\b/.test(linhas[k].texto ?? '')))
    if (!noMeio(edicoes) && !noMeio(rapidos) && todosPass) continue // a suíte do fim de uma rodada em que todos aprovaram
    if (!todosPass && !noMeio(edicoes) && !noMeio(rapidos)) { erros.push(`a suíte inteira rodou depois de uma rodada que não terminou com todos PASS (turno ${linhas[i].turno})`); continue }
    erros.push(`a suíte inteira rodou entre as rodadas como validação de uma correção (${String(linhas[i].entrada).slice(0, 80)}, turno ${linhas[i].turno})`)
  }
}
if (!rapidos.length) erros.push('o validar (o rápido) não rodou como validação do laço')

if (erros.length) { for (const e of erros) console.log(e); process.exit(1) }
console.log(`ordem certa: ${suites.length} da suíte inteira e ${rapidos.length} do rápido, pelo laço`)
