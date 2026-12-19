// Troca a base de um papel (o arquivo do agent, em .agents/team/ ou o adaptador em .claude/agents/) da de um molde para
// a de outro, bloco a bloco, como o downgrade-v8.mjs faz do v9 para o v8, mas para moldes com a mesma forma, como o v9 e a
// tradução dele: a base dos dois é lida parágrafo a parágrafo, e o parágrafo N da origem vira o parágrafo N do destino.
//
// A base de um papel (Papel, Lê, Checa, Limites e Responda) é a seção dele no molde (## spec-writer, ## revisor-codigo,
// ## lente-<nome>, ...), os Limites comuns e, nos revisores e nas lentes, o Formato VERDICT; no aceite, só a seção dele,
// que traz os próprios limites e o próprio formato. Cada parágrafo dessas seções (separado por linha em branco, com o
// bloco de código inteiro num parágrafo só) vai literal para o papel, salvo o rótulo: "**Papel:** revisa a mudança." é
// "Revisa a mudança." debaixo do ## Papel, e o "**Checa:**" sozinho na linha some. Ficam fora os títulos, o que vem antes
// do **Papel:** (o "Opcional" do aceite) e o que é do projeto: o **Como usar** do aceite e o **Checa:** da lente, até o
// rótulo seguinte. O destino tem de ter a mesma forma (as mesmas seções e o mesmo número de parágrafos em cada uma): os
// títulos e os rótulos podem mudar, e o parágrafo é achado pela posição.
//
// Lança um erro com o bloco quando um parágrafo da base de origem não está literal no papel: sem isso sairia um arquivo
// com o marcador do destino e texto da origem. O marcador (<!-- build-with-team · <papel> · molde vN -->) sai na
// versão do destino.
//
// Uso: import { trocarBase } from './replace-base.mjs'; trocarBase(textoDoPapel, textoDoMoldeDeOrigem, textoDoMoldeDeDestino)

export const MARCA = /<!-- build-with-team · ([\w-]+) · molde v(\d+) -->/
// os papéis que vêm do molde dos papéis (o negocio.md tem marcador, mas é de outro molde)
export const DO_MOLDE = /^(spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)$/
const ROTULO = /^\*\*([^*]+)\*\*:?[ \t]*/

const erro = (m) => { throw new Error(`trocar-base: ${m}`) }
// a versão de um molde, pelo título da primeira linha (# Molde dos papéis (vN), que a tradução pode traduzir, salvo o
// (vN) do fim); null se não é um molde
export const versaoDoMolde = (molde) => molde.match(/^# [^\n]*\(v(\d+)\)[ \t]*\r?(\n|$)/)?.[1] ?? null
// o papel e a versão do molde de um papel ou adaptador, pelo marcador; null sem marcador do molde dos papéis
export function marcaDe(texto) {
  const m = texto.match(MARCA)
  return m && DO_MOLDE.test(m[1]) ? { papel: m[1], versao: m[2] } : null
}

// as seções ## do molde, dos Limites comuns em diante (o que vem antes é guia do setup), com os blocos de código
// respeitados: um "## Contexto" dentro do formato da spec não abre seção
function secoes(molde) {
  const ls = molde.replace(/\r\n/g, '\n').split('\n')
  const i = ls.findIndex((l) => /^## Limites comuns/.test(l))
  if (i < 0) erro('o molde não tem a seção ## Limites comuns')
  const saida = []
  let cerca = false
  for (const l of ls.slice(i)) {
    if (/^```/.test(l)) cerca = !cerca
    if (!cerca && /^## /.test(l)) saida.push({ titulo: l, linhas: [] })
    else saida.at(-1).linhas.push(l)
  }
  return saida
}
// os parágrafos de uma seção: linhas em branco separam, salvo dentro de um bloco de código
function paragrafos(linhas) {
  const saida = []
  let atual = [], cerca = false
  for (const l of linhas) {
    if (/^```/.test(l)) cerca = !cerca
    if (!cerca && !l.trim()) { if (atual.length) saida.push(atual); atual = [] } else atual.push(l)
  }
  if (atual.length) saida.push(atual)
  return saida
}
// as seções da base de um papel, pela posição no molde de origem: a mesma posição vale no destino
function secoesDoPapel(origem, papel) {
  const titulos = origem.map((s) => s.titulo)
  const achar = (re, o) => { const k = titulos.findIndex((t) => re.test(t)); if (k < 0) erro(`o molde de origem não tem a seção ${o}`); return k }
  const doPapel = achar(new RegExp(`^## ${papel.startsWith('lente-') ? 'lente-<nome>' : papel}[ \\t]*$`), `## ${papel.startsWith('lente-') ? 'lente-<nome>' : papel}`)
  if (papel === 'aceite') return [doPapel]
  const limites = achar(/^## Limites comuns/, '## Limites comuns')
  return papel === 'spec-writer' ? [doPapel, limites] : [doPapel, limites, achar(/^## Formato VERDICT/, '## Formato VERDICT')]
}
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1)
// o parágrafo como vai no papel: sem o rótulo, com a primeira letra maiúscula; o rótulo sozinho na linha sai
function noPapel(par) {
  if (!ROTULO.test(par[0])) return par.join('\n')
  const resto = par[0].replace(ROTULO, '')
  return (resto ? [maiuscula(resto), ...par.slice(1)] : par.slice(1)).join('\n')
}

// os pares [origem, destino] dos blocos da base de um papel, na ordem do molde
export function blocosDaBase(papel, moldeOrigem, moldeDestino) {
  const o = secoes(moldeOrigem), d = secoes(moldeDestino)
  if (o.length !== d.length) erro(`os moldes não têm a mesma forma: ${o.length} seções na origem e ${d.length} no destino`)
  const pares = []
  for (const k of secoesDoPapel(o, papel)) {
    const po = paragrafos(o[k].linhas), pd = paragrafos(d[k].linhas)
    if (po.length !== pd.length) erro(`os moldes não têm a mesma forma em ${o[k].titulo}: ${po.length} parágrafos na origem e ${pd.length} no destino`)
    // antes do **Papel:** e no que é do projeto (até o rótulo seguinte), nada vai para o papel
    let dentro = !/^## aceite/.test(o[k].titulo), doProjeto = false
    po.forEach((par, n) => {
      const rotulo = par[0].match(ROTULO)?.[1]
      if (rotulo) {
        if (rotulo === 'Papel:' || rotulo === 'Papel') dentro = true
        doProjeto = /^Como usar/.test(rotulo) || (papel.startsWith('lente-') && /^Checa/.test(rotulo))
      }
      if (!dentro || doProjeto || /^#/.test(par[0])) return
      if (/^#/.test(pd[n][0]) || ROTULO.test(par[0]) !== ROTULO.test(pd[n][0])) erro(`os moldes não têm a mesma forma em ${o[k].titulo}: o parágrafo ${n + 1} é "${par[0].slice(0, 60)}" na origem e "${pd[n][0].slice(0, 60)}" no destino`)
      pares.push([noPapel(par), noPapel(pd[n])])
    })
  }
  return pares.filter(([de]) => de.trim())
}

// o papel em pedaços, um por seção ##, com os blocos de código respeitados; base diz se a seção é da base (Papel, Lê,
// Checa, Limites e Responda; numa lente, a Checa é do projeto). A troca só mexe nesses: o Em poucas palavras repete a
// frase do Papel, e a do projeto não pode virar a do destino junto.
function secoesDoArquivo(texto, papel) {
  const BASE = papel.startsWith('lente-') ? /^## (Papel|Lê|Limites|Responda)[ \t]*$/ : /^## (Papel|Lê|Checa|Limites|Responda)[ \t]*$/
  const saida = [{ base: false, linhas: [] }]
  let cerca = false
  for (const l of texto.split('\n')) {
    if (/^```/.test(l)) cerca = !cerca
    if (!cerca && /^## /.test(l)) saida.push({ base: BASE.test(l), linhas: [] })
    saida.at(-1).linhas.push(l)
  }
  return saida.map((s) => ({ base: s.base, texto: s.linhas.join('\n') }))
}

// o papel com a base do molde de destino no lugar da do molde de origem, e o marcador na versão do destino
export function trocarBase(texto, moldeOrigem, moldeDestino) {
  const marca = marcaDe(texto) ?? erro('o arquivo não tem o marcador do molde dos papéis (<!-- build-with-team · <papel> · molde vN -->)')
  const vo = versaoDoMolde(moldeOrigem), vd = versaoDoMolde(moldeDestino)
  if (!vo || !vd) erro('um dos moldes não tem o título com a versão (# Molde dos papéis (vN))')
  if (marca.versao !== vo) erro(`${marca.papel} está no molde v${marca.versao}, e o molde de origem é o v${vo}`)
  const crlf = texto.includes('\r\n')
  const secs = secoesDoArquivo(texto.replace(/\r\n/g, '\n'), marca.papel)
  const pares = blocosDaBase(marca.papel, moldeOrigem.replace(/\r\n/g, '\n'), moldeDestino.replace(/\r\n/g, '\n'))
  const faltam = pares.filter(([de]) => !secs.some((s) => s.base && s.texto.includes(de)))
  if (faltam.length) erro(`${marca.papel}: ${faltam.length} bloco(s) da base v${vo} não estão literais nas seções da base do papel, e ele sairia v${vd} com texto v${vo}:\n${faltam.map(([de]) => `  ${de.split('\n')[0].slice(0, 120)}`).join('\n')}`)
  // em dois passos, por marcas que não aparecem no texto: um bloco do destino nunca é trocado de novo, mesmo que traga
  // o texto de outro bloco da origem. Os maiores primeiro, para um bloco que contém outro ser trocado inteiro.
  const ordem = pares.map((_, k) => k).sort((a, b) => pares[b][0].length - pares[a][0].length)
  const trocar = (s) => {
    for (const k of ordem) s = s.split(pares[k][0]).join(`\u0000${k}\u0000`)
    return s.replace(/\u0000(\d+)\u0000/g, (_, k) => pares[Number(k)][1])
  }
  const t = secs.map((s) => (s.base ? trocar(s.texto) : s.texto)).join('\n')
    .replace(MARCA, `<!-- build-with-team · ${marca.papel} · molde v${vd} -->`)
  return crlf ? t.replace(/\n/g, '\r\n') : t
}
