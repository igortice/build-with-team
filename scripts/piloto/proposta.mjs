#!/usr/bin/env node
// Confere, pelo log do driver, que uma proposta veio do assistente, e não do usuário simulado: algum turno do assistente
// casa com todas as regex --proposta, e nenhum turno do usuário antes dele casa com a --eco (o usuário que pediu antes).
//
// node proposta.mjs <log.md> --proposta <regex> [--proposta <regex> ...] --eco <regex>
// No contrato: comando: node "$RAIZ/scripts/piloto/proposta.mjs" "$LOG" --proposta '...' --eco '...'
// As regex ignoram maiúsculas, e ^ e $ valem por linha, como no conferir. Sai 0 com a proposta, 1 sem, 2 em erro de uso.
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const log = args[0]
const valores = (nome) => args.flatMap((a, i) => (a === `--${nome}` && args[i + 1] !== undefined ? [args[i + 1]] : []))
const propostas = valores('proposta').map((r) => new RegExp(r, 'im')), eco = valores('eco').map((r) => new RegExp(r, 'im'))[0]
if (!log || !propostas.length || !eco) { console.error('use: proposta.mjs <log.md> --proposta <regex> [--proposta <regex> ...] --eco <regex>'); process.exit(2) }
let texto
try { texto = readFileSync(log, 'utf8') } catch (e) { console.log(`não li ${log}: ${e.message}`); process.exit(1) }

// os turnos, em ordem, como o driver os grava: "## Turno N · usuário" e "## Turno N · <ferramenta> (…)"
const turnos = texto.split(/^(?=## Turno \d+ · )/m).slice(1).map((t) => ({
  usuario: /^## Turno \d+ · usuário/.test(t),
  texto: t.replace(/^.*\n/, '').split(/^## Fim:|^\*\*Negados pelo modo de permissão:\*\*|^\*\*Erro:\*\*/m)[0],
}))
const k = turnos.findIndex((t) => !t.usuario && propostas.every((r) => r.test(t.texto)))
if (k < 0) { console.log('nenhum turno do assistente traz a proposta'); process.exit(1) }
const antes = turnos.slice(0, k).findIndex((t) => t.usuario && eco.test(t.texto))
if (antes >= 0) { console.log('o usuário falou disso antes de o assistente propor: a proposta não veio dele'); process.exit(1) }
console.log(`a proposta veio do assistente, no turno ${turnos.slice(0, k + 1).filter((t) => t.usuario).length}`)
