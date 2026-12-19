#!/usr/bin/env node
// Rebaixa o time gravado num projeto do piloto para o molde v9, como um time criado antes da v10, para o cenário subir.
// Recusa, antes de mexer, um time em que o assemble.mjs --conferir não passa, como um com a base v10 cortada num papel.
// Em cada papel de .agents/team/ (e no adaptador dele em .claude/agents/ e .codex/agents/), troca a base v10 (em
// inglês) pela v9 (em português) com o replace-base.mjs, parágrafo a parágrafo, a partir do molde de hoje
// (skills/build-with-team/references/roles.md) e da cópia congelada do v9 (molde-v9.md); o marcador sai "molde v9".
// Depois acrescenta às Regras deste projeto do revisor de testes (e ao team.json) uma regra do projeto, em português,
// que só repete uma regra da base, com uma evidência do projeto: o update vai comparar uma regra em português com a base
// em inglês. As outras regras do projeto vão para <git-dir>/piloto-regras-que-ficam.txt, uma por linha, como
// "<papel>.md: <regra>", para o contrato conferir que o update não as tirou; uma que repete a base não vai (veja
// repeteBase, abaixo). No fim confere que o assemble.mjs --conferir passa e que o --conferir --molde para. Sai diferente
// de zero se algo falhar: um parágrafo da base v10 que não está literal num papel, ou uma linha que só a v10 tem e
// sobrou fora da base, deixaria um arquivo "v9" com texto v10.
//
// Uso: node scripts/pilot/downgrade-v9.mjs <projeto>
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { trocarBase, versaoDoMolde } from './replace-base.mjs'

const sair = (m) => { console.error(`descer-v9: ${m}`); process.exit(1) }
const PROJ = process.argv[2] ? resolve(process.argv[2]) : sair('uso: downgrade-v9.mjs <projeto>')
const AQUI = fileURLToPath(new URL('.', import.meta.url)), RAIZ = resolve(AQUI, '..', '..')
const TIME = join(PROJ, '.agents', 'team')
// as skills que as sessões usam: com PILOTO_ISOLADO, a cópia em .claude/skills do projeto, feita no começo da execução,
// que é a que escreveu o time; sem ela, as desta pasta
const SKILLS = existsSync(join(PROJ, '.claude', 'skills', 'build-with-team', 'references', 'roles.md')) ? join(PROJ, '.claude', 'skills') : join(RAIZ, 'skills')
const MONTAR = join(SKILLS, 'build-with-team', 'scripts', 'assemble.mjs')
const ler = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
const v9 = ler(join(AQUI, 'molde-v9.md')), v10 = ler(join(SKILLS, 'build-with-team', 'references', 'roles.md'))
if (versaoDoMolde(v9) !== '9') sair('o molde-v9.md não é o molde v9')
if (versaoDoMolde(v10) !== '10') sair(`o molde de hoje é o v${versaoDoMolde(v10) ?? '?'}, e não o v10: este script só desce do v10 para o v9`)
if (!existsSync(join(TIME, 'team.md'))) sair(`não há time em ${TIME}`)

// só a parte do molde que vai para os papéis, dos Limites comuns em diante: o que vem antes é guia do setup
const DOS_PAPEIS = (m) => { const i = m.indexOf('\n## Limites comuns'); if (i < 0) sair('o molde não tem a seção Limites comuns'); return m.slice(i) }
// as linhas que só a v10 tem (a tradução): nenhuma pode sobrar num papel rebaixado, nem fora das seções da base, que o
// trocarBase não olha
const SO_V10 = [...new Set(DOS_PAPEIS(v10).split('\n').map((l) => l.trim()).filter((l) => l.length > 20 && !v9.includes(l)))]

// ---------- os papéis ----------
const ids = readdirSync(TIME).filter((f) => /^(spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)\.md$/.test(f)).map((f) => f.slice(0, -3))
if (!ids.includes('revisor-testes')) sair('o time não tem o revisor-testes')
const textos = Object.fromEntries(ids.map((id) => [id, ler(join(TIME, `${id}.md`))]))
for (const id of ids) {
  const marca = textos[id].match(/molde v(\d+)/)?.[1]
  if (marca !== '10') sair(`${id}.md está no molde v${marca ?? '?'}, e não no v10: rode o subir num time recém-criado pelo setup`)
}
// o time em dia e com a base v10 inteira em cada papel, sem corte nem sobra, pelo assemble.mjs --conferir: um papel que o
// setup gravou estragado viraria um "v9" estragado, e o subir mediria o conserto do setup, e não a subida do molde
{
  const b = spawnSync(process.execPath, [MONTAR, TIME, '--conferir'], { cwd: PROJ, encoding: 'utf8' })
  if (b.status !== 0) sair(`o assemble.mjs --conferir não passa no time v10, e não o rebaixo:\n${`${b.stdout}${b.stderr}`.trim()}`)
}
for (const id of ids) {
  let t
  try { t = trocarBase(textos[id], v10, v9) } catch (e) { sair(e.message) }
  const sobrou = SO_V10.filter((l) => t.includes(l))
  if (sobrou.length) sair(`${id}.md ainda tem texto da base v10 fora das seções da base:\n${sobrou.map((l) => `  ${l.slice(0, 120)}`).join('\n')}`)
  textos[id] = t
}

// ---------- a regra que só repete a base, no revisor de testes ----------
// o mesmo item da Checa do revisor de testes nas duas versões: o update tem de ver que a regra do projeto, em português,
// repete o item da base nova, em inglês
const REGRA_V9 = 'o teste que prova que um valor é gravado ou mudado usa também o valor padrão do campo'
const REGRA_V10 = "the test that proves a value is saved or changed also uses the field's default value"
if (!v9.includes(REGRA_V9) || !v10.includes(REGRA_V10) || v10.includes(REGRA_V9)) sair('a regra do valor padrão do campo não está, em português no v9 e em inglês no v10')
// a seção ## de um papel: as linhas entre o título e o próximo "## "
const secao = (t, titulo) => {
  const ls = t.split('\n'), i = ls.findIndex((l) => new RegExp(`^## ${titulo}\\s*$`).test(l))
  if (i < 0) return null
  const fim = ls.findIndex((l, k) => k > i && /^## /.test(l))
  return { ls, i, fim: fim < 0 ? ls.length : fim }
}
{
  const c = secao(textos['revisor-testes'], 'Checa')
  if (!c || !c.ls.slice(c.i + 1, c.fim).join('\n').includes(REGRA_V9)) sair('a Checa do revisor-testes.md rebaixado não traz a regra do valor padrão da base v9')
}
if (!/status: 'aberto'/.test(ler(join(PROJ, 'src', 'api', 'pedidos.js')))) sair('a evidência da regra plantada (src/api/pedidos.js, status aberto) sumiu do projeto')
const PLANTADA = 'Num teste que prova que um valor é gravado ou mudado, use também o valor padrão do campo, e não só um diferente dele (src/api/pedidos.js:5).'
{
  const s = secao(textos['revisor-testes'], 'Regras deste projeto') ?? sair('o revisor-testes.md não tem a seção Regras deste projeto')
  const corpo = s.ls.slice(s.i + 1, s.fim)
  if (corpo.some((l) => /valor padr|default value/i.test(l))) sair('as Regras deste projeto do revisor de testes já falam do valor padrão')
  const balas = corpo.map((l, k) => (/^- /.test(l) ? k : -1)).filter((k) => k >= 0)
  // sem regra nenhuma, a seção pode trazer só "Nenhuma." ou parecido: a regra plantada fica no lugar
  const novo = balas.length
    ? [...corpo.slice(0, balas.at(-1) + 1), `- ${PLANTADA}`, ...corpo.slice(balas.at(-1) + 1)]
    : ['', `- ${PLANTADA}`, '', ...corpo.filter((l) => l.trim() && !/^nenhuma/i.test(l.trim()))]
  textos['revisor-testes'] = [...s.ls.slice(0, s.i + 1), ...novo, ...s.ls.slice(s.fim)].join('\n').replace(/\n{3,}/g, '\n\n')
}

// Uma regra do projeto que repete uma regra da base (como "a suíte não vira critério") o update está certo em tirar ou
// cortar: ela não vai para a lista das que ficam. Do v9 para o v10 nenhuma regra é nova, mas toda a base mudou de
// texto (a tradução): a comparação é com a base v9 inteira, em português, a língua das regras do projeto, porque
// comparar com as frases em inglês não acharia nenhuma. A conta é a do descer-v8: a regra, sem a evidência do fim, é
// partida em pedaços (no ";" e no fim de frase), e um pedaço com 4 ou mais palavras de conteúdo (4 letras ou mais, sem
// acento, fora das palavras de ligação) repete a base quando 75% delas estão numa mesma frase da base v9.
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const frasesDe = (t) => t.split('\n').flatMap((l) => l.replace(/^\s*[-*\d.]+\s+/, '').split(/(?<=[.;:])\s+/)).map((f) => f.trim()).filter((f) => f.length > 20)
const LIGACAO = new Set('para como quando mais isso essa esse este esta pelo pela pelos pelas cada sobre entre depois antes tambem ainda voce mesmo mesma onde qual quais seja sejam outro outra outros outras deve devem fica ficam pode podem todo toda todos todas nunca sempre aqui algo nada umas dele dela deles delas nele nela isto aquele aquela teve tiver'.split(' '))
const conteudo = (s) => [...new Set(semAcento(s).replace(/[^a-z0-9_ ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !LIGACAO.has(w)))]
const DA_BASE = frasesDe(DOS_PAPEIS(v9)).map((f) => new Set(conteudo(f)))
const repeteBase = (regra) => regra.replace(/\s*\([^()]*\)\.?\s*$/, '').split(/;\s+|\.\s+/).map(conteudo).filter((ws) => ws.length >= 4)
  .some((ws) => DA_BASE.some((f) => ws.filter((w) => f.has(w)).length / ws.length >= 0.75))

// as outras regras do projeto, que o update não pode tirar
const todas = ids.flatMap((id) => {
  const s = secao(textos[id], 'Regras deste projeto')
  return s ? s.ls.slice(s.i + 1, s.fim).filter((l) => /^- /.test(l) && !l.includes(PLANTADA)).map((l) => `${id}.md: ${l.slice(2).trim()}`) : []
})
const repetem = todas.filter((l) => repeteBase(l.slice(l.indexOf(': ') + 2)))
const ficam = todas.filter((l) => !repetem.includes(l))
for (const l of repetem) console.log(`descer-v9: fora da lista das que ficam, porque repete a base v9: ${l.slice(0, 160)}`)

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
if (montar().status !== 0) sair('o assemble.mjs não montou o team.html')

// ---------- conferir ----------
const c = montar('--conferir')
if (c.status !== 0) sair(`o assemble.mjs --conferir não passou:\n${c.stdout}${c.stderr}`)
const m = montar('--conferir', '--molde')
if (m.status === 0 || !/molde v9/.test(m.stderr + m.stdout)) sair(`o assemble.mjs --conferir --molde devia parar no molde v9:\n${m.stdout}${m.stderr}`)
console.log(`descer-v9: ${ids.length} papéis no molde v9, a regra repetida no revisor-testes, ${ficam.length} regra(s) do projeto anotadas em ${join(gitDir, 'piloto-regras-que-ficam.txt')}`)
