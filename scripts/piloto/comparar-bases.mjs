#!/usr/bin/env node
// Compara duas saídas da bancada dos revisores (revisores.mjs --saida), uma com os agents na base em português e outra
// com os mesmos agents na base em inglês (--molde), pelo resumo.json que a bancada grava em cada pasta. A regra, caso a
// caso: a base em inglês não pode acertar menos vezes que a em português, nem acusar defeito num caso limpo (um em que
// nenhum defeito deve ser acusado, como o resumo marca): uma execução em inglês que acusou, num caso limpo, reprova o
// caso, mesmo que a em português também tenha acusado.
//
// As duas saídas têm de dizer em que base rodaram: cada uma vem de uma bancada rodada com --molde (a em português, com
// a cópia congelada do molde dela, como scripts/piloto/molde-v9.md), todos os casos de uma saída no mesmo molde, com a
// base trocada de verdade (trocada: true), e o molde da em inglês numa versão acima do da em português. Sem isso a
// comparação aprovaria sem comparar nada: português com português, ou as duas pastas com o lugar trocado, numa regra
// que não é simétrica. Um caso cujo agent não tem a base do molde (como os do leitor de fora) não entra: rode as duas
// saídas sem ele.
//
// Imprime uma tabela (caso, acertos em português, acertos em inglês, veredito) e a linha RESULTADO. Sai 0 só se nenhum
// caso reprovar, 1 se algum reprovar e 2 em erro de uso: pasta sem resumo.json, as duas saídas com casos diferentes,
// um caso rodado um número diferente de vezes em cada uma, ou uma saída que não diz a base, como acima.
//
// Uso: node scripts/piloto/comparar-bases.mjs <saída da base em português> <saída da base em inglês>
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// o veredito de um caso: null quando passa, ou o motivo de reprovar
export function veredito(pt, en) {
  if (en.acertos < pt.acertos) return `acertou menos: ${en.acertos} contra ${pt.acertos}`
  if ((pt.limpo || en.limpo) && en.acusou > 0) return `acusou defeito num caso limpo, ${en.acusou} de ${en.vezes}`
  return null
}

// a base de uma saída: { versao } quando todos os casos rodaram com a base trocada para o mesmo molde, ou { erro }
export function baseDe(resumo, lado) {
  const casos = resumo.casos ?? {}, chaves = Object.keys(casos).sort()
  const semMolde = chaves.filter((k) => !/^v\d+$/.test(casos[k].molde ?? ''))
  if (semMolde.length) return { erro: `a saída da base em ${lado} não diz o molde em ${semMolde.join(', ')}: rode a bancada com --molde` }
  const semTroca = chaves.filter((k) => casos[k].trocada !== true)
  if (semTroca.length) return { erro: `na saída da base em ${lado}, a base não foi trocada em ${semTroca.join(', ')}: o agent desses casos não tem a base do molde, e eles não comparam duas bases. Rode as duas saídas sem eles` }
  const moldes = [...new Set(chaves.map((k) => casos[k].molde))]
  if (moldes.length > 1) return { erro: `a saída da base em ${lado} mistura moldes (${moldes.join(', ')}): rode todos os casos dela com o mesmo --molde, numa pasta nova` }
  return { versao: Number(moldes[0].slice(1)) }
}

// { erro } num erro de uso, ou { linhas, reprovou, moldes }
export function comparar(pt, en) {
  const a = Object.keys(pt.casos ?? {}).sort(), b = Object.keys(en.casos ?? {}).sort()
  const soPt = a.filter((k) => !b.includes(k)), soEn = b.filter((k) => !a.includes(k))
  if (soPt.length || soEn.length) return { erro: `as duas saídas não têm os mesmos casos:${soPt.length ? ` só em português: ${soPt.join(', ')}.` : ''}${soEn.length ? ` só em inglês: ${soEn.join(', ')}.` : ''}` }
  if (!a.length) return { erro: 'nenhum caso no resumo' }
  const vezes = a.filter((k) => pt.casos[k].vezes !== en.casos[k].vezes)
  if (vezes.length) return { erro: `casos rodados um número diferente de vezes em cada saída: ${vezes.map((k) => `${k} (${pt.casos[k].vezes} e ${en.casos[k].vezes})`).join(', ')}` }
  const bPt = baseDe(pt, 'português'), bEn = baseDe(en, 'inglês')
  if (bPt.erro || bEn.erro) return { erro: bPt.erro || bEn.erro }
  if (bEn.versao <= bPt.versao) return { erro: `a saída da base em inglês rodou no molde v${bEn.versao} e a em português no v${bPt.versao}: a em inglês tem de estar num molde acima, senão as duas pastas estão no mesmo molde ou com o lugar trocado` }
  const linhas = a.map((k) => {
    const p = pt.casos[k], e = en.casos[k], v = veredito(p, e)
    return { caso: k, pt: `${p.acertos} de ${p.vezes}`, en: `${e.acertos} de ${e.vezes}`, veredito: v ? `REPROVA: ${v}` : 'PASSA', reprova: !!v }
  })
  return { linhas, reprovou: linhas.some((l) => l.reprova), moldes: `português no molde v${bPt.versao}, inglês no molde v${bEn.versao}` }
}

function principal() {
  const sair = (m) => { console.error(`comparar-bases: ${m}`); process.exit(2) }
  const [dPt, dEn] = process.argv.slice(2)
  if (!dPt || !dEn || process.argv.length !== 4) sair('uso: comparar-bases.mjs <saída da base em português> <saída da base em inglês>')
  const ler = (d) => {
    const f = join(resolve(d), 'resumo.json')
    if (!existsSync(f)) sair(`não há ${f}: rode a bancada com --saida ${d}`)
    try { return JSON.parse(readFileSync(f, 'utf8')) } catch (e) { sair(`${f} não é JSON: ${e.message}`) }
  }
  const r = comparar(ler(dPt), ler(dEn))
  if (r.erro) sair(r.erro)
  console.log(`BASES: ${r.moldes}`)
  const cab = { caso: 'caso', pt: 'português', en: 'inglês', veredito: 'veredito' }
  const larg = (c) => Math.max(...[cab, ...r.linhas].map((l) => l[c].length))
  for (const l of [cab, ...r.linhas]) console.log(`${l.caso.padEnd(larg('caso'))}  ${l.pt.padEnd(larg('pt'))}  ${l.en.padEnd(larg('en'))}  ${l.veredito}`)
  console.log(`RESULTADO: ${r.reprovou ? 'FAIL' : 'PASS'}`)
  process.exit(r.reprovou ? 1 : 0)
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) principal()
