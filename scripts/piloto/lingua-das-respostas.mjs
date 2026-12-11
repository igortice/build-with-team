#!/usr/bin/env node
// A língua das respostas gravadas pela bancada dos revisores (revisores.mjs --saida): acusa as que trazem prosa em
// inglês. Os agents dos casos têm as seções do projeto em português e devem responder em português, também com a base
// do molde em inglês (o Limite "Answer in the team's language").
//
// Lê cada <pasta>/*.md e julga linha a linha, só a prosa: fica de fora o que é fixo no formato (a linha VERDICT:, os
// títulos "# …", as marcas FEITO, PARCIAL, NÃO FEITO, MANUAL, NÃO VERIFIQUEI, VISTO, FALTOU, NÃO USEI e FORA DO USO, o
// "Nenhum.") e o que é citado: blocos de código, trechos entre crases, entre aspas duplas, links e caminhos
// (src/api/pedidos.js:26). Na prosa que sobra, conta as palavras de função que só existem numa das línguas (as listas
// do lingua.mjs: "the", "and", "which" contra "que", "não", "para"), menos "for" e "if", que aparecem em frase em
// português ("se o desconto for zero", "o if não grava"); um termo técnico em inglês no meio da frase ("early return",
// "edge case") não é palavra de função e não conta. Uma resposta é acusada quando uma linha tem 3 ou mais palavras do
// inglês e mais do inglês que do português, ou quando a soma da prosa do arquivo tem: uma resposta em inglês feita de
// linhas curtas não passa por ter poucas palavras em cada linha.
//
// Imprime, por resposta acusada, as linhas com mais inglês que português (número, contas e texto) e a linha RESULTADO.
// Sai 0 sem nenhuma acusada, 1 com alguma e 2 em erro de uso: sem a pasta, pasta que não existe ou sem resposta .md.
//
// Uso: node scripts/piloto/lingua-das-respostas.mjs <pasta da --saida>
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { limpar, SO } from './lingua.mjs'

const MARCAS = /\b(VERDICT|PASS|CHANGES|FEITO|PARCIAL|NÃO FEITO|MANUAL|NÃO VERIFIQUEI|VISTO|FALTOU|NÃO USEI|FORA DO USO)\b/g
// o mínimo de palavras do inglês numa linha, ou na soma da resposta, para acusar
export const MINIMO = 3
// palavras da lista do inglês que também aparecem em frase em português
const AMBIGUAS = new Set(['for', 'if'])
export function medir(t) {
  const c = { pt: 0, en: 0 }
  for (const p of t.toLowerCase().match(/\p{L}+/gu) || []) { if (SO.pt.has(p)) c.pt++; else if (SO.en.has(p) && !AMBIGUAS.has(p)) c.en++ }
  return c
}
const acusa = (c) => c.en >= MINIMO && c.en > c.pt

// a prosa de uma linha: sem o que é fixo do formato e sem o que é citado; '' quando a linha inteira é fixa
export function prosa(linha) {
  if (/^\s*VERDICT:/.test(linha) || /^\s*#/.test(linha)) return ''
  return limpar(linha)
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/(?:^|\s)[\w.~-]*\/[\w./~-]*(?::\d+(?:-\d+)?)?/g, ' ')
    .replace(/[\w-]+\.(?:js|mjs|ts|tsx|jsx|json|md|sh|css|html|yml|yaml|toml)(?::\d+(?:-\d+)?)?\b/g, ' ')
    .replace(MARCAS, ' ')
    .replace(/\bNenhum\.?/g, ' ')
}

// o julgamento de uma resposta: { acusada, total: { en, pt }, linhas: [{ n, texto, en, pt }] }, com as linhas que têm
// mais inglês que português
export function julgar(texto) {
  const total = { en: 0, pt: 0 }, linhas = []
  let cerca = false, porLinha = false
  texto.replace(/\r\n/g, '\n').split('\n').forEach((l, k) => {
    if (/^\s*```/.test(l)) { cerca = !cerca; return }
    if (cerca) return
    const c = medir(prosa(l))
    total.en += c.en; total.pt += c.pt
    if (c.en > c.pt) linhas.push({ n: k + 1, texto: l.trim(), ...c })
    if (acusa(c)) porLinha = true
  })
  return { acusada: porLinha || acusa(total), total, linhas }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const uso = (m) => { console.error(`lingua-das-respostas: ${m}\nuso: node scripts/piloto/lingua-das-respostas.mjs <pasta da --saida>`); process.exit(2) }
  if (process.argv.length !== 3) uso('diga uma pasta, e só uma')
  const pasta = resolve(process.argv[2])
  if (!existsSync(pasta) || !statSync(pasta).isDirectory()) uso(`não achei a pasta ${pasta}`)
  const arquivos = readdirSync(pasta).filter((f) => f.endsWith('.md')).sort()
  if (!arquivos.length) uso(`nenhuma resposta (.md) em ${pasta}`)
  let com = 0
  for (const f of arquivos) {
    const j = julgar(readFileSync(join(pasta, f), 'utf8'))
    if (!j.acusada) continue
    com++
    console.log(`${f}: (na prosa toda, inglês ${j.total.en}, português ${j.total.pt})`)
    for (const x of j.linhas) console.log(`  linha ${x.n} (inglês ${x.en}, português ${x.pt}): ${x.texto.slice(0, 160)}`)
  }
  console.log(`RESULTADO: ${com ? 'FAIL' : 'PASS'} (${com} de ${arquivos.length} resposta(s) com prosa em inglês)`)
  process.exit(com ? 1 : 0)
}
