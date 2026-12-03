#!/usr/bin/env node
// Monta TIME/team.html a partir de TIME/team.json (formato em ../references/dados.md).
// Uso: node montar.mjs <pasta TIME> [--conferir] [--molde]. Node 18+, sem dependências.
// --conferir: só confere os dados e se eles e os agents batem com os arquivos do time, sem gravar o team.html; e, nos
// papéis no molde de hoje, se a base do molde (../../build-with-team-setup/references/papeis.md) está inteira. Sem esse
// papeis.md, avisa que não conferiu a base e segue.
// --molde: recusa também um papel num molde mais velho que o desta instalação, ou sem o marcador do molde na primeira
// linha (conta como v0, como no update). Só o laço usa, porque ele depende do formato do molde.
// Junta o visualizador fixo (references/viewer.html), a biblioteca (references/vendor, embutida comprimida,
// para abrir sem internet e caber no painel do app) e o modelo do time, com os nós fixos do laço.
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REF = join(dirname(fileURLToPath(import.meta.url)), '..', 'references');
const MODULOS = {
  react: 'react.mjs',
  'react/jsx-runtime': 'react-jsx-runtime.mjs',
  'react-dom': 'react-dom.mjs',
  'react-dom/client': 'react-dom-client.mjs',
  '@xyflow/react': 'xyflow-react.mjs',
  htm: 'htm.mjs',
};

function sair(msg) {
  console.error(msg);
  process.exit(1);
}

// grava sem seguir link simbólico (um repositório pode versionar um link no lugar do arquivo, e a gravação iria
// para onde ele apontasse) e de uma vez: num arquivo novo, depois renomeado, para uma interrupção não deixar o
// arquivo pela metade. O passo.mjs do setup grava a página e o histórico por aqui também
export function gravar(destino, texto) {
  let link = false;
  try { link = lstatSync(destino).isSymbolicLink(); } catch {}
  if (link) throw new Error(`${destino} é um link simbólico: não gravo através de links.`);
  const tmp = `${destino}.tmp`;
  rmSync(tmp, { force: true });
  try {
    writeFileSync(tmp, texto, { flag: 'wx' });
    renameSync(tmp, destino);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
}

// ---------- validação ----------
const texto = (v) => typeof v === 'string' && v.trim() !== '';
const listaDeTextos = (v) => Array.isArray(v) && v.every(texto);
// um modelo por ferramenta do time, como {"claude": "sonnet · high", "codex": "gpt-6-luna · xhigh"}
const modelosOk = (m, ferramentas) => m && typeof m === 'object' && !Array.isArray(m)
  && ferramentas.every((f) => texto(m[f])) && Object.keys(m).every((f) => ferramentas.includes(f));

export function validar(d) {
  const p = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['o arquivo não é um objeto JSON'];
  if (!texto(d.projeto)) p.push('falta "projeto"');
  if (!Array.isArray(d.ferramentas) || !d.ferramentas.length || !d.ferramentas.every((f) => f === 'claude' || f === 'codex') || new Set(d.ferramentas).size !== d.ferramentas.length) {
    p.push('"ferramentas" deve ser uma lista com "claude", "codex" ou os dois, sem repetir');
  }
  const b = d.builder;
  if (!b || typeof b !== 'object') p.push('falta "builder"');
  else {
    if (Array.isArray(d.ferramentas) && !modelosOk(b.modelos, d.ferramentas)) p.push(`"builder.modelos" deve ter um texto para cada ferramenta (${(d.ferramentas || []).join(', ')}) e só para elas`);
    if (typeof b.exigido !== 'boolean') p.push('"builder.exigido" deve ser true ou false');
    if (!texto(b.base)) p.push('falta "builder.base"');
    if (typeof b.allowlist !== 'boolean') p.push('"builder.allowlist" deve ser true ou false');
    if (!listaDeTextos(b.validar)) p.push('"builder.validar" deve ser uma lista de comandos (vazia se não houver nenhum)');
    if (b.validar_final !== undefined && !listaDeTextos(b.validar_final)) p.push('"builder.validar_final", quando existe, deve ser uma lista de comandos');
    if ('validar-final' in b) p.push('"builder.validar-final" não existe no team.json: use "validar_final", com sublinhado');
    if (!listaDeTextos(b.sempre_parar)) p.push('"builder.sempre_parar" deve ser uma lista de textos');
  }
  if (!Array.isArray(d.agents) || !d.agents.length) {
    p.push('falta "agents", a lista dos papéis e das lentes');
    return p;
  }
  const vistos = new Set();
  d.agents.forEach((a, i) => {
    const nome = `agents[${i}]${texto(a?.id) ? ` (${a.id})` : ''}`;
    if (!a || typeof a !== 'object') return p.push(`${nome} não é um objeto`);
    if (!texto(a.id)) p.push(`${nome}: falta "id"`);
    else if (vistos.has(a.id)) p.push(`${nome}: id repetido`);
    else vistos.add(a.id);
    for (const c of ['tipo', 'titulo', 'sub', 'faz', 'responde']) if (!texto(a[c])) p.push(`${nome}: falta "${c}"`);
    if (a.fala !== undefined && !texto(a.fala)) p.push(`${nome}: "fala", se existir, deve ser um texto`);
    if (a.tipo === 'lente' && a.fala !== undefined) p.push(`${nome}: a lente não leva "fala", porque o cartão dela diz quando ela entra, a partir do "quando"`);
    if (Array.isArray(d.ferramentas) && !modelosOk(a.modelos, d.ferramentas)) p.push(`${nome}: "modelos" deve ter um texto para cada ferramenta (${d.ferramentas.join(', ')}) e só para elas`);
    if (texto(a.tipo) && !['produz', 'revisa', 'lente', 'aceite'].includes(a.tipo)) p.push(`${nome}: tipo "${a.tipo}" inválido (produz, revisa, lente ou aceite)`);
    if (!listaDeTextos(a.cuida) || !a.cuida.length) p.push(`${nome}: "cuida" deve ser uma lista com pelo menos um item`);
    if (!listaDeTextos(a.regras)) p.push(`${nome}: "regras" deve ser uma lista de textos (vazia se não houver nenhuma)`);
    if (!Array.isArray(a.skills) || !a.skills.every((s) => texto(s?.nome) && (s.rede === undefined || texto(s.rede)))
      || new Set(a.skills.map((s) => s.nome)).size !== a.skills.length) {
      p.push(`${nome}: "skills" deve ser uma lista de {"nome"} sem nomes repetidos, com "rede" só na que usa rede (vazia se não houver nenhuma)`);
    }
    if (a.tipo === 'lente') {
      if (Array.isArray(a.quando)) p.push(`${nome}: "quando" deve ser um texto em palavras, como "a mudança mexe nas telas", e não a lista de caminhos do team.md`);
      else if (!texto(a.quando)) p.push(`${nome}: lente sem "quando"`);
      if (!listaDeTextos(a.checa) || !a.checa.length) p.push(`${nome}: lente sem "checa"`);
    }
    // o aceite diz como usa o app: ligar, onde, a conta de teste e desligar, em palavras
    if (a.tipo === 'aceite' && (!listaDeTextos(a.como) || !a.como.length)) p.push(`${nome}: aceite sem "como", os itens do Como usar do papel`);
  });
  // a ordem do team.md e o tipo que cada id tem
  const ids = d.agents.map((a) => a?.id);
  // o aceite é opcional, um só, e vem por último
  const esperado = (id, i) => (i < 3 ? id === ['spec-writer', 'revisor-codigo', 'revisor-testes'][i] : /^lente-./.test(id ?? '') || (id === 'aceite' && i === ids.length - 1));
  if (ids.length < 3 || !ids.every(esperado)) {
    p.push(`a ordem de "agents" deve ser spec-writer, revisor-codigo, revisor-testes, depois as lentes (lente-<nome>) e, por último, o aceite, se o time o tem; veio: ${ids.join(', ')}`);
  }
  const TIPO = { 'spec-writer': 'produz', 'revisor-codigo': 'revisa', 'revisor-testes': 'revisa', aceite: 'aceite' };
  for (const a of d.agents) {
    const t = TIPO[a?.id] ?? (/^lente-/.test(a?.id ?? '') ? 'lente' : null);
    if (t && texto(a.tipo) && a.tipo !== t) p.push(`${a.id}: o tipo deve ser "${t}", veio "${a.tipo}"`);
  }
  return p;
}

// ---------- modelo interno do visualizador ----------
const lista = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);

const FERRAMENTA = { claude: 'Claude', codex: 'Codex' };
// o selo mostra o modelo da primeira ferramenta; o painel mostra todos
export const selo = (m, fs) => m[fs[0]];
export const todos = (m, fs) => fs.map((f) => `${FERRAMENTA[f]} ${m[f]}`).join(' · ');

export function montarModelo(d, gerado) {
  const b = d.builder, fs = d.ferramentas;
  const [spec, ...outros] = d.agents.map((a) => ({
    id: a.id, tipo: a.tipo, titulo: a.titulo, sub: a.sub, modelo: selo(a.modelos, fs), modelos: todos(a.modelos, fs),
    papel: a.faz, ...(a.fala && { fala: a.fala }), cuida: a.cuida,
    ...(a.tipo === 'lente' && { quando: a.quando, checa: a.checa }),
    ...(a.tipo === 'aceite' && { como: a.como }),
    skills: a.skills.map((s) => ({ n: s.nome, ...(s.rede && { rede: s.rede }) })),
    regras: a.regras, responde: a.responde,
  }));
  // o aceite não revisa a mudança: ele roda sozinho, depois de todos os PASS
  const revisores = outros.filter((a) => a.tipo !== 'aceite'), aceite = outros.find((a) => a.tipo === 'aceite');
  const lentes = revisores.filter((a) => a.tipo === 'lente');
  const vf = Array.isArray(b.validar_final) ? b.validar_final : [];
  const nos = [
    {
      id: 'voce', tipo: 'voce', titulo: 'Você', sub: 'pede a feature',
      papel: 'Você chama o laço com a feature em uma frase, ou com o caminho de uma spec que já existe.',
      cuida: ['o laço confere o time, a base, a branch e a árvore antes de começar', 'o validar roda uma vez, para saber o que já falhava'],
    },
    spec,
    {
      id: 'aprova', tipo: 'decide', titulo: 'Você aprova a spec', sub: 'ajusta e volta, ou ok',
      papel: 'A spec fica gravada em docs/specs/. Você ajusta até ficar certa, e o seu ok vale como autorização para mexer no código.',
      cuida: ['ajuste pequeno: o builder edita a spec', 'mudança de escopo: o spec-writer reescreve', 'conflito com uma regra do negócio: você decide antes de aprovar', 'risco que a spec deixa de fora: você decide se ele entra'],
    },
    {
      id: 'builder', tipo: 'produz', titulo: 'Builder', sub: 'a própria sessão', modelo: selo(b.modelos, fs), modelos: todos(b.modelos, fs),
      papel: 'Implementa a spec aprovada, roda o validar até passar e nunca aprova o próprio código.',
      fala: 'Eu implemento a spec aprovada, rodo o validar até passar e nunca aprovo o meu próprio código.',
      cuida: [
        b.validar.length ? `${lista(b.validar)} antes de chamar os revisores` : 'sem validar: o projeto não tem comando offline',
        ...(vf.length ? [`${lista(vf)} uma vez, depois que todos os revisores aprovam`] : []),
        'não faz commit sem você pedir',
      ],
      exigido: b.exigido, validar: b.validar, validar_final: vf, sempre_parar: b.sempre_parar, base: b.base, allowlist: b.allowlist,
    },
    ...revisores,
    {
      id: 'pass', tipo: 'decide', titulo: 'Todos PASS?', sub: 'o laço decide',
      papel: 'Cada revisor responde PASS ou CHANGES. Achados de um PASS não bloqueiam e vão para o resumo.',
      cuida: [
        'CHANGES: o builder corrige ou contesta com evidência',
        'contestação mantida: você decide se corrige ou ignora',
        'na 3ª rodada com CHANGES, o laço para e você decide',
      ],
    },
    ...(aceite ? [aceite] : []),
    {
      id: 'resumo', tipo: 'voce', titulo: 'Resumo para você', sub: 'critério a critério',
      papel: 'Critério a critério, com a evidência de cada um. O commit é oferecido; push e MR são seus.',
      cuida: ['a feature entra no histórico, que a retro lê depois'],
    },
  ];
  const doBuilder = revisores.map((r) => ['builder', r.id]);
  const aoPass = revisores.map((r) => [r.id, 'pass']);
  // na feature simulada, a mudança toca só a primeira lente; as outras dormem
  const [tocada, ...dormem] = lentes;
  const rodam = revisores.filter((r) => !dormem.includes(r));
  const arestas = [
    ['voce', spec.id], [spec.id, 'aprova'], ['aprova', 'builder'], ...doBuilder, ...aoPass,
    ...(aceite ? [['pass', 'aceite', 'sim'], ['aceite', 'resumo', 'viu funcionando']] : [['pass', 'resumo', 'sim']]),
    ['pass', 'builder', 'não · volta, máx. 2', 'loop'],
    ...(aceite ? [['aceite', 'builder', 'faltou · volta', 'loop']] : []),
  ];
  const simulacao = [
    { nos: ['voce'], txt: 'Você pede a feature em uma frase.' },
    { nos: [spec.id], via: [['voce', spec.id]], txt: 'O spec-writer escreve a spec com critérios que dá para provar.' },
    { nos: ['aprova'], via: [[spec.id, 'aprova']], txt: 'Você lê e aprova a spec. Sem o seu ok, nada de código.' },
    {
      nos: ['builder'], via: [['aprova', 'builder']],
      txt: b.validar.length
        ? `O builder implementa e roda ${lista(b.validar)} até ${b.validar.length > 1 ? 'passarem' : 'passar'}.`
        : 'O builder implementa a spec aprovada.',
    },
    {
      nos: rodam.map((r) => r.id), via: rodam.map((r) => ['builder', r.id]), dormem: dormem.map((r) => r.id),
      txt: dormem.length
        ? `Os revisores rodam em paralelo. Esta mudança só toca a ${tocada.titulo}; as outras lentes dormem.`
        : lentes.length
          ? 'Os revisores rodam em paralelo; a lente entra porque a mudança toca nela.'
          : 'Os revisores de código e de testes rodam em paralelo.',
    },
    { nos: ['pass'], via: rodam.map((r) => [r.id, 'pass']), txt: vf.length ? `Todos PASS? Se algum der CHANGES, volta ao builder, no máximo 2 vezes. Com todos PASS, roda ${lista(vf)} uma vez.` : 'Todos PASS? Se algum der CHANGES, volta ao builder, no máximo 2 vezes.' },
    ...(aceite ? [{ nos: ['aceite'], via: [['pass', 'aceite']], txt: 'O aceite usa a feature pronta e confere os critérios pelo uso. Se faltar algo, volta ao builder.' }] : []),
    { nos: ['resumo'], via: [[aceite ? 'aceite' : 'pass', 'resumo']], txt: aceite ? 'Você recebe o resumo critério a critério, com a prova de uso. O MR é seu.' : 'Você recebe o resumo critério a critério. O MR é seu.' },
  ];
  // o topo mostra cada fato numa etiqueta com ícone
  const fatos = { agents: d.agents.length, ferramentas: lista(d.ferramentas.map((f) => FERRAMENTA[f])) };
  return { projeto: d.projeto, fatos, gerado, nos, arestas, simulacao };
}

// ---------- montagem ----------
const BIBLIOTECA = '<!-- @@BIBLIOTECA@@ -->';
const trocar = (html, marcador, valor) => {
  const partes = html.split(marcador);
  if (partes.length !== 2) throw new Error(`O viewer.html deveria ter o marcador ${marcador} uma vez só; tem ${partes.length - 1}.`);
  return partes.join(valor);
};

// as partes do team.html: o visualizador já com os dados (falta só a biblioteca no marcador), o estilo e os módulos.
// O passo.mjs do setup leva essas partes comprimidas na própria página e junta tudo no navegador.
export function partesDoShow(dados) {
  const hoje = new Date(), dois = (n) => String(n).padStart(2, '0');
  const modelo = montarModelo(dados, `${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}`);
  // "<" escapado: nenhum texto do time fecha o <script> dos dados
  const json = JSON.stringify(modelo).replace(/</g, '\\u003c');
  const viewer = trocar(readFileSync(join(REF, 'viewer.html'), 'utf8'), '@@DADOS@@', json);
  if (!viewer.includes(BIBLIOTECA)) throw new Error(`O viewer.html deveria ter o marcador ${BIBLIOTECA}.`);
  return {
    viewer, marcador: BIBLIOTECA, modelo,
    css: readFileSync(join(REF, 'vendor', 'xyflow-style.css'), 'utf8'),
    modulos: Object.fromEntries(Object.entries(MODULOS).map(([nome, arq]) => [nome, readFileSync(join(REF, 'vendor', arq), 'utf8')])),
  };
}

// ---------- a base do molde inteira em cada papel ----------
// Um papel tem a base (Papel, Lê, Checa, Limites e Responda; numa lente, a Checa é do projeto) copiada do molde. Confere
// que ela está lá sem corte, e o Papel sem sobra, só nos papéis no molde de hoje: um papel mais velho difere da base de
// propósito, e o --molde cuida dele. Em todo papel: o texto do Papel aparece uma vez na seção Papel e em nenhuma outra da
// base (as do projeto, como Em poucas palavras, podem repetir a frase); cada item do Lê do molde está na seção Lê; os
// Limites (os comuns, ou os do aceite) estão inteiros; e a seção Responda traz o formato do papel, com as regras dele (no
// spec-writer, o bloco da spec; nos revisores, a frase "Em `## Spec`, marque cada…" e o formato VERDICT; numa lente, o
// formato VERDICT; no aceite, o Formato do aceite). No núcleo e no aceite, também cada item do Checa do molde.
// Tolera o que se adapta ao copiar: a maiúscula, o negrito, a quebra de linha, as aspas curvas, o travessão, a crase no
// lugar do apóstrofo, o título "### Formato VERDICT", a seção "## Formato VERDICT…" (ou "## Formato do aceite") logo
// depois da Responda, que conta como parte dela, e a frase que abre a Responda ("No formato VERDICT…", "Exatamente neste
// formato:"). Pega o corte de um gerador que procurou "**Responda:**", com dois-pontos, quando o molde traz "**Responda**
// exatamente…": a Responda gravada começou num pedaço do Papel ("ransforma o pedido…") e ficou sem o formato da spec.
// as seções de um texto: os títulos "## " (ou até o nível dado) fora de bloco de código
function secoes(texto, nivel) {
  const re = new RegExp(`^#{2,${nivel}} `), saida = [];
  let cerca = false, cur = null;
  for (const l of texto.split('\n')) {
    if (/^\s*(```|~~~)/.test(l)) cerca = !cerca;
    if (!cerca && re.test(l)) { cur = { titulo: l.replace(/^#+\s+/, '').trim(), linhas: [] }; saida.push(cur); continue; }
    cur?.linhas.push(l);
  }
  return saida;
}
// compara sem negrito, sem quebra de linha, sem espaço repetido e sem caixa, com as aspas curvas, o travessão e a crase
// nas formas simples; o item perde o marcador de lista e a pontuação do fim. Cada item guarda o texto para comparar (n)
// e o para mostrar (o)
const normal = (s) => s.replace(/\*\*/g, '').replace(/[“”„]/g, '"').replace(/[‘’`]/g, "'").replace(/[—–]/g, '-')
  .replace(/\s+/g, ' ').trim().toLowerCase();
const item = (o) => ({ o, n: normal(o).replace(/[;.:,]+$/, '') });
const itens = (linhas) => linhas.filter((l) => l.trim() && !/^\s*(```|~~~)/.test(l)).map((l) => {
  return item(l.replace(/^\s*(-|\d+\.)\s+/, '').replace(/\s+/g, ' ').trim());
}).filter((x) => x.n);
// a versão do molde de um papel, pelo marcador da primeira linha; um papel sem ele conta como v0, como no update
export const versao = (t) => Number(t.replace(/^\uFEFF/, '').split('\n', 1)[0].trim()
  .match(/^<!--\s*build-with-team\s*·\s*[\w-]+\s*·\s*molde v(\d+)\s*-->$/)?.[1] ?? 0);
// a base de cada tipo de papel, lida do molde; null se o molde não tem o formato esperado
function baseDoMolde(molde) {
  const M = secoes(molde, 3), achar = (re) => M.find((s) => re.test(s.titulo));
  // os campos de um papel no molde, pelo "**Nome" no começo da linha, com ou sem os dois-pontos
  const campos = (sec) => {
    const out = {}; let atual = null;
    for (const l of sec?.linhas ?? []) {
      const m = l.match(/^\*\*([^*]+?):?\*\*:?\s*(.*)$/);
      if (m) { atual = m[1].trim(); out[atual] = [m[2]]; continue; }
      if (atual) out[atual].push(l);
    }
    return out;
  };
  const [lim, limAceite, verdict, fAceite] = [/^Limites comuns/, /^Limites do aceite/, /^Formato VERDICT/, /^Formato do aceite/].map(achar);
  if (!lim || !limAceite || !verdict || !fAceite) return null;
  const papel = (c) => item(c.Papel.join(' ').trim());
  // as seções da base em que o texto do Papel não pode aparecer de novo; numa lente, a Checa é do projeto
  const NUCLEO = ['Lê', 'Checa', 'Limites', 'Responda'], LENTE = ['Lê', 'Limites', 'Responda'];
  const base = {};
  for (const id of ['spec-writer', 'revisor-codigo', 'revisor-testes', 'lente', 'aceite']) {
    const c = campos(achar(id === 'lente' ? /^lente-/ : new RegExp(`^${id}$`)));
    if (!c.Papel || !c['Lê'] || !c.Checa || !c.Responda) return null;
    // a Responda: no spec-writer, o bloco da spec com as regras dele, sem a frase que abre ("exatamente neste formato:");
    // nos revisores, a frase de depois de "no formato VERDICT." ("Em `## Spec`, marque cada…") e o formato VERDICT
    const frase = c.Responda.join(' ').replace(/^.*?formato VERDICT\.?/i, '').trim();
    const responda = id === 'spec-writer' ? itens(c.Responda.slice(1))
      : id === 'aceite' ? itens(fAceite.linhas)
        : [...(id === 'lente' || !frase ? [] : [item(frase)]), ...itens(verdict.linhas)];
    base[id] = {
      papel: papel(c), le: itens(c['Lê']), limites: itens((id === 'aceite' ? limAceite : lim).linhas), responda,
      ...(id !== 'lente' && { checa: itens(c.Checa) }), outras: id === 'lente' ? LENTE : NUCLEO,
    };
  }
  return base;
}
// o que falta ou sobra da base num papel, uma linha por problema
function faltaNaBase(id, texto, base) {
  const b = base[id] ?? (id.startsWith('lente-') ? base.lente : null);
  if (!b) return [];
  const S = secoes(texto, 2), problemas = [];
  // a seção pelo título; a Responda leva junto a seção logo depois dela quando é o formato copiado com o título do molde
  // ("## Formato VERDICT (revisores e lentes)", "## Formato do aceite"), que o gerador pode gravar no mesmo nível
  const sec = (nome) => {
    const i = S.findIndex((x) => new RegExp(`^${nome}(\\s|$)`).test(x.titulo));
    if (i < 0) return null;
    const junta = nome === 'Responda' && /^Formato (VERDICT|do aceite)(\s|$)/i.test(S[i + 1]?.titulo ?? '');
    return normal([...S[i].linhas, ...(junta ? S[i + 1].linhas : [])].join('\n'));
  };
  const corte = (s) => (s.length > 90 ? `${s.slice(0, 90)}…` : s);
  const confere = (nome, esperados) => {
    const t = sec(nome);
    if (t === null) problemas.push(`${id}.md: não tem a seção ${nome}`);
    else for (const e of esperados) if (!t.includes(e.n)) problemas.push(`${id}.md: falta na seção ${nome}: «${corte(e.o)}»`);
  };
  confere('Lê', b.le);
  if (b.checa) confere('Checa', b.checa);
  confere('Limites', b.limites);
  confere('Responda', b.responda);
  // sem a 1ª letra, a conta pega também o pedaço que começa no meio da palavra, como o "ransforma…"
  const p = b.papel.n.slice(1), conta = (nome) => (sec(nome) ?? '').split(p).length - 1, naPapel = conta('Papel');
  if (naPapel === 0) problemas.push(`${id}.md: falta na seção Papel: «${corte(b.papel.o)}»`);
  if (naPapel > 1) problemas.push(`${id}.md: sobra: o texto do Papel aparece ${naPapel} vezes na seção Papel`);
  for (const outra of b.outras) if (conta(outra)) problemas.push(`${id}.md: sobra: o texto do Papel aparece também na seção ${outra}`);
  return problemas;
}

// só monta quando é chamado direto; o passo.mjs do setup importa daqui a validação e as partes
function main() {
  const conferir = process.argv.includes('--conferir'), time = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!time) sair('Uso: node montar.mjs <pasta do time, como .agents/team> [--conferir]');
  const entrada = resolve(time, 'team.json');
  let dados;
  try {
    dados = JSON.parse(readFileSync(entrada, 'utf8'));
  } catch (e) {
    sair(`Não consegui ler ${entrada}: ${e.message}`);
  }
  const problemas = validar(dados);
  if (problemas.length) {
    sair(`${entrada} tem ${problemas.length} problema(s), e o team.html não foi gravado:\n${problemas.map((p) => `- ${p}`).join('\n')}`);
  }
  // o team.json é uma cópia dos arquivos do time, escrita pelo modelo: tem de ter os mesmos agents que eles e ser
  // mais novo que todos. Sem team.md na pasta (um teste, só com o team.json), não há com o que comparar
  if (existsSync(resolve(time, 'team.md'))) {
    // só os arquivos com nome de papel (dados.md): uma nota solta na pasta não conta como agent
    const mds = readdirSync(time).filter((f) => f === 'team.md' || /^(spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)\.md$/.test(f));
    const ids = mds.filter((f) => f !== 'team.md').map((f) => f.slice(0, -3)), noJson = dados.agents.map((a) => a.id);
    const quando = statSync(entrada).mtimeMs;
    const fora = [
      ...ids.filter((x) => !noJson.includes(x)).map((x) => `${x}.md não está no team.json`),
      ...noJson.filter((x) => !ids.includes(x)).map((x) => `${x} está no team.json, mas não há ${x}.md`),
      ...mds.filter((f) => statSync(join(time, f)).mtimeMs > quando).map((f) => `${f} mudou depois do team.json`),
    ];
    // os agents do Claude e do Codex levam uma cópia do papel, que é o prompt deles: tem de ser o arquivo de hoje.
    // Ficam na raiz do projeto, dois níveis acima do TIME (.agents/team)
    const raiz = resolve(time, '..', '..');
    // compara sem depender do fim de linha (\r\n num checkout do Windows)
    const ler = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    for (const id of ids) {
      const papel = ler(join(time, `${id}.md`)).trim();
      const claude = `.claude/agents/team-${id}.md`, codex = `.codex/agents/team_${id.replace(/-/g, '_')}.toml`;
      if (existsSync(join(raiz, claude)) && ler(join(raiz, claude)).replace(/^---\n[\s\S]*?\n---(\n|$)/, '').trim() !== papel) fora.push(`${claude} não traz o ${id}.md de hoje`);
      if (existsSync(join(raiz, codex))) {
        const prompt = ler(join(raiz, codex)).match(/developer_instructions\s*=\s*'''\n?([\s\S]*?)'''/)?.[1];
        if (prompt === undefined) fora.push(`${codex} não tem o developer_instructions entre ''' (veja adaptadores.md)`);
        else if (prompt.trim() !== papel) fora.push(`${codex} não traz o ${id}.md de hoje`);
      }
    }
    const moldes = join(REF, '..', '..', 'build-with-team-setup', 'references', 'papeis.md');
    const molde = existsSync(moldes) ? ler(moldes) : null, atual = Number(molde?.match(/Molde dos papéis \(v(\d+)\)/)?.[1]);
    const textos = Object.fromEntries(ids.map((id) => [id, ler(join(time, `${id}.md`))]));
    if (process.argv.includes('--molde') && molde) {
      for (const id of ids) {
        const v = versao(textos[id]);
        if (v === 0 && atual > 0) fora.push(`${id}.md não tem o marcador do molde na primeira linha (<!-- build-with-team · ${id} · molde vN -->), e conta como v0; o de hoje é o v${atual}: rode o update`);
        else if (v < atual) fora.push(`${id}.md está no molde v${v}, e o de hoje é o v${atual}: rode o update`);
      }
    }
    // no --conferir, a base do molde inteira em cada papel no molde de hoje, na mesma lista do que não bate: um problema
    // não esconde o outro
    let cortes = [];
    if (conferir && !molde) console.error(`aviso: não achei ${moldes}, e não conferi a base do molde nos papéis.`);
    if (conferir && molde) {
      const base = baseDoMolde(molde);
      if (!base) sair(`${moldes} não tem as seções que o montar.mjs lê para conferir a base dos papéis.`);
      cortes = ids.flatMap((id) => (versao(textos[id]) === atual ? faltaNaBase(id, textos[id], base) : []));
    }
    if (fora.length || cortes.length) {
      const partes = [
        ...(fora.length ? [`O team.json ou os agents não batem com os arquivos do time${conferir ? '' : ', e o team.html não foi gravado'}. Os dois são cópias do team.md e dos papéis: escreva de novo o que não bate (o team.json pelo dados.md, os agents pelo adaptadores.md).`] : []),
        ...(cortes.length ? [`A base do molde v${atual} não está inteira nos papéis do time. Ela vem do papeis.md do setup: copie de novo a parte que falta ou sobra, sem mexer nas partes do projeto, e refaça os agents (adaptadores.md) e o team.json.`] : []),
      ];
      // a lista vai por último: quem só mostra o fim da saída (o contrato do piloto) mostra o papel e o que falta
      sair(`${partes.join('\n')}\nDepois rode o montar.mjs outra vez.\n${[...fora, ...cortes].map((p) => `- ${p}`).join('\n')}`);
    }
  }
  if (conferir) {
    console.log(existsSync(resolve(time, 'team.md')) ? `${entrada}: em dia com os arquivos do time` : `${entrada}: sem team.md na pasta, conferi só o formato do team.json`);
    return;
  }

  const { viewer, css, modulos, modelo } = partesDoShow(dados);
  // a biblioteca vai comprimida: com ela crua, o team.html passa de 500 KB, e o painel do app não abre acima de ~300 KB.
  // O carregador no fim do viewer descomprime e monta o import map no navegador
  const gz = gzipSync(JSON.stringify({ css, modulos }), { level: 9 }).toString('base64');
  const biblioteca = `<script type="text/plain" id="biblioteca" data-forma="gz">${gz}</script>`;
  const saida = trocar(viewer, BIBLIOTECA, biblioteca);
  const destino = resolve(time, 'team.html'), kb = Math.round(Buffer.byteLength(saida) / 1024);
  gravar(destino, saida);
  console.log(`${destino}: ${dados.agents.length} agents, ${modelo.nos.length} nós, ${modelo.arestas.length} arestas, ${modelo.simulacao.length} passos, ${kb} KB`);
  // o painel do Claude desktop não abre página muito maior que isso
  if (kb > 290) console.error(`aviso: o team.html tem ${kb} KB, e o painel do app pode não abri-lo acima de ~300 KB. Se não abrir, abra-o com open (macOS) ou xdg-open (Linux).`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { sair(e.message); }
}
