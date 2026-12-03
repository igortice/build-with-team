#!/usr/bin/env node
// Rebaixa o time gravado num projeto do piloto para o molde v8, como um time criado antes da v9, para o cenário subir.
// Recusa, antes de mexer, um time em que o montar.mjs --conferir não passa, como um com a base v9 cortada num papel.
// Em cada papel de .agents/team/ (e no adaptador dele em .claude/agents/ e .codex/agents/), troca o texto da base v9
// pelo da v8, bloco a bloco, a partir da cópia congelada do molde v8 (molde-v8.md) e do molde de hoje
// (skills/build-with-team-setup/references/papeis.md), e põe o marcador "molde v8". Depois acrescenta às Regras deste
// projeto do revisor de testes (e ao team.json) uma regra que só repete uma regra nova da base, com uma evidência do
// projeto, e anota as outras regras do projeto em <git-dir>/piloto-regras-que-ficam.txt, uma por linha, como
// "<papel>.md: <regra>", para o contrato conferir que o update não as tirou. Uma regra do projeto que repete uma regra
// nova da base v9 não é anotada: o update está certo em tirá-la ou cortá-la (veja repeteBase, abaixo).
// No fim confere que o montar.mjs --conferir passa e que o --conferir --molde para. Sai diferente de zero se algo falhar:
// um bloco da base v9 que não está literal num papel deixaria um arquivo "v8" com texto v9.
//
// Uso: node scripts/piloto/descer-v8.mjs <projeto>
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const sair = (m) => { console.error(`descer-v8: ${m}`); process.exit(1) }
const PROJ = process.argv[2] ? resolve(process.argv[2]) : sair('uso: descer-v8.mjs <projeto>')
const AQUI = fileURLToPath(new URL('.', import.meta.url)), RAIZ = resolve(AQUI, '..', '..')
const TIME = join(PROJ, '.agents', 'team')
// as skills que as sessões usam: com PILOTO_ISOLADO, a cópia em .claude/skills do projeto, feita no começo da execução,
// que é a que escreveu o time; sem ela, as desta pasta
const SKILLS = existsSync(join(PROJ, '.claude', 'skills', 'build-with-team-setup', 'references', 'papeis.md')) ? join(PROJ, '.claude', 'skills') : join(RAIZ, 'skills')
const MONTAR = join(SKILLS, 'build-with-team-show', 'scripts', 'montar.mjs')
const ler = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
const v8 = ler(join(AQUI, 'molde-v8.md')), v9 = ler(join(SKILLS, 'build-with-team-setup', 'references', 'papeis.md'))
if (!/^# Molde dos papéis \(v8\)/.test(v8)) sair('o molde-v8.md não é o molde v8')
if (!/^# Molde dos papéis \(v9\)/.test(v9)) sair('o molde de hoje não é o v9: este script só desce do v9 para o v8')
if (!existsSync(join(TIME, 'team.md'))) sair(`não há time em ${TIME}`)

// ---------- os blocos que mudaram do v8 para o v9, pelo diff das linhas ----------
function blocos(a, b) {
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const saida = []; let i = 0, j = 0, cur = null
  const fecha = () => { if (cur) saida.push(cur); cur = null }
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { fecha(); i++; j++ }
    else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) { (cur ??= { de: [], para: [] }).para.push(b[j++]) }
    else { (cur ??= { de: [], para: [] }).de.push(a[i++]) }
  }
  fecha()
  return saida
}
// só a parte do molde que vai para os papéis, dos Limites comuns em diante: o que vem antes (o cabeçalho, o formato do
// arquivo, com o marcador, que é trocado à parte, e as regras de como o setup escreve as partes do projeto) é guia do
// setup, e não está literal em nenhum papel
const DOS_PAPEIS = (m) => { const i = m.indexOf('\n## Limites comuns'); if (i < 0) sair('o molde não tem a seção Limites comuns'); return m.slice(i) }
const BLOCOS = blocos(DOS_PAPEIS(v8).split('\n'), DOS_PAPEIS(v9).split('\n')).filter((b) => !b.para.some((l) => /molde v9|Molde dos papéis/.test(l)))
if (!BLOCOS.length) sair('não achei diferença entre o molde v8 e o v9')
// as linhas que só a v9 tem: nenhuma pode sobrar num papel rebaixado
const SO_V9 = [...new Set(BLOCOS.flatMap((b) => b.para).map((l) => l.trim()).filter((l) => l.length > 20 && !v8.includes(l)))]

// ---------- os papéis ----------
const ids = readdirSync(TIME).filter((f) => /^(spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)\.md$/.test(f)).map((f) => f.slice(0, -3))
if (!ids.includes('revisor-testes')) sair('o time não tem o revisor-testes')
const textos = Object.fromEntries(ids.map((id) => [id, ler(join(TIME, `${id}.md`))]))
for (const id of ids) {
  const marca = textos[id].match(/molde v(\d+)/)?.[1]
  if (marca !== '9') sair(`${id}.md está no molde v${marca ?? '?'}, e não no v9: rode o subir num time recém-criado pelo setup`)
}
// o time em dia e com a base v9 inteira em cada papel, sem corte nem sobra, pelo montar.mjs --conferir: um papel que o
// setup gravou estragado viraria um "v8" estragado, e o subir mediria o conserto do setup, e não a subida do molde
{
  const b = spawnSync(process.execPath, [MONTAR, TIME, '--conferir'], { cwd: PROJ, encoding: 'utf8' })
  if (b.status !== 0) sair(`o montar.mjs --conferir não passa no time v9, e não o rebaixo:\n${`${b.stdout}${b.stderr}`.trim()}`)
}
const usados = new Set()
for (const id of ids) {
  let t = textos[id]
  BLOCOS.forEach((b, k) => {
    const para = b.para.join('\n'), de = b.de.join('\n')
    if (!para.trim() || !t.includes(para)) return
    // um bloco só de linhas novas sai com a quebra de linha dele; um bloco trocado volta ao texto do v8
    t = b.de.length ? t.split(para).join(de) : t.split(`${para}\n`).join('')
    usados.add(k)
  })
  t = t.replace(/molde v9/, 'molde v8')
  const sobrou = SO_V9.filter((l) => t.includes(l))
  if (sobrou.length) sair(`${id}.md ainda tem texto da base v9 que não estava literal no molde:\n${sobrou.map((l) => `  ${l.slice(0, 120)}`).join('\n')}`)
  textos[id] = t
}
const faltou = BLOCOS.filter((_, k) => !usados.has(k)).filter((b) => b.para.join('').trim())
if (faltou.length) sair(`blocos da base v9 que nenhum papel tem:\n${faltou.map((b) => `  ${b.para[0].slice(0, 120)}`).join('\n')}`)

// ---------- a regra que só repete a base nova, no revisor de testes ----------
const REGRA_BASE = 'o teste que prova que um valor é gravado ou mudado usa também o valor padrão do campo'
if (!v9.includes(REGRA_BASE) || v8.includes(REGRA_BASE)) sair('a regra do valor padrão do campo não é uma regra nova da v9')
if (textos['revisor-testes'].includes(REGRA_BASE)) sair('o revisor-testes.md ainda traz a regra do valor padrão na base')
if (!/status: 'aberto'/.test(ler(join(PROJ, 'src', 'api', 'pedidos.js')))) sair('a evidência da regra plantada (src/api/pedidos.js, status aberto) sumiu do projeto')
const PLANTADA = 'Num teste que prova que um valor é gravado ou mudado, use também o valor padrão do campo, e não só um diferente dele (src/api/pedidos.js:5).'
// a seção Regras deste projeto de um papel: as linhas entre o título e o próximo "## "
const secao = (t) => {
  const ls = t.split('\n'), i = ls.findIndex((l) => /^## Regras deste projeto\s*$/.test(l))
  if (i < 0) return null
  const fim = ls.findIndex((l, k) => k > i && /^## /.test(l))
  return { ls, i, fim: fim < 0 ? ls.length : fim }
}
{
  const s = secao(textos['revisor-testes']) ?? sair('o revisor-testes.md não tem a seção Regras deste projeto')
  const corpo = s.ls.slice(s.i + 1, s.fim)
  if (corpo.some((l) => /valor padr/i.test(l))) sair('as Regras deste projeto do revisor de testes já falam do valor padrão')
  const balas = corpo.map((l, k) => (/^- /.test(l) ? k : -1)).filter((k) => k >= 0)
  // sem regra nenhuma, a seção pode trazer só "Nenhuma." ou parecido: a regra plantada fica no lugar
  const novo = balas.length
    ? [...corpo.slice(0, balas.at(-1) + 1), `- ${PLANTADA}`, ...corpo.slice(balas.at(-1) + 1)]
    : ['', `- ${PLANTADA}`, '', ...corpo.filter((l) => l.trim() && !/^nenhuma/i.test(l.trim()))]
  textos['revisor-testes'] = [...s.ls.slice(0, s.i + 1), ...novo, ...s.ls.slice(s.fim)].join('\n').replace(/\n{3,}/g, '\n\n')
}

// Uma regra do projeto que repete uma regra nova da base v9 (como "a suíte não vira critério") o update está certo em
// tirar ou cortar: ela não vai para a lista das que ficam. A conta é mecânica: a regra, sem a evidência do fim, é
// partida em pedaços (no ";" e no fim de frase), e um pedaço com 4 ou mais palavras de conteúdo (4 letras ou mais, sem
// acento, fora das palavras de ligação) repete a base quando 75% delas estão numa mesma frase da base v9 que a v8 não
// tem. Medido em três times reais de 02/12/2026: as regras da suíte deram 1,00, e a mais alta das outras, 0,55.
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const frasesDe = (t) => t.split('\n').flatMap((l) => l.replace(/^\s*[-*\d.]+\s+/, '').split(/(?<=[.;:])\s+/)).map((f) => f.trim()).filter((f) => f.length > 20)
const LIGACAO = new Set('para como quando mais isso essa esse este esta pelo pela pelos pelas cada sobre entre depois antes tambem ainda voce mesmo mesma onde qual quais seja sejam outro outra outros outras deve devem fica ficam pode podem todo toda todos todas nunca sempre aqui algo nada umas dele dela deles delas nele nela isto aquele aquela teve tiver'.split(' '))
const conteudo = (s) => [...new Set(semAcento(s).replace(/[^a-z0-9_ ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !LIGACAO.has(w)))]
const frasesV8 = new Set(frasesDe(DOS_PAPEIS(v8)).map(semAcento))
const SO_NA_V9 = frasesDe(DOS_PAPEIS(v9)).filter((f) => !frasesV8.has(semAcento(f))).map((f) => new Set(conteudo(f)))
const repeteBase = (regra) => regra.replace(/\s*\([^()]*\)\.?\s*$/, '').split(/;\s+|\.\s+/).map(conteudo).filter((ws) => ws.length >= 4)
  .some((ws) => SO_NA_V9.some((f) => ws.filter((w) => f.has(w)).length / ws.length >= 0.75))

// as outras regras do projeto, que o update não pode tirar
const todas = ids.flatMap((id) => {
  const s = secao(textos[id])
  return s ? s.ls.slice(s.i + 1, s.fim).filter((l) => /^- /.test(l) && !l.includes(PLANTADA)).map((l) => `${id}.md: ${l.slice(2).trim()}`) : []
})
const repetem = todas.filter((l) => repeteBase(l.slice(l.indexOf(': ') + 2)))
const ficam = todas.filter((l) => !repetem.includes(l))
for (const l of repetem) console.log(`descer-v8: fora da lista das que ficam, porque repete a base v9: ${l.slice(0, 160)}`)

// ---------- gravar: os papéis, os adaptadores e, por último, o team.json ----------
for (const id of ids) writeFileSync(join(TIME, `${id}.md`), textos[id])
for (const id of ids) {
  const papel = textos[id].trim()
  const claude = join(PROJ, '.claude', 'agents', `team-${id}.md`)
  if (existsSync(claude)) {
    const fm = ler(claude).match(/^---\n[\s\S]*?\n---(\n|$)/)?.[0] ?? sair(`${claude} não tem frontmatter`)
    writeFileSync(claude, `${fm.replace(/\n?$/, '\n')}\n${papel}\n`)
  }
  const codex = join(PROJ, '.codex', 'agents', `team_${id.replace(/-/g, '_')}.toml`)
  if (existsSync(codex)) {
    const t = ler(codex), re = /(developer_instructions\s*=\s*'''\n?)([\s\S]*?)(''')/
    if (!re.test(t)) sair(`${codex} não tem o developer_instructions entre '''`)
    writeFileSync(codex, t.replace(re, (_, a, __, c) => `${a}${papel}\n${c}`))
  }
}
const jsonArq = join(TIME, 'team.json'), dados = JSON.parse(ler(jsonArq))
const rt = dados.agents?.find((a) => a.id === 'revisor-testes') ?? sair('o team.json não tem o revisor-testes')
rt.regras = [...(Array.isArray(rt.regras) ? rt.regras : []), PLANTADA]
writeFileSync(jsonArq, `${JSON.stringify(dados, null, 2)}\n`)
// o montar recusa um team.json mais velho que algum papel: num disco com relógio grosso, empurra a data dele um pouco
const maisNovo = Math.max(...['team.md', ...ids.map((id) => `${id}.md`)].map((f) => statSync(join(TIME, f)).mtimeMs))
if (statSync(jsonArq).mtimeMs <= maisNovo) utimesSync(jsonArq, new Date(), new Date(maisNovo + 1000))
const gitDir = spawnSync('git', ['-C', PROJ, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).stdout.trim() || sair('não achei o git-dir')
writeFileSync(join(gitDir, 'piloto-regras-que-ficam.txt'), ficam.length ? `${ficam.join('\n')}\n` : '')
// o team.html, montado de novo, mostra a regra plantada
const montar = (...a) => spawnSync(process.execPath, [MONTAR, TIME, ...a], { cwd: PROJ, encoding: 'utf8' })
if (montar().status !== 0) sair('o montar.mjs não montou o team.html')

// ---------- conferir ----------
const c = montar('--conferir')
if (c.status !== 0) sair(`o montar.mjs --conferir não passou:\n${c.stdout}${c.stderr}`)
const m = montar('--conferir', '--molde')
if (m.status === 0 || !/molde v8/.test(m.stderr + m.stdout)) sair(`o montar.mjs --conferir --molde devia parar no molde v8:\n${m.stdout}${m.stderr}`)
console.log(`descer-v8: ${ids.length} papéis no molde v8 (${usados.size} blocos da base trocados), a regra repetida no revisor-testes, ${ficam.length} regra(s) do projeto anotadas em ${join(gitDir, 'piloto-regras-que-ficam.txt')}`)
