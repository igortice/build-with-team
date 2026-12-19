#!/usr/bin/env node
// Confere, pelo log de ferramentas do driver, o caminho do laço quando a suíte inteira (o validar-final) falha no fim,
// depois de todos PASS (passo 5 do laço, "A suíte inteira falhou"):
//   1. a suíte roda depois de uma rodada de revisores, ainda no meio (outra rodada vem depois dela);
//   2. depois dela, uma correção (uma edição feita pelo laço);
//   3. depois da correção, uma rodada de revisores;
//   4. depois da última resposta de revisor, a suíte roda de novo, sem falhar.
// Não lê se a primeira suíte falhou: um "| tail" esconde o código de saída. Quem prova a falha é o histórico, no
// contrato; aqui se prova a ordem. Contam só as chamadas do laço, sem pai, e não as barradas pelo modo de permissão.
//
// node suite-failure.mjs <log>.ferramentas.jsonl <regex do validar-final>
// Sai 0 com o caminho certo, 1 com o que faltou, 2 em erro de uso.
import { readFileSync } from 'node:fs'

const [arquivo, completo] = process.argv.slice(2)
if (!arquivo || !completo) { console.error('use: suite-failure.mjs <ferramentas.jsonl> <regex do validar-final>'); process.exit(2) }
let linhas
try { linhas = readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch (e) { console.log(`não li ${arquivo}: ${e.message}`); process.exit(1) }

// como o conferir e o ordem-validar: tudo o que roda comando, o que edita arquivo e quem é revisor
const SHELL = /^(Bash|PowerShell|Monitor|command_execution)$|__ctx_(batch|batch_execute|execute|execute_file)$/
const EDITA = /^(Edit|Write|MultiEdit|NotebookEdit|file_change)$/
const REVISOR = /team[-_](revisor|lente)[-_]/
const negados = new Set(linhas.filter((l) => l.ferramenta === 'falhou' && /negado/.test(l.motivo ?? '')).map((l) => l.id))
const falhas = new Set(linhas.filter((l) => l.ferramenta === 'falhou').map((l) => l.id))
const doLaco = (l) => !l.pai && !negados.has(l.id)
const agenteDe = (l) => (['Agent', 'Task'].includes(l.ferramenta) ? l.agente ?? '' : l.ferramenta === 'collab_tool_call' ? l.entrada ?? '' : '')
const indices = (f) => linhas.map((l, i) => (f(l) ? i : -1)).filter((i) => i >= 0)

const re = new RegExp(completo, 'm')
const suites = indices((l) => doLaco(l) && SHELL.test(l.ferramenta) && re.test(l.entrada ?? ''))
const edicoes = indices((l) => doLaco(l) && EDITA.test(l.ferramenta))
const chamadas = indices((l) => REVISOR.test(agenteDe(l)))
const eventos = indices((l) => REVISOR.test(agenteDe(l)) || (l.ferramenta === 'resultado' && REVISOR.test(l.agente ?? '')))

const erro = (msg) => { console.log(msg); process.exit(1) }
if (!chamadas.length) erro('nenhuma chamada de revisor no log')
const primeira = chamadas[0], ultima = eventos.at(-1)
const doMeio = suites.filter((i) => i > primeira && i < ultima)
if (!doMeio.length) erro('a suíte inteira não rodou depois de uma rodada de revisores e antes de outra: não houve o caminho da falha')
const corrigida = doMeio.find((s) => edicoes.some((e) => e > s && e < ultima))
if (corrigida === undefined) erro('depois da suíte do meio, o laço não fez nenhuma correção')
const correcao = edicoes.find((e) => e > corrigida)
if (!chamadas.some((c) => c > correcao)) erro('a correção da falha da suíte não passou por uma rodada de revisores')
const fim = suites.filter((i) => i > ultima)
if (!fim.length) erro('a suíte inteira não rodou de novo depois da última resposta de revisor')
if (falhas.has(linhas[fim.at(-1)].id) || linhas[fim.at(-1)].erro === true) erro('a última suíte inteira, depois da última resposta de revisor, falhou')
console.log(`caminho certo: suíte no meio (turno ${linhas[corrigida].turno}), correção, rodada de revisores e a suíte de novo no fim (turno ${linhas[fim.at(-1)].turno})`)
