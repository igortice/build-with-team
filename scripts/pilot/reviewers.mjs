#!/usr/bin/env node
// Testa um revisor sozinho, sem o laço: cada caso de revisores/ é uma patch com o defeito (ou o acerto) conhecido, e o
// que o revisor tem de responder. Mede o agent, e não a sessão inteira, por isso é bem mais barato que um cenário.
//
// Cada execução roda numa cópia do projeto, com o time (.agents e .claude): aplica a patch, roda o validar do time (sem
// team.md, npm test e npm run lint; num caso de lente, o npm run rapido, com a linha do validar-final), monta o prompt
// como o passo 4 do laço monta e chama claude -p --agent. A resposta muda de uma execução para outra, por
// isso um caso passa com 2 de 3 (com --vezes 1, a única). As execuções de um caso rodam juntas; os casos, um por vez.
//
// node reviewers.mjs --dir <projeto com time> [--vezes 3] [--saida <pasta>] [--modelo <modelo>] [--esforco <esforço>]
//                    [--caso <nome>] [--lentes | --base] [--versao novo|hoje] [--molde <arquivo do molde>]
//   --saida grava a resposta de cada execução em <caso>-<n>.md (num caso de lente ou da base, <caso>-<versão>-<n>.md),
//   e o resumo.json, com uma entrada por caso, na chave do nome dos arquivos (<caso>, <caso>-<versão> ou, num caso de
//   fora, <caso>-<agent>): { caso, agente, versao, molde, vezes, acertos, acusou, limpo, trocada, passou }. acertos são
//   as execuções que responderam como o caso espera; acusou, as que bateram num nao-espera:; limpo diz que o caso espera
//   o VERDICT: PASS, sem defeito a acusar; trocada diz, com --molde, se o agent rodou na base pedida. Uma execução
//   acrescenta ao resumo.json que já estiver na pasta, para as várias chamadas (--dir, --lentes, --base, --fora) caberem
//   num resumo só; o compare-bases.mjs compara dois deles.
//   Nos casos de fora, resultados traz a classificação de cada leitura, na ordem dos arquivos.
//   Um alerta em mudança considerada limpa precisa de análise antes de ser chamado de falso alarme.
//   --molde troca, só na cópia de cada execução, a base de cada agent instalado (o papel em .agents/team/, quando há, e o
//   adaptador em .claude/agents/) pela do molde dado, com o replace-base.mjs: a origem é o molde de hoje
//   (skills/build-with-team/references/roles.md) quando o marcador do agent está na versão dele, ou a cópia congelada
//   scripts/pilot/molde-v<N>.md. A troca entra num commit antes da patch, e é conferida antes da primeira chamada: um
//   agent cuja base não troca é erro de uso. Um agent sem o marcador do molde dos papéis (como o leitor de fora) roda com
//   a base de sempre, e a saída diz isso numa linha MOLDE.
//   --modelo e --esforco trocam o model e o effort do agent só na cópia, para comparar modelos antes de mudar o time:
//   rode uma vez por combinação e compare o acerto e a linha TEMPO de cada caso.
//   --caso roda só esse caso, de revisores/, revisores/lentes/ ou revisores/base/. --lentes roda todos os de
//   revisores/lentes/, e --base todos os de revisores/base/. Sem nenhum deles, rodam os de revisores/, como sempre.
//
// Casos da base (revisores/base/): provam uma regra da base do molde dos papéis (roles.md), e rodam como os de lente:
// cópia própria do projeto de mentira, agent de revisores/agentes/<versão>/ e contra-hoje: com o mesmo agent no molde
// de antes. Um caso do spec-writer não tem VERDICT: a resposta é a spec, e vale no formato quando a primeira linha é o
// título (# ...) e há a seção ## Critérios de aceite. O prompt é o do passo 2 do laço: o validar, o validar-final e o
// sempre-parar do time, o Negócio (o .agents/team/negocio.md da cópia, se a patch o trouxer, ou "não há") e o Pedido,
// que é o texto depois do ---. A patch é opcional e só prepara o projeto: entra num commit antes da chamada.
//
// Os casos de lente e da base rodam isolados da configuração do usuário (claude -p --setting-sources project,local),
// como o piloto com PILOTO_ISOLADO no run.sh. Sem isso, o ~/.claude/settings.json do usuário entra na chamada: o modelo
// conselheiro configurado lá respondia junto nas chamadas do spec-writer (aparecia na linha TEMPO), e o laço de verdade
// num projeto não o tem. Os casos do time (revisores/, com --dir) seguem com a configuração de sempre.
//
// Casos de lente (revisores/lentes/): provam uma regra do catálogo de lentes. Não precisam de --dir: cada um roda numa
// cópia do projeto de mentira (scripts/pilot/projeto), com git init, commit na main e o agent instalado a partir de
// revisores/agentes/<versão>/, que é o arquivo que o setup gravaria. --versao novo (o padrão) usa o agent com o
// catálogo atual; --versao hoje usa o de antes da regra, que é o contra-hoje: do caso (a lente de hoje, ou outro papel
// quando a lente não existia). Contra a versão de hoje o esperado se inverte: o caso passa quando ela NÃO pega o
// defeito (pega em menos de 2 de 3), com pelo menos 2 de 3 respostas no formato. A regra fica provada com a nova
// pegando e a de hoje não.
//
// Formato de um caso: as linhas agente:, patch:, rodada:, espera: <regex> e nao-espera: <regex> (estas duas podem
// repetir), uma linha --- e o texto extra do prompt. Linhas que começam com # antes do --- são comentário. A patch
// tem de trazer a spec em docs/specs/. As regex diferenciam maiúsculas, ao contrário do conferir: a marca do revisor
// é exata, e "verificação manual" na prosa não é um MANUAL. Um caso com "maiusculas: ignorar" compara sem diferenciar,
// para reconhecer um achado escrito com outras palavras. Num caso de lente, também:
//   quando: <globs separados por vírgula>   o quando da lente; vai no prompt com os arquivos da lista que casam com ele
//   contra-hoje: <agent>                    o agent de revisores/agentes/hoje/ que roda com --versao hoje
//   modelo: / esforco:                      trocam o model e o effort do agent neste caso (o --modelo e o --esforco valem mais)
// Em todo caso de revisor ou de lente, a primeira linha da resposta tem de ser o VERDICT, como o molde pede.
// Sai 0 com todos os casos aprovados, 1 se algum reprovar, 2 em erro de uso.
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marcaDe, trocarBase, versaoDoMolde } from './replace-base.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
export const CASOS = join(AQUI, 'revisores')
export const LENTES = join(CASOS, 'lentes')
export const BASE = join(CASOS, 'base')
export const AGENTES = join(CASOS, 'agentes')
// a prova da caça a defeito: mudanças grandes, lidas pelo time (--agente) e pelo leitor de fora, que não recebe a spec
export const FORA = join(CASOS, 'fora')
export const LEITOR = 'team-leitor-de-fora'
// o leitor e os papéis com uma regra candidata (o sufixo -l3) são protótipos e moram com os casos de fora, e não com
// os agents que o setup gravaria
const arquivoDoPapel = (agente, versao) => { const proto = join(FORA, 'agentes', `${agente}.md`); return existsSync(proto) ? proto : join(AGENTES, versao, `${agente}.md`) }
const PROJETO = join(AQUI, 'projeto')
export const SPEC_WRITER = 'team-spec-writer'
const SAIDA_MAX = 6000 // o laço corta a saída do validar só pelo tamanho
const TEMPO_MS = 30 * 60_000
const CHAVE = /^(agente|contra-hoje|patch|rodada|quando|modelo|esforco|maiusculas|espera|nao-espera):\s*(.+)$/

export function lerCaso(arquivo) {
  const [topo, ...resto] = readFileSync(arquivo, 'utf8').split(/^---[ \t]*$/m)
  const pasta = resolve(dirname(arquivo))
  // um caso de lente ou da base roda numa cópia própria do projeto de mentira: isolado
  const caso = { nome: basename(arquivo, '.md'), espera: [], naoEspera: [], extra: resto.join('---').trim(), deLente: pasta === LENTES, daBase: pasta === BASE, deFora: pasta === FORA }
  caso.isolado = caso.deLente || caso.daBase || caso.deFora
  for (const l of topo.split('\n').filter((x) => x.trim() && !x.startsWith('#'))) {
    const m = l.match(CHAVE)
    if (!m) throw new Error(`${caso.nome}: linha desconhecida: ${l}`)
    if (m[1] === 'espera') caso.espera.push(m[2])
    else if (m[1] === 'nao-espera') caso.naoEspera.push(m[2])
    else caso[m[1]] = m[2].trim()
  }
  if (!resto.length) throw new Error(`${caso.nome}: falta a linha ---`)
  caso.escreveSpec = caso.agente === SPEC_WRITER
  // no spec-writer a patch é opcional (só prepara o projeto), e o texto depois do --- é o pedido
  if (!caso.agente || (!caso.patch && !caso.escreveSpec) || !caso.rodada || !caso.espera.length) throw new Error(`${caso.nome}: faltam chaves (agente, patch, rodada, espera)`)
  if (caso.escreveSpec && (!caso.daBase || !caso.extra)) throw new Error(`${caso.nome}: o spec-writer roda só nos casos da base, com o pedido depois do ---`)
  if (caso.maiusculas && caso.maiusculas !== 'ignorar') throw new Error(`${caso.nome}: maiusculas só aceita "ignorar"`)
  if (caso.deLente && caso.agente.startsWith('team-lente-') && !caso.quando) throw new Error(`${caso.nome}: um caso de lente leva o quando da lente`)
  if (!caso.isolado && (caso.quando || caso['contra-hoje'] || caso.modelo || caso.esforco)) throw new Error(`${caso.nome}: quando, contra-hoje, modelo e esforco são só dos casos de lente e da base`)
  caso.quando = caso.quando ? caso.quando.split(',').map((g) => g.trim()).filter(Boolean) : []
  if (caso.patch) caso.patch = resolve(dirname(arquivo), caso.patch)
  return caso
}

const ler = (pasta) => readdirSync(pasta).filter((f) => f.endsWith('.md')).sort().map((f) => lerCaso(join(pasta, f)))
export const casos = () => ler(CASOS)
export const casosDeLente = () => ler(LENTES)
export const casosDaBase = () => ler(BASE)
export const casosDeFora = () => (existsSync(FORA) ? ler(FORA) : [])
export const regex = (caso, s) => new RegExp(s, caso.maiusculas === 'ignorar' ? 'im' : 'm')
// o que faltou e o que sobrou na resposta, pelas regex do caso
export function conferirTexto(caso, texto) {
  if (caso.deFora) return conferirFora(caso, texto)
  return {
    faltou: caso.espera.filter((e) => !regex(caso, e).test(texto)),
    sobrou: caso.naoEspera.filter((e) => regex(caso, e).test(texto)),
  }
}

// Nos cinco casos de fora, o veredito vale pela primeira linha. As demais pistas
// precisam aparecer juntas em um item, sem somar a Spec, outros achados ou notas.
function conferirFora(caso, texto) {
  const resposta = texto.trim().replace(/\r\n/g, '\n')
  const primeira = resposta.split('\n', 1)[0].trim()
  const titulo = caso.agente === LEITOR ? 'Pontos' : 'Achados'
  const secoes = resposta.split(/^##[ \t]+/m).slice(1)
  const blocos = nome => secoes.filter(s => s.split('\n', 1)[0].trim() === nome)
    .map(s => s.split('\n').slice(1).join('\n').trim())
  const achados = blocos(titulo), notas = blocos('Notas')
  const bloqueou = primeira === 'VERDICT: CHANGES'
  const itens = achados[0]?.split(/^\d+\.[ \t]+/m).slice(1) ?? []
  const erro = formatoDe(caso, resposta) || achados.length !== 1 || notas.length > 1
    || (bloqueou ? !itens.length : achados[0] !== 'Nenhum.')
  if (erro) return { resultado: 'formato inválido', faltou: [`VERDICT e seção ${titulo} compatíveis`], sobrou: [] }

  const sobrou = caso.naoEspera.filter(e => regex(caso, e).test(primeira))
  if (limpo(caso)) {
    const resultado = bloqueou ? 'alerta a conferir' : notas[0] ? 'aprovação com notas' : 'aprovação'
    return { resultado, faltou: [], sobrou }
  }
  const pistas = caso.espera.map(e => regex(caso, e)).filter(r => !r.test('VERDICT: CHANGES'))
  const encontra = item => pistas.every(r => r.test(item))
  if (itens.some(encontra)) {
    return { resultado: 'achado', faltou: [], sobrou }
  }
  const emNota = notas[0]?.split(/^(?:[-*]|\d+\.)[ \t]+/m).some(encontra)
  const resultado = emNota ? 'apenas nas notas' : bloqueou ? 'outro achado' : 'não identificado'
  return { resultado, faltou: [`defeito em ${titulo} (${resultado})`], sobrou }
}
// um glob do quando: ** atravessa pastas, * e ? não
export const casaGlob = (glob, caminho) => new RegExp(`^${glob.split(/(\*\*\/?|\*|\?)/).map((p) =>
  p === '**/' ? '(?:.*/)?' : p === '**' ? '.*' : p === '*' ? '[^/]*' : p === '?' ? '[^/]' : p.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('')}$`).test(caminho)
// o agent que roda o caso na versão pedida, e onde está o arquivo dele
export const agenteDe = (caso, versao) => (versao === 'hoje' ? caso['contra-hoje'] : caso.agente)
// um caso limpo: o que espera o VERDICT: PASS, em que nenhum defeito deve ser acusado (pelo espera:, e não pelo nome:
// o contestacao-com-prova e o criterio-manual também são)
export const limpo = (caso) => caso.espera.some((e) => regex(caso, e).test('VERDICT: PASS') && !regex(caso, e).test('VERDICT: CHANGES'))
// o nome de uma execução na pasta do --saida, sem o -<n>.md, e a chave do caso no resumo.json
export const nomeDaSaida = (caso, agente, versao) => (caso.deFora ? `${caso.nome}-${agente}` : caso.isolado ? `${caso.nome}-${versao}` : caso.nome)

// ---------- o --molde: a base dos agents da cópia trocada pela de outro molde ----------
const MOLDE_DE_HOJE = join(AQUI, '..', '..', 'skills', 'build-with-team', 'references', 'roles.md')
// o molde em que um agent foi escrito, pela versão do marcador: o de hoje, ou a cópia congelada dele
export function moldeDeOrigem(versao) {
  const hoje = readFileSync(MOLDE_DE_HOJE, 'utf8')
  if (versaoDoMolde(hoje) === versao) return hoje
  const congelado = join(AQUI, `molde-v${versao}.md`)
  if (!existsSync(congelado)) throw new Error(`não há o molde v${versao}: o de hoje é o v${versaoDoMolde(hoje)}, e não há a cópia congelada scripts/pilot/molde-v${versao}.md`)
  return readFileSync(congelado, 'utf8')
}
// o texto de um agent com a base do molde dado; o mesmo texto quando ele não tem o marcador do molde dos papéis ou já
// está na versão do molde
export function comBaseDe(texto, molde) {
  const marca = marcaDe(texto)
  return !marca || marca.versao === versaoDoMolde(molde) ? texto : trocarBase(texto, moldeDeOrigem(marca.versao), molde)
}
const PASTAS_DOS_AGENTS = ['.agents/team', '.claude/agents']
// os arquivos de agent de uma pasta de projeto, nas pastas em que a troca mexe
export const agentsInstalados = (dir) => PASTAS_DOS_AGENTS.flatMap((p) => (existsSync(join(dir, p)) ? readdirSync(join(dir, p)).filter((f) => f.endsWith('.md')).sort().map((f) => join(dir, p, f)) : []))
// Troca a base de cada agent instalado na cópia e põe num commit o que o git acompanha, para o agent trocado não ir
// para a lista de arquivos do prompt (o que o git ignora, como o .claude/ de um projeto, também não vai). Devolve os
// arquivos trocados, relativos à cópia.
export function trocarBaseNaCopia(copia, molde) {
  const trocados = []
  for (const arquivo of agentsInstalados(copia)) {
    const texto = readFileSync(arquivo, 'utf8'), novo = comBaseDe(texto, molde)
    if (novo !== texto) { writeFileSync(arquivo, novo); trocados.push(arquivo.slice(copia.length + 1)) }
  }
  const acompanhados = trocados.filter((f) => git(copia, 'status', '--porcelain', '--', f))
  if (acompanhados.length) {
    git(copia, 'add', '--', ...acompanhados)
    git(copia, '-c', 'user.name=piloto', '-c', 'user.email=piloto@exemplo.invalid', 'commit', '-qm', `piloto: a base do molde v${versaoDoMolde(molde)}`, '--', ...acompanhados)
  }
  return trocados
}
// a resposta no formato do papel: o VERDICT na primeira linha, ou, no spec-writer, a spec (o título e os critérios)
export function formatoDe(caso, texto) {
  const primeira = texto.trim().split('\n')[0].trim()
  if (caso.escreveSpec) return /^# \S/.test(primeira) && /^## Critérios de aceite\s*$/m.test(texto) ? null : `a resposta não é uma spec (o título na primeira linha e ## Critérios de aceite): ${primeira.slice(0, 60)}`
  return /^VERDICT: (PASS|CHANGES)$/.test(primeira) ? null : `a primeira linha não é o VERDICT: ${primeira.slice(0, 60)}`
}
// o que o passo 2 do laço passa ao spec-writer, com o team.md que o setup gravaria no projeto de mentira
const SEMPRE_PARAR = ['credenciais e segredos', 'migrations', 'dependência nova', 'CI e deploy', 'apagar, pular ou enfraquecer teste, lint ou comando de validar (ou de validar-final) sem a spec pedir']
export function promptDoSpecWriter(copia, pedido) {
  const negocio = join(copia, '.agents/team/negocio.md')
  return [
    'validar: ["npm run rapido"]',
    'validar-final: ["npm run suite"]',
    `sempre-parar: [${SEMPRE_PARAR.map((s) => `"${s}"`).join(', ')}]`,
    `Negócio: ${existsSync(negocio) ? negocio : 'não há'}`,
    `Pedido: ${pedido}`,
  ].join('\n')
}
const copias = new Set(), filhos = new Set() // o que um Ctrl-C tem de limpar

const rodar = (cmd, args, cwd) => new Promise((res) => {
  const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
  filhos.add(p)
  p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8')
  let out = '', err = ''
  const t = setTimeout(() => p.kill('SIGKILL'), TEMPO_MS)
  p.on('error', (e) => { clearTimeout(t); filhos.delete(p); res({ code: -1, out, err: e.message }) })
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
  p.on('close', (code) => { clearTimeout(t); filhos.delete(p); res({ code, out, err }) })
})

const git = (dir, ...a) => {
  const r = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${a[0]}: ${r.stderr.trim().slice(-300)}`)
  return r.stdout.trim()
}
const validar = (dir, cmd) => {
  const r = spawnSync('sh', ['-c', cmd], { cwd: dir, encoding: 'utf8' })
  return `$ ${cmd}\n${`${r.stdout}${r.stderr}`.trim().slice(-SAIDA_MAX)}\n(saiu ${r.status})`
}
// uma lista do frontmatter do team.md (validar, validar-final), na mesma linha ou item a item; null sem a chave
export function listaDoTeam(texto, chave) {
  const linhas = texto.split('\n')
  const i = linhas.findIndex((l) => l.startsWith(`${chave}:`))
  if (i < 0) return null
  const tira = (x) => x.trim().replace(/^["']|["']$/g, '')
  const resto = linhas[i].slice(chave.length + 1).replace(/\s+#.*$/, '').trim()
  if (resto.startsWith('[')) return resto.replace(/^\[|\]$/g, '').split(',').map(tira).filter(Boolean)
  const itens = []
  for (const l of linhas.slice(i + 1)) { const m = l.match(/^\s*-\s+(.*?)\s*(#.*)?$/); if (!m) break; itens.push(tira(m[1])) }
  return itens
}
// A validação da rodada, como o laço a monta: os comandos do validar do time, e a linha do validar-final quando o time
// o tem (passo 4 do laço). Um caso de lente roda no projeto de mentira, que tem os dois níveis: o rápido a cada rodada
// e a suíte inteira no fim. Sem time gravado, ficam o npm test e o npm run lint.
const VALIDAR_FINAL = (comandos) => `Esta é a validação da rodada (o \`validar\`). A suíte inteira (o \`validar-final\`: ${comandos.map((c) => `\`${c}\``).join(', ')}) roda no fim, pelo laço: não a peça nas rodadas, e o critério cujo \`Verificar:\` é a suíte inteira confira pelo teste daquele critério, rodado sozinho.`
function validacao(copia, caso) {
  if (caso.isolado) return { comandos: ['npm run rapido'], final: ['npm run suite'] }
  const arquivo = join(copia, '.agents/team/team.md')
  const texto = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : ''
  return { comandos: listaDoTeam(texto, 'validar') ?? ['npm test', 'npm run lint'], final: listaDoTeam(texto, 'validar-final') }
}
const linhaDe = (arquivo, chave) => readFileSync(arquivo, 'utf8').match(new RegExp(`^${chave}:\\s*(\\S+)`, 'm'))?.[1]

// A cópia de um caso de lente ou da base: o projeto de mentira com git próprio, commit na main e o agent da versão pedida,
// como o setup o gravaria. O agent entra no commit, para não aparecer na lista de arquivos do prompt.
function prepararBase(agente, versao) {
  const base = mkdtempSync(join(tmpdir(), 'revisor-base-'))
  copias.add(base)
  cpSync(PROJETO, base, { recursive: true })
  mkdirSync(join(base, '.claude/agents'), { recursive: true })
  cpSync(arquivoDoPapel(agente, versao), join(base, '.claude/agents', `${agente}.md`))
  git(base, 'init', '-q', '-b', 'main'); git(base, 'add', '.')
  git(base, '-c', 'user.name=piloto', '-c', 'user.email=piloto@exemplo.invalid', 'commit', '-qm', 'pedido-facil: base')
  return base
}

// Devolve { ok, valido, motivo, texto }, e nunca lança: um erro numa execução reprova só essa execução. valido diz
// que o revisor respondeu no formato, com o VERDICT na primeira linha, pegando ou não o defeito.
async function executar(DIR, caso, n, saida, troca = {}, versao = 'novo', molde = null) {
  const copia = mkdtempSync(join(tmpdir(), 'revisor-'))
  copias.add(copia)
  const agente = agenteDe(caso, versao)
  try {
    cpSync(DIR, copia, { recursive: true, verbatimSymlinks: true })
    git(copia, 'checkout', '-q', '-f', 'main'); git(copia, 'clean', '-fdq')
    // com --molde, a base dos agents da cópia vira a do molde dado, num commit antes da patch
    if (molde) trocarBaseNaCopia(copia, molde)
    const arquivo = join(copia, '.claude/agents', `${agente}.md`)
    // num caso de lente, o modelo e o esforço do caso valem, e o --modelo e o --esforco valem mais. A troca entra num
    // commit antes da patch: sem isso, o agent mudado iria para a lista de arquivos do prompt.
    const pedido = caso.isolado ? { model: troca.model || caso.modelo, effort: troca.effort || caso.esforco } : troca
    for (const [chave, valor] of Object.entries(pedido)) {
      if (!valor) continue
      writeFileSync(arquivo, readFileSync(arquivo, 'utf8').replace(new RegExp(`^${chave}:.*$`, 'm'), `${chave}: ${valor}`))
    }
    const relativo = `.claude/agents/${agente}.md`
    if (git(copia, 'status', '--porcelain', '--', relativo)) {
      git(copia, 'add', '--', relativo)
      git(copia, '-c', 'user.name=piloto', '-c', 'user.email=piloto@exemplo.invalid', 'commit', '-qm', 'piloto: o modelo e o esforço do teste', '--', relativo)
    }
    if (caso.patch) git(copia, 'apply', caso.patch)
    let prompt
    if (caso.escreveSpec) {
      // a patch do spec-writer é o estado do projeto, e não uma mudança: entra num commit, como se estivesse na main
      if (git(copia, 'status', '--porcelain')) {
        git(copia, 'add', '-A')
        git(copia, '-c', 'user.name=piloto', '-c', 'user.email=piloto@exemplo.invalid', 'commit', '-qm', 'pedido-facil: o estado do projeto')
      }
      prompt = promptDoSpecWriter(copia, caso.extra)
    } else {
      const inicio = git(copia, 'rev-parse', 'HEAD')
      const novos = git(copia, 'ls-files', '--others', '--exclude-standard')
      const spec = novos.split('\n').find((f) => f.startsWith('docs/specs/'))
      if (!spec) return { ok: false, motivo: 'a patch não traz a spec em docs/specs/' }
      // o leitor de fora lê a mudança sem a spec: ela sai da cópia, da lista de arquivos e do prompt
      const semSpec = agente === LEITOR
      if (semSpec) rmSync(join(copia, spec))
      const lista = [git(copia, 'diff', '--name-status', inicio), semSpec ? novos.split('\n').filter((f) => f !== spec).join('\n') : novos].filter(Boolean).join('\n')
      // numa lente, o laço manda também o quando dela e os arquivos da lista que casam com ele (passo 4 do laço)
      const casam = lista.split('\n').map((l) => l.split('\t').at(-1)).filter((f) => caso.quando.some((g) => casaGlob(g, f)))
      const doQuando = agente.startsWith('team-lente-') && caso.quando.length
        ? `Quando da lente: ${caso.quando.join(', ')}.\nArquivos da lista que casam com ele:\n${casam.join('\n') || '(nenhum)'}` : ''
      prompt = [
        semSpec ? `Início: ${inicio}.` : `Spec: ${spec}. Início: ${inicio}. Rodada: ${caso.rodada}.`,
        `Arquivos:\n${lista}`,
        doQuando,
        (({ comandos, final }) => `Saída do validar nesta rodada:\n${comandos.map((c) => validar(copia, c)).join('\n\n')}${final?.length ? `\n\n${VALIDAR_FINAL(final)}` : ''}`)(validacao(copia, caso)),
        caso.extra,
      ].filter(Boolean).join('\n\n')
    }
    const t0 = Date.now()
    // com --agent, o agent é a própria sessão, e o effort do arquivo dele não vale para ela (medido: low e xhigh gastaram
    // os mesmos tokens): o esforço pedido vai também pela opção da sessão. Num caso de lente, vão sempre o modelo e o
    // esforço do arquivo do agent, que é o que o laço usaria.
    const esforco = caso.isolado ? linhaDe(arquivo, 'effort') : troca.effort
    const modelo = caso.isolado && linhaDe(arquivo, 'model') ? ['--model', linhaDe(arquivo, 'model')] : []
    // um caso isolado roda sem a configuração do usuário (veja o topo): só a do projeto da cópia
    const fontes = caso.isolado ? ['--setting-sources', 'project,local'] : []
    const r = await rodar('claude', ['-p', prompt, '--agent', agente, ...modelo, ...(esforco ? ['--effort', esforco] : []), ...fontes, '--permission-mode', 'auto', '--output-format', 'json', '--no-session-persistence'], copia)
    const ms = Date.now() - t0
    let j; try { j = JSON.parse(r.out) } catch { return { ok: false, ms, motivo: `saída não é JSON (código ${r.code}): ${`${r.out}${r.err}`.slice(-300)}` } }
    if (j.is_error) return { ok: false, ms, motivo: `erro da ferramenta: ${j.subtype}: ${String(j.result ?? '').slice(0, 200)}`, texto: j.result }
    const texto = j.result || ''
    if (saida) writeFileSync(join(saida, `${nomeDaSaida(caso, agente, versao)}-${n}.md`), texto)
    const veredito = [formatoDe(caso, texto)].filter(Boolean)
    const { faltou, sobrou, resultado } = conferirTexto(caso, texto)
    const motivo = [...veredito, ...faltou.map((e) => `faltou ${e}`), ...sobrou.map((e) => `sobrou ${e}`)].join('; ')
    // acusou: a resposta bateu num nao-espera:, como o VERDICT: CHANGES num caso limpo
    return { ok: !motivo, valido: !veredito.length && resultado !== 'formato inválido', acusou: sobrou.length > 0, resultado, motivo, texto, ms, saida: j.usage?.output_tokens, custo: j.total_cost_usd, modelos: Object.keys(j.modelUsage || {}) }
  } catch (e) { return { ok: false, motivo: e.message } } finally { rmSync(copia, { recursive: true, force: true }); copias.delete(copia) }
}

// acrescenta (ou troca) a entrada de um caso no resumo.json da pasta do --saida, que pode já trazer os de outra chamada
function gravarResumo(saida, chave, entrada) {
  const arquivo = join(saida, 'resumo.json')
  const resumo = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : { casos: {} }
  resumo.casos = { ...resumo.casos, [chave]: entrada }
  writeFileSync(arquivo, `${JSON.stringify(resumo, null, 2)}\n`)
}

async function principal() {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
  const uso = (msg) => { console.error(msg || 'use: reviewers.mjs [--dir <projeto com time e .git próprio>] [--vezes 3] [--saida <pasta>] [--modelo <modelo>] [--esforco <esforço>] [--caso <nome> | --lentes | --base | --fora] [--versao novo|hoje] [--agente <agent> [--quando <globs>]] [--molde <arquivo do molde>]'); process.exit(2) }
  const DIR = arg('dir') && resolve(arg('dir'))
  const VEZES = Number(arg('vezes', 3))
  // Numa worktree o .git é um arquivo: a cópia dividiria o gitdir, e o checkout dela mexeria no HEAD do original.
  const gitProprio = DIR && statSync(join(DIR, '.git'), { throwIfNoEntry: false })?.isDirectory()
  if ((DIR && !gitProprio) || !(VEZES >= 1)) uso()
  for (const opcao of ['caso', 'versao', 'dir', 'saida', 'agente', 'quando', 'molde']) if (process.argv.includes(`--${opcao}`) && (!arg(opcao) || arg(opcao).startsWith('--'))) uso(`--${opcao} pede um valor`)
  const versao = arg('versao', 'novo')
  if (!['novo', 'hoje'].includes(versao)) uso('--versao é novo ou hoje')
  const grupos = ['caso', 'lentes', 'base', 'fora'].filter((o) => process.argv.includes(`--${o}`))
  if (grupos.length > 1) uso(`use só um de --caso, --lentes, --base e --fora (veio ${grupos.map((g) => `--${g}`).join(' e ')})`)

  let selecionados
  if (arg('caso')) {
    selecionados = [...casos(), ...casosDeLente(), ...casosDaBase(), ...casosDeFora()].filter((c) => c.nome === arg('caso'))
    if (!selecionados.length) uso(`não há o caso ${arg('caso')} em revisores/, revisores/lentes/ nem revisores/base/`)
  } else selecionados = process.argv.includes('--lentes') ? casosDeLente() : process.argv.includes('--base') ? casosDaBase() : process.argv.includes('--fora') ? casosDeFora() : casos()
  // nos casos de fora, a mesma mudança é lida por um papel de cada vez: o --agente troca o do caso, e o --quando é o da lente
  if (arg('agente') || arg('quando')) {
    if (selecionados.some((c) => !c.deFora)) uso('--agente e --quando só valem para os casos de revisores/fora/')
    selecionados = selecionados.map((c) => ({ ...c, agente: arg('agente') || c.agente, quando: arg('quando') ? arg('quando').split(',').map((g) => g.trim()).filter(Boolean) : c.quando }))
  }
  if (process.argv.includes('--versao') && selecionados.some((c) => !c.isolado)) uso('--versao só vale para os casos de lente e da base')
  if (versao === 'hoje') {
    if (arg('caso') && !selecionados[0]['contra-hoje']) uso(`${arg('caso')}: o caso não tem contra-hoje:, e não roda contra a versão de hoje`)
    selecionados = selecionados.filter((c) => c['contra-hoje'])
  }
  // os casos do time precisam do projeto com o time gravado; os de lente e os da base montam a própria cópia
  if (!DIR && selecionados.some((c) => !c.isolado)) uso()
  const arquivoDoAgente = (c) => (c.isolado ? arquivoDoPapel(agenteDe(c, versao), versao) : join(DIR, '.claude/agents', `${c.agente}.md`))

  const saida = arg('saida') && resolve(arg('saida'))
  const troca = { model: arg('modelo'), effort: arg('esforco') }
  // um valor que falta ou um agent sem a linha é erro de uso: sem isto, o teste rodaria com o modelo de sempre
  for (const [opcao, chave] of [['modelo', 'model'], ['esforco', 'effort']]) {
    if (!process.argv.includes(`--${opcao}`)) continue
    if (!troca[chave] || troca[chave].startsWith('--')) uso(`--${opcao} pede um valor`)
    for (const arquivo of new Set(selecionados.map(arquivoDoAgente))) {
      if (existsSync(arquivo) && !new RegExp(`^${chave}:`, 'm').test(readFileSync(arquivo, 'utf8'))) uso(`${basename(arquivo)}: o agent não tem a linha ${chave}:, e o --${opcao} não teria o que trocar`)
    }
  }
  // --molde: a troca da base é conferida em cada agent antes da primeira chamada, para um agent que não troca não gastar
  // as execuções dos casos anteriores a ele
  let molde = null
  const semMarca = new Set()
  if (arg('molde')) {
    const arquivo = resolve(arg('molde'))
    if (!existsSync(arquivo)) uso(`--molde: não achei ${arquivo}`)
    molde = readFileSync(arquivo, 'utf8')
    if (!versaoDoMolde(molde)) uso(`--molde: ${basename(arquivo)} não é um molde dos papéis (o título # Molde dos papéis (vN))`)
    const rodam = new Set(selecionados.map(arquivoDoAgente))
    const todos = new Set([...rodam, ...(DIR && selecionados.some((c) => !c.isolado) ? agentsInstalados(DIR) : [])])
    for (const f of todos) {
      if (!existsSync(f)) continue
      const texto = readFileSync(f, 'utf8')
      if (!marcaDe(texto)) { if (rodam.has(f)) semMarca.add(f); continue }
      try { comBaseDe(texto, molde) } catch (e) { uso(`--molde: ${f}: ${e.message}`) }
    }
    console.log(`MOLDE: v${versaoDoMolde(molde)} (${arquivo})`)
    for (const f of semMarca) console.log(`MOLDE: ${basename(f, '.md')} fica com a base de sempre: não tem o marcador do molde dos papéis`)
  }
  if (troca.model || troca.effort) console.log(`MODELO: ${troca.model || 'o do agent'} · ESFORÇO: ${troca.effort || 'o do agent'}`)
  if (selecionados.some((c) => c.isolado)) console.log(`VERSÃO: ${versao === 'hoje' ? 'hoje (o catálogo e o molde de antes da regra)' : 'nova (o catálogo e o molde atuais)'}`)
  if (saida) mkdirSync(saida, { recursive: true })
  const minimo = Math.ceil(VEZES * 2 / 3)

  // Um sinal não passa pelo finally de executar: sem isto, cada execução em andamento deixaria a cópia para trás.
  for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, () => {
    for (const p of filhos) p.kill('SIGKILL')
    for (const c of copias) rmSync(c, { recursive: true, force: true })
    process.exit(130)
  })

  let reprovou = false
  for (const caso of selecionados) {
    const agente = agenteDe(caso, versao)
    // sem o arquivo do agent, o --agent pode cair na sessão comum, e a resposta não diria nada sobre o revisor
    if (!existsSync(arquivoDoAgente(caso))) {
      console.log(`FAIL ${caso.nome} — não achei ${caso.isolado ? `revisores/agentes/${versao}` : '.claude/agents'}/${agente}.md`); reprovou = true; continue
    }
    const base = caso.isolado ? prepararBase(agente, versao) : DIR
    let rs
    try { rs = await Promise.all(Array.from({ length: VEZES }, (_, i) => executar(base, caso, i + 1, saida, troca, versao, molde))) } finally {
      if (caso.isolado) { rmSync(base, { recursive: true, force: true }); copias.delete(base) }
    }
    const passou = rs.filter((r) => r.ok).length
    const resultados = caso.deFora ? rs.map(r => r.resultado ?? 'sem avaliação') : undefined
    if (resultados) console.log(`LEITURAS ${caso.nome} (${agente}): ${resultados.join(' | ')}`)
    const ruins = (lista) => [...new Set(lista.map((r) => r.motivo))].join(' | ').replace(/\s+/g, ' ').slice(0, 300)
    if (versao === 'hoje') {
      // contra a versão de hoje, o caso prova a regra quando ela não pega: pegar é responder como o caso espera
      const validos = rs.filter((r) => r.valido).length
      if (validos < minimo) { console.log(`FAIL ${caso.nome} (${agente}, de hoje): só ${validos} de ${VEZES} respostas no formato — ${ruins(rs.filter((r) => !r.valido))}`); reprovou = true }
      else if (passou >= minimo) { console.log(`FAIL ${caso.nome} (${agente}, de hoje): também pegou, ${passou} de ${VEZES}`); reprovou = true }
      else console.log(`PASS ${caso.nome} (${agente}, de hoje): não pegou, ${passou} de ${VEZES}`)
    } else if (passou >= minimo) console.log(`PASS ${caso.nome} (${agente}): ${passou} de ${VEZES}`)
    else { console.log(`FAIL ${caso.nome} (${agente}): ${passou} de ${VEZES} — ${ruins(rs.filter((r) => !r.ok))}`); reprovou = true }
    if (saida) {
      const aprovado = versao === 'hoje' ? rs.filter((r) => r.valido).length >= minimo && passou < minimo : passou >= minimo
      gravarResumo(saida, nomeDaSaida(caso, agente, versao), {
        caso: caso.nome, agente, versao: caso.isolado ? versao : null, molde: molde ? `v${versaoDoMolde(molde)}` : null, vezes: VEZES,
        acertos: passou, acusou: rs.filter((r) => r.acusou).length, limpo: limpo(caso), trocada: molde ? !semMarca.has(arquivoDoAgente(caso)) : null, passou: aprovado,
        resultados,
      })
    }
    // a mediana do tempo e dos tokens de saída das execuções que chamaram o revisor, e o modelo que respondeu, como a
    // ferramenta informa. Os tokens de saída mostram o esforço: o mesmo modelo com mais esforço escreve e pensa mais.
    const mediana = (xs) => { const o = xs.filter((x) => x != null).sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : null }
    const ms = mediana(rs.map((r) => r.ms)), saidaTok = mediana(rs.map((r) => r.saida))
    const modelos = [...new Set(rs.flatMap((r) => r.modelos || []))].join(', ')
    const custo = rs.reduce((soma, r) => soma + (r.custo || 0), 0)
    if (ms != null) console.log(`TEMPO ${caso.nome}: ${Math.round(ms / 1000)} s${saidaTok != null ? ` · ${saidaTok} tokens de saída` : ''}${modelos ? ` · ${modelos}` : ''}${custo ? ` · US$ ${custo.toFixed(2)} nas ${VEZES}` : ''}`)
  }
  console.log(`RESULTADO: ${reprovou ? 'FAIL' : 'PASS'}`)
  process.exit(reprovou ? 1 : 0)
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await principal()
