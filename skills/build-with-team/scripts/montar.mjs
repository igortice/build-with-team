#!/usr/bin/env node
// Monta TIME/team.html a partir de TIME/team.json (formato em ../references/dados.md).
// Uso: node montar.mjs <pasta TIME> [--conferir] [--molde]. Node 18+, sem dependências.
// --conferir: só confere os dados e se eles e os agents batem com os arquivos do time, sem gravar o team.html; e, nos
// papéis no molde de hoje, se a base do molde (../references/papeis.md) está inteira. Sem esse
// papeis.md, avisa que não conferiu a base e segue.
// --molde: recusa também um papel num molde mais velho que o desta instalação, ou sem o marcador do molde na primeira
// linha (conta como v0, como no update). Só o laço usa, porque ele depende do formato do molde.
// Junta o visualizador fixo (references/viewer.html), a biblioteca (references/vendor, embutida comprimida,
// para abrir sem internet e caber no painel do app) e o modelo do time, com os nós fixos do laço.
import { exigirSemSegredos } from './segredos.mjs';
import { conferirAcesso, jsonSeguro } from './conferir-acesso.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { textosDe } from './textos/index.mjs';

// as frases saem na língua do time: português até ela ser conhecida (o team.json lido, ou o passo.mjs, que fixa a do
// rascunho por aqui, e então a validação, o show e as mensagens deste arquivo saem na mesma língua da página)
let T = textosDe();
export const usarIdioma = (idioma) => (T = textosDe(idioma));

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
  if (link) throw new Error(T.montar.gravar.link(destino));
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
  try { exigirSemSegredos(d); } catch (e) { return [e.message]; }
  const p = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) return [T.montar.validar.naoEObjeto];
  if (!texto(d.projeto)) p.push(T.montar.validar.faltaProjeto);
  // "idioma": a língua do time, em código curto como "en"; sem ele, o time é em português do Brasil
  if (d.idioma !== undefined && !texto(d.idioma)) p.push(T.montar.validar.idiomaInvalido);
  const emPortugues = !texto(d.idioma) || ['pt-br', 'pt'].includes(d.idioma.trim().toLowerCase());
  if (!Array.isArray(d.ferramentas) || !d.ferramentas.length || !d.ferramentas.every((f) => f === 'claude' || f === 'codex') || new Set(d.ferramentas).size !== d.ferramentas.length) {
    p.push(T.montar.validar.ferramentas);
  }
  const b = d.builder;
  if (!b || typeof b !== 'object') p.push(T.montar.validar.faltaBuilder);
  else {
    if (Array.isArray(d.ferramentas) && !modelosOk(b.modelos, d.ferramentas)) p.push(T.montar.validar.builderModelos((d.ferramentas || []).join(', ')));
    if (typeof b.exigido !== 'boolean') p.push(T.montar.validar.builderExigido);
    if (!texto(b.base)) p.push(T.montar.validar.faltaBuilderBase);
    if (typeof b.allowlist !== 'boolean') p.push(T.montar.validar.builderAllowlist);
    if (!listaDeTextos(b.validar)) p.push(T.montar.validar.builderValidar);
    if (b.validar_final !== undefined && !listaDeTextos(b.validar_final)) p.push(T.montar.validar.builderValidarFinal);
    if ('validar-final' in b) p.push(T.montar.validar.builderValidarFinalHifen);
    if (!listaDeTextos(b.sempre_parar)) p.push(T.montar.validar.builderSempreParar);
  }
  if (!Array.isArray(d.agents) || !d.agents.length) {
    p.push(T.montar.validar.faltaAgents);
    return p;
  }
  const vistos = new Set();
  d.agents.forEach((a, i) => {
    const nome = `agents[${i}]${texto(a?.id) ? ` (${a.id})` : ''}`;
    if (!a || typeof a !== 'object') return p.push(T.montar.validar.agentNaoEObjeto(nome));
    if (!texto(a.id)) p.push(T.montar.validar.faltaId(nome));
    else if (vistos.has(a.id)) p.push(T.montar.validar.idRepetido(nome));
    else vistos.add(a.id);
    for (const c of ['tipo', 'titulo', 'sub', 'faz', 'responde']) if (!texto(a[c])) p.push(T.montar.validar.faltaCampo(nome, c));
    if (a.fala !== undefined && !texto(a.fala)) p.push(T.montar.validar.falaInvalida(nome));
    // sem a "fala", a página monta a frase do cartão em português ("Eu entro quando…", o verbo conjugado em português)
    if (a.fala === undefined && !emPortugues) p.push(T.montar.validar.faltaFala(nome, d.idioma.trim()));
    // a página monta a fala da lente em português ("Eu entro quando…"): num time em outra língua, a lente leva a "fala"
    if (a.tipo === 'lente' && a.fala !== undefined && emPortugues) p.push(T.montar.validar.lenteComFala(nome));
    if (Array.isArray(d.ferramentas) && !modelosOk(a.modelos, d.ferramentas)) p.push(T.montar.validar.modelos(nome, d.ferramentas.join(', ')));
    if (texto(a.tipo) && !['produz', 'revisa', 'lente', 'aceite'].includes(a.tipo)) p.push(T.montar.validar.tipoInvalido(nome, a.tipo));
    if (!listaDeTextos(a.cuida) || !a.cuida.length) p.push(T.montar.validar.cuida(nome));
    if (!listaDeTextos(a.regras)) p.push(T.montar.validar.regras(nome));
    if (!Array.isArray(a.skills) || !a.skills.every((s) => texto(s?.nome) && (s.rede === undefined || texto(s.rede)))
      || new Set(a.skills.map((s) => s.nome)).size !== a.skills.length) {
      p.push(T.montar.validar.skills(nome));
    }
    if (a.tipo === 'lente') {
      if (Array.isArray(a.quando)) p.push(T.montar.validar.quandoLista(nome));
      else if (!texto(a.quando)) p.push(T.montar.validar.lenteSemQuando(nome));
      if (!listaDeTextos(a.checa) || !a.checa.length) p.push(T.montar.validar.lenteSemCheca(nome));
    }
    // o aceite diz como usa o app: ligar, onde, a conta de teste e desligar, em palavras
    if (a.tipo === 'aceite' && a.metodo !== undefined && !['comando', 'api', 'tela'].includes(a.metodo)) {
      p.push(T.montar.validar.aceiteMetodo(nome));
    }
    if (a.tipo === 'aceite' && (!listaDeTextos(a.como) || !a.como.length)) p.push(T.montar.validar.aceiteSemComo(nome));
  });
  // a ordem do team.md e o tipo que cada id tem
  const ids = d.agents.map((a) => a?.id);
  // o aceite é opcional, um só, e vem por último
  const esperado = (id, i) => (i < 3 ? id === ['spec-writer', 'revisor-codigo', 'revisor-testes'][i] : /^lente-./.test(id ?? '') || (id === 'aceite' && i === ids.length - 1));
  if (ids.length < 3 || !ids.every(esperado)) {
    p.push(T.montar.validar.ordem(ids.join(', ')));
  }
  const TIPO = { 'spec-writer': 'produz', 'revisor-codigo': 'revisa', 'revisor-testes': 'revisa', aceite: 'aceite' };
  for (const a of d.agents) {
    const t = TIPO[a?.id] ?? (/^lente-/.test(a?.id ?? '') ? 'lente' : null);
    if (t && texto(a.tipo) && a.tipo !== t) p.push(T.montar.validar.tipoErrado(a.id, t, a.tipo));
  }
  return p;
}

// ---------- modelo interno do visualizador ----------
const FERRAMENTA = { claude: 'Claude', codex: 'Codex' };
// o selo mostra o modelo da primeira ferramenta; o painel mostra todos
export const selo = (m, fs) => m[fs[0]];
export const todos = (m, fs) => fs.map((f) => `${FERRAMENTA[f]} ${m[f]}`).join(' · ');

// A página mostra o método previsto, nunca um resultado de execução. Nos times
// anteriores a "metodo", só reconhecemos indicações explícitas da linha Tela.
const computador = /^(?:Tela|Screen)\s*[:—–-]\s*(?:(?:Codex )?Computer Use|@Computer)\b/i;
const rotuloTela = linha => linha.trim().replace(/^[-*+]\s+/, '').replace(/\*\*/g, '').replace(/\s+/g,' ');
const prefixoTela = /^(?:Tela|Screen)\s*[:—–-]\s*/i;
const linhaTelaAceite = (como) => (Array.isArray(como) ? como : [])
  .filter(texto).map(rotuloTela).find(linha => prefixoTela.test(linha));
function confereTelaCodex(papel, agente) {
  const blocos = secoes(papel, 2).filter(s => normal(s.titulo) === 'como usar');
  const linhas = itens => itens.map(rotuloTela).filter(x => /^(?:Tela|Screen)\s*[:—–-]/i.test(x));
  const gravadas = linhas(blocos.flatMap(s => s.linhas)), exibidas = linhas(agente.como);
  if (![...gravadas,...exibidas].some(x => computador.test(x))) return true;
  return blocos.length === 1 && gravadas.length === 1 && exibidas.length === 1 && gravadas[0] === exibidas[0]
    && (agente.metodo === undefined || agente.metodo === 'tela');
}

export function metodoAceite(a) {
  let metodo = a.metodo;
  if (!metodo) {
    const tela = linhaTelaAceite(a.como);
    const valor = tela?.replace(prefixoTela, '') ?? '';
    if (/^(?:api|http)\b/i.test(valor)) {
      metodo = /\b(?:simulad[ao]|simulated|mock(?:ed)?|em memória|in[ -]memory)\b/i.test(valor) ? 'comando' : 'api';
    } else if (computador.test(tela) || /^(?:(?:navegador|browser|chrome-devtools)\b|mcp__chrome-devtools__)/i.test(valor)) metodo = 'tela';
    else if (/^(?:somente comando|por comando|não usa: confere por comando|command only|by command)\b/i.test(valor)) metodo = 'comando';
  }
  if (metodo === 'comando') return T.montar.modelo.aceite.comando;
  if (metodo === 'api') return T.montar.modelo.aceite.api;
  if (metodo === 'tela') return T.montar.modelo.aceite.tela;
  return null;
}

function simularAceite(aceite) {
  if (aceite.sub === T.montar.modelo.aceite.criterio) return T.montar.modelo.simulacao.aceitePorCriterio;
  if (aceite.sub === T.montar.modelo.aceite.tela) {
    // A linha Tela atribui a operação ao agente ou ao operador externo.
    const tela = linhaTelaAceite(aceite.como) ?? '';
    // Não transformar uma alternativa de contingência em atribuição principal.
    const direta = /\b(?:(?:pelo|por um) agente|by (?:the |an )?agent)\b/i;
    const principal = /\b(?:pela conversa principal|by the main conversation)\b/i;
    const externa = /\b(?:(?:por|pel[oa]|com) (?:uma? )?operador(?: externo|a externa)|(?:by|with) (?:the |an )?external operator)\b/i;
    if (direta.test(tela)) return T.montar.modelo.simulacao.aceite(aceite.sub);
    if (principal.test(tela)) return T.montar.modelo.simulacao.aceitePrincipal;
    if (externa.test(tela)) return T.montar.modelo.simulacao.aceiteAssistido;
    // Equipes antigas podem guardar apenas o método, sem dizer quem opera.
    return T.montar.modelo.simulacao.aceiteTela;
  }
  return T.montar.modelo.simulacao.aceite(aceite.sub);
}

export function montarModelo(d, gerado) {
  exigirSemSegredos(d);
  const b = d.builder, fs = d.ferramentas;
  const [spec, ...outros] = d.agents.map((a) => ({
    id: a.id, tipo: a.tipo, titulo: a.titulo,
    sub: a.tipo === 'aceite' ? metodoAceite(a) ?? T.montar.modelo.aceite.criterio : a.sub,
    modelo: selo(a.modelos, fs), modelos: todos(a.modelos, fs),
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
      id: 'voce', tipo: 'voce', titulo: T.montar.modelo.voce.titulo, sub: T.montar.modelo.voce.sub,
      papel: T.montar.modelo.voce.papel,
      cuida: [T.montar.modelo.voce.confere, T.montar.modelo.voce.validarUmaVez],
    },
    spec,
    {
      id: 'aprova', tipo: 'decide', titulo: T.montar.modelo.aprova.titulo, sub: T.montar.modelo.aprova.sub,
      papel: T.montar.modelo.aprova.papel,
      cuida: [T.montar.modelo.aprova.ajustePequeno, T.montar.modelo.aprova.mudancaDeEscopo, T.montar.modelo.aprova.conflito, T.montar.modelo.aprova.risco],
    },
    {
      id: 'builder', tipo: 'produz', titulo: T.montar.modelo.builder.titulo, sub: T.montar.modelo.builder.sub, modelo: selo(b.modelos, fs), modelos: todos(b.modelos, fs),
      papel: T.montar.modelo.builder.papel,
      fala: T.montar.modelo.builder.fala,
      cuida: [
        b.validar.length ? T.montar.modelo.builder.validarAntes(T.montar.modelo.lista(b.validar)) : T.montar.modelo.builder.semValidar,
        ...(vf.length ? [T.montar.modelo.builder.validarFinal(T.montar.modelo.lista(vf))] : []),
        T.montar.modelo.builder.semCommit,
      ],
      exigido: b.exigido, validar: b.validar, validar_final: vf, sempre_parar: b.sempre_parar, base: b.base,
      ...(fs.includes('claude') && { allowlist: b.allowlist }),
    },
    ...revisores,
    {
      id: 'pass', tipo: 'decide', titulo: T.montar.modelo.pass.titulo, sub: T.montar.modelo.pass.sub,
      papel: T.montar.modelo.pass.papel,
      cuida: [
        T.montar.modelo.pass.changes,
        T.montar.modelo.pass.contestacao,
        T.montar.modelo.pass.terceiraRodada,
      ],
    },
    ...(aceite ? [aceite] : []),
    {
      id: 'resumo', tipo: 'voce', titulo: T.montar.modelo.resumo.titulo, sub: T.montar.modelo.resumo.sub,
      papel: T.montar.modelo.resumo.papel,
      cuida: [T.montar.modelo.resumo.historico],
    },
  ];
  const doBuilder = revisores.map((r) => ['builder', r.id]);
  const aoPass = revisores.map((r) => [r.id, 'pass']);
  // na feature simulada, a mudança toca só a primeira lente; as outras dormem
  const [tocada, ...dormem] = lentes;
  const rodam = revisores.filter((r) => !dormem.includes(r));
  const arestas = [
    ['voce', spec.id], [spec.id, 'aprova'], ['aprova', 'builder'], ...doBuilder, ...aoPass,
    ...(aceite ? [['pass', 'aceite', T.montar.modelo.setas.sim], ['aceite', 'resumo', T.montar.modelo.setas.resultadoAceite]] : [['pass', 'resumo', T.montar.modelo.setas.sim]]),
    ['pass', 'builder', T.montar.modelo.setas.nao, 'loop'],
    ...(aceite ? [['aceite', 'builder', T.montar.modelo.setas.faltou, 'loop']] : []),
  ];
  const simulacao = [
    { nos: ['voce'], txt: T.montar.modelo.simulacao.pede },
    { nos: [spec.id], via: [['voce', spec.id]], txt: T.montar.modelo.simulacao.spec },
    { nos: ['aprova'], via: [[spec.id, 'aprova']], txt: T.montar.modelo.simulacao.aprova },
    {
      nos: ['builder'], via: [['aprova', 'builder']],
      txt: b.validar.length
        ? T.montar.modelo.simulacao.builderRoda(T.montar.modelo.lista(b.validar), b.validar.length)
        : T.montar.modelo.simulacao.builder,
    },
    {
      nos: rodam.map((r) => r.id), via: rodam.map((r) => ['builder', r.id]), dormem: dormem.map((r) => r.id),
      txt: dormem.length
        ? T.montar.modelo.simulacao.lenteTocada(tocada.titulo)
        : lentes.length
          ? T.montar.modelo.simulacao.lenteEntra
          : T.montar.modelo.simulacao.revisores,
    },
    { nos: ['pass'], via: rodam.map((r) => [r.id, 'pass']), txt: vf.length ? T.montar.modelo.simulacao.passComFinal(T.montar.modelo.lista(vf)) : T.montar.modelo.simulacao.pass },
    ...(aceite ? [{ nos: ['aceite'], via: [['pass', 'aceite']], txt: simularAceite(aceite) }] : []),
    { nos: ['resumo'], via: [[aceite ? 'aceite' : 'pass', 'resumo']], txt: aceite ? T.montar.modelo.simulacao.resumoComAceite : T.montar.modelo.simulacao.resumo },
  ];
  // o topo mostra cada fato numa etiqueta com ícone
  const fatos = { agents: d.agents.length, ferramentas: T.montar.modelo.lista(d.ferramentas.map((f) => FERRAMENTA[f])) };
  return { projeto: d.projeto, fatos, gerado, nos, arestas, simulacao };
}

// ---------- montagem ----------
const BIBLIOTECA = '<!-- @@BIBLIOTECA@@ -->';
const trocar = (html, marcador, valor) => {
  const partes = html.split(marcador);
  if (partes.length !== 2) throw new Error(T.montar.show.marcadorUmaVez(marcador, partes.length - 1));
  return partes.join(valor);
};

// as partes do team.html: o visualizador já com os dados (falta só a biblioteca no marcador), o estilo e os módulos.
// O passo.mjs do setup leva essas partes comprimidas na própria página e junta tudo no navegador.
export function partesDoShow(dados) {
  const hoje = new Date(), dois = (n) => String(n).padStart(2, '0');
  const modelo = montarModelo(dados, `${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}`);
  // "<" escapado: nenhum texto do time fecha o <script> dos dados; as frases do visual vão do mesmo jeito
  const json = JSON.stringify(modelo).replace(/</g, '\\u003c');
  const textos = JSON.stringify(T.visual).replace(/</g, '\\u003c');
  // a língua, o título e o aviso de carregando vão direto no HTML, escapados
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // os dados por último: um texto do time com cara de marcador não atrapalha a troca dos outros
  const viewer = [['@@LANG@@', esc(T.lang)], ['@@TITULO@@', esc(T.visual.pagina.titulo)], ['@@CARREGANDO@@', esc(T.visual.pagina.carregando)], ['@@TEXTOS@@', textos], ['@@DADOS@@', json]]
    .reduce((html, [marcador, valor]) => trocar(html, marcador, valor), readFileSync(join(REF, 'viewer.html'), 'utf8'));
  if (!viewer.includes(BIBLIOTECA)) throw new Error(T.montar.show.semMarcador(BIBLIOTECA));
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
// spec-writer, o bloco da spec; nos revisores, a frase "In `## Spec`, mark each…" e o formato VERDICT; numa lente, o
// formato VERDICT; no aceite, o Formato do aceite). No núcleo e no aceite, também cada item do Checa do molde.
// Tolera o que se adapta ao copiar: a maiúscula, o negrito, a quebra de linha, as aspas curvas, o travessão, a crase no
// lugar do apóstrofo, e a frase que abre a Responda ("In the VERDICT format…", "Exactly in this format:"). Não tolera a
// forma que o molde proíbe: o rótulo repetido no texto da seção, a frase do molde em minúscula e o formato de resposta
// com o título que tem no molde ("### Formato VERDICT", ou a seção "## Formato VERDICT…" logo depois da Responda; essa
// seção ainda conta como parte da Responda, para a recusa sair numa linha só, e não numa lista de faltas). Pega o corte de um gerador que procurou "**Responda:**", com dois-pontos, quando o molde traz "**Responda**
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
    // a Responda: no spec-writer, o bloco da spec com as regras dele, sem a frase que abre ("exactly in this format:");
    // nos revisores, a frase de depois de "in the VERDICT format." ("In `## Spec`, mark each…") e o formato VERDICT
    const frase = c.Responda.join(' ').replace(/^.*?in the VERDICT format\.?/i, '').trim();
    const responda = id === 'spec-writer' ? itens(c.Responda.slice(1))
      : id === 'aceite' ? itens(fAceite.linhas)
        : [...(id === 'lente' || !frase ? [] : [item(frase)]), ...itens(verdict.linhas)];
    base[id] = {
      abre: { Papel: c.Papel[0].trim(), Responda: c.Responda[0].trim() },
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
    if (t === null) problemas.push(T.montar.base.semSecao(id, nome));
    else for (const e of esperados) if (!t.includes(e.n)) problemas.push(T.montar.base.faltaNaSecao(id, nome, corte(e.o)));
  };
  confere('Lê', b.le);
  if (b.checa) confere('Checa', b.checa);
  confere('Limites', b.limites);
  confere('Responda', b.responda);
  // a forma: no arquivo, o rótulo do molde vira o título da seção e não se repete no texto, a frase que vem do molde
  // começa em maiúscula, e o formato de resposta fica na seção Responda, sem o título que tem no molde. Lê o texto cru
  // da seção, porque a comparação de cima ignora a caixa. Numa lente, a Checa é do projeto e fica de fora
  const cru = (nome) => S.find((x) => new RegExp(`^${nome}(\\s|$)`).test(x.titulo))?.linhas ?? [];
  const primeira = (nome) => (cru(nome).find((l) => l.trim()) ?? '').replace(/\*\*/g, '').trim();
  for (const nome of ['Papel', 'Lê', ...(b.checa ? ['Checa'] : []), 'Responda']) {
    const l = primeira(nome), abre = b.abre[nome];
    if (new RegExp(`^${nome}(:|\\s|$)`, 'i').test(l)) problemas.push(T.montar.base.rotuloRepetido(id, nome));
    else if (abre && l[0] !== l[0]?.toUpperCase() && normal(l).startsWith(normal(abre).slice(0, 12))) problemas.push(T.montar.base.comecaMinuscula(id, nome));
  }
  const iR = S.findIndex((x) => /^Responda(\s|$)/.test(x.titulo)), FORMATO = /^Formato (VERDICT|do aceite)(\s|$)/i;
  const titulo = iR < 0 ? null : FORMATO.test(S[iR + 1]?.titulo ?? '') ? S[iR + 1].titulo
    : secoes(S[iR].linhas.join('\n'), 6).find((x) => FORMATO.test(x.titulo))?.titulo;
  if (titulo) problemas.push(T.montar.base.formatoComTitulo(id, titulo));
  // sem a 1ª letra, a conta pega também o pedaço que começa no meio da palavra, como o "ransforma…"
  const p = b.papel.n.slice(1), conta = (nome) => (sec(nome) ?? '').split(p).length - 1, naPapel = conta('Papel');
  if (naPapel === 0) problemas.push(T.montar.base.faltaNoPapel(id, corte(b.papel.o)));
  if (naPapel > 1) problemas.push(T.montar.base.papelRepetido(id, naPapel));
  for (const outra of b.outras) if (conta(outra)) problemas.push(T.montar.base.papelEmOutra(id, outra));
  return problemas;
}

// O adaptador gerado por adaptadores.md é uma tabela plana com campos de texto.
// Só aceitamos esse formato. Uma linha desconhecida não pode esconder uma chave repetida
// e o conteúdo literal de developer_instructions nunca vira configuração.
function lerAdaptadorCodex(toml) {
  const campos = Object.create(null);
  if (/[\x00-\x08\x0b-\x1f\x7f]/.test(toml)) return null;
  const linhas = toml.split('\n');
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].replace(/^[ \t]+|[ \t]+$/g, '');
    if (!linha || linha.startsWith('#')) continue;
    const par = linha.match(/^([\w-]+)[ \t]*=[ \t]*(.*)$/);
    if (!par || Object.hasOwn(campos, par[1])) return null;
    const [, chave, valor] = par;
    if (chave === 'developer_instructions') {
      if (!valor.startsWith("'''")) return null;
      const partes = [];
      let trecho = valor.slice(3);
      while (!trecho.includes("'''")) {
        partes.push(trecho);
        if (++i === linhas.length) return null;
        trecho = linhas[i];
      }
      const fim = trecho.indexOf("'''");
      if (!/^[ \t]*(?:#.*)?$/.test(trecho.slice(fim + 3))) return null;
      partes.push(trecho.slice(0, fim));
      campos[chave] = partes.join('\n').trim();
    } else {
      const literal = valor.match(/^(?:"((?:[^"\\]|\\["\\btnfr]|\\u(?![dD][89a-fA-F])[\da-fA-F]{4})*)"|'([^']*)')[ \t]*(?:#.*)?$/);
      if (!literal) return null;
      try { campos[chave] = literal[2] ?? JSON.parse('"' + literal[1].replaceAll('\t', '\\t') + '"'); }
      catch { return null; }
    }
  }
  return campos;
}

// No cabeçalho do molde, os papéis usam uma linha com chaves e as lentes e o aceite
// usam blocos indentados. O nome da lente no cabeçalho não tem o prefixo "lente-".
function modelosCodex(cabecalho) {
  const mapa = new Map();
  let secao, id, recuo;
  for (const linha of cabecalho.split('\n')) {
    const m = linha.match(/^( *)([\w-]+):[ \t]*(.*)$/);
    if (!m) continue;
    const [, espacos, chave, valor] = m;
    if (!espacos) {
      secao = chave;
      id = secao === 'aceite' ? 'aceite' : null;
      recuo = null;
    } else if (secao === 'papeis' || secao === 'lentes') {
      recuo ??= espacos.length;
      if (espacos.length === recuo) id = (secao === 'lentes' ? 'lente-' : '') + chave;
    }
    if (!id) continue;
    const campo = chave === 'codex' ? valor : valor.split('#')[0].match(/(?:^|[,{])\s*codex:\s*([^,}]+)/)?.[1];
    if (campo !== undefined) mapa.set(id, campo.split('#')[0].trim().replace(/^(['"])(.*)\1$/, '$2'));
  }
  return mapa;
}

function conferirCodex(arquivo, fonte, id, papel, modelo, exibido) {
  const c = lerAdaptadorCodex(fonte);
  if (!c) return [T.montar.conferir.codexFormato(arquivo)];
  const erros = [];
  if (!c.developer_instructions) erros.push(T.montar.conferir.codexSemPrompt(arquivo));
  else if (c.developer_instructions !== papel) erros.push(T.montar.conferir.agentVelho(arquivo, id));
  if (exibido === undefined) return erros; // adaptador remanescente num time só Claude
  const nome = 'team_' + id.replaceAll('-', '_');
  const registro = (v) => v?.trim().match(/^(.+?)\s*[·/]\s*([\w-]+)$/);
  const esperado = registro(modelo ?? exibido);
  const diferente = (campo) => erros.push(T.montar.conferir.codexCampo(arquivo, campo));
  if (c.name !== nome) diferente('name');
  if (!texto(c.description)) diferente('description');
  if (!texto(c.model) || c.model !== esperado?.[1]) diferente('model');
  if (!['low', 'medium', 'high', 'xhigh', 'max', 'ultra'].includes(c.model_reasoning_effort)
      || c.model_reasoning_effort !== esperado?.[2]) diferente('model_reasoning_effort');
  const painel = registro(exibido);
  if (modelo !== undefined && (painel?.[1] !== esperado?.[1] || painel?.[2] !== esperado?.[2])) {
    erros.push(T.montar.conferir.codexPainel(id));
  }
  return erros;
}

// só monta quando é chamado direto; o passo.mjs do setup importa daqui a validação e as partes
function main() {
  const conferir = process.argv.includes('--conferir'), time = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!time) sair(T.montar.saida.uso);
  const entrada = resolve(time, 'team.json');
  let dados;
  try {
    dados = jsonSeguro(readFileSync(entrada, 'utf8'));
  } catch (e) {
    sair(T.montar.saida.naoLi(entrada, e.message));
  }
  usarIdioma(dados?.idioma);
  const problemas = validar(dados);
  if (problemas.length) {
    sair(T.montar.saida.comProblemas(entrada, problemas.length, problemas.map((p) => `- ${p}`).join('\n')));
  }
  // o team.json é uma cópia dos arquivos do time, escrita pelo modelo: tem de ter os mesmos agents que eles e ser
  // mais novo que todos. Sem team.md na pasta (um teste, só com o team.json), não há com o que comparar
  if (existsSync(resolve(time, 'team.md'))) {
    conferirAcesso(time);
    // só os arquivos com nome de papel (dados.md): uma nota solta na pasta não conta como agent
    const mds = readdirSync(time).filter((f) => f === 'team.md' || /^(spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)\.md$/.test(f));
    const ids = mds.filter((f) => f !== 'team.md').map((f) => f.slice(0, -3)), noJson = dados.agents.map((a) => a.id);
    const quando = statSync(entrada).mtimeMs;
    // num time versionado, a data de um arquivo igual ao do último commit não diz nada: um clone, um pull ou uma
    // troca de branch gravam os arquivos na ordem que o git quiser. Vale só a data de quem mudou desde o commit.
    // Fora de um repositório, sem commit ou sem o git, nenhum arquivo é igual ao do commit, e a data vale como antes
    const igualAoCommit = (f) => {
      try {
        execFileSync('git', ['-C', time, 'ls-files', '--error-unmatch', '--', f], { stdio: 'ignore' });
        execFileSync('git', ['-C', time, 'diff', '--quiet', '--no-ext-diff', 'HEAD', '--', f], { stdio: 'ignore' });
        return true;
      } catch { return false; }
    };
    let jsonIgual;
    const dataVale = (f) => !((jsonIgual ??= igualAoCommit('team.json')) && igualAoCommit(f));
    const fora = [
      ...ids.filter((x) => !noJson.includes(x)).map((x) => T.montar.conferir.mdForaDoJson(x)),
      ...noJson.filter((x) => !ids.includes(x)).map((x) => T.montar.conferir.semMd(x)),
      ...mds.filter((f) => statSync(join(time, f)).mtimeMs > quando && dataVale(f)).map((f) => T.montar.conferir.mudouDepois(f)),
    ];
    // o "idioma" do team.json é uma cópia da linha idioma do cabeçalho do team.md (com ou sem aspas, e o comentário no
    // fim não conta); ausente nos dois é igual. Compara sem diferenciar maiúsculas e sem os espaços em volta
    const cabecalho = readFileSync(resolve(time, 'team.md'), 'utf8').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(\n|$)/)?.[1] ?? '';
    const noMd = cabecalho.match(/^idioma:[ \t]*(.*)$/m)?.[1].replace(/(^|\s)#.*$/, '').trim().replace(/^(["'])(.*)\1$/, '$2').trim().toLowerCase() || undefined;
    const doJson = texto(dados.idioma) ? dados.idioma.trim().toLowerCase() : undefined;
    const qual = (v) => (v === undefined ? T.montar.conferir.semIdioma : `"${v}"`);
    if (noMd !== doJson) fora.push(T.montar.conferir.idiomaNaoBate(qual(doJson), qual(noMd)));
    // os agents do Claude e do Codex levam uma cópia do papel, que é o prompt deles: tem de ser o arquivo de hoje.
    // Ficam na raiz do projeto, dois níveis acima do TIME (.agents/team)
    const raiz = resolve(time, '..', '..');
    // compara sem depender do fim de linha (\r\n num checkout do Windows)
    const ler = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    const configurados = modelosCodex(cabecalho);
    const ferramentas = cabecalho.match(/^ferramentas:[ \t]*\[([^\]\n]*)\]/m)?.[1];
    const codexNoMd = ferramentas?.split(',').some((f) => f.trim().replace(/['"]/g, '') === 'codex');
    const codexNoJson = dados.ferramentas.includes('codex');
    if (codexNoMd !== undefined && codexNoMd !== codexNoJson) fora.push(T.montar.conferir.codexFerramentas);
    const comCodex = codexNoJson || codexNoMd;
    const porId = new Map(dados.agents.map((a) => [a.id, a]));
    for (const id of ids) {
      const papel = ler(join(time, `${id}.md`)).trim();
      if (comCodex && id === 'aceite' && porId.has(id) && !confereTelaCodex(papel, porId.get(id))) {
        fora.push(T.montar.conferir.codexTela);
      }
      const claude = `.claude/agents/team-${id}.md`, codex = `.codex/agents/team_${id.replace(/-/g, '_')}.toml`;
      if (existsSync(join(raiz, claude)) && ler(join(raiz, claude)).replace(/^---\n[\s\S]*?\n---(\n|$)/, '').trim() !== papel) fora.push(T.montar.conferir.agentVelho(claude, id));
      const arquivo = join(raiz, codex);
      if (!existsSync(arquivo)) {
        if (comCodex) fora.push(T.montar.conferir.codexAusente(codex));
        continue;
      }
      if (!lstatSync(arquivo).isFile()) {
        fora.push(T.montar.conferir.codexFormato(codex));
        continue;
      }
      const modelo = configurados.get(id);
      if (comCodex && !modelo) fora.push(T.montar.conferir.codexSemModelo(id));
      const exibido = porId.get(id)?.modelos.codex;
      fora.push(...conferirCodex(codex, ler(arquivo), id, papel, modelo, exibido));
    }
    const moldes = join(REF, 'papeis.md');
    const molde = existsSync(moldes) ? ler(moldes) : null, atual = Number(molde?.match(/Molde dos papéis \(v(\d+)\)/)?.[1]);
    // a versão vem do título do molde; sem ela (o título mudou e esta leitura não), a comparação com a versão de cada
    // papel não acusaria nada, e o --molde e a conferência da base passariam sem ter conferido
    if (molde && !Number.isInteger(atual) && (conferir || process.argv.includes('--molde'))) sair(T.montar.conferir.versaoDoMolde(moldes));
    const textos = Object.fromEntries(ids.map((id) => [id, ler(join(time, `${id}.md`))]));
    if (process.argv.includes('--molde') && molde) {
      for (const id of ids) {
        const v = versao(textos[id]);
        if (v === 0 && atual > 0) fora.push(T.montar.conferir.semMarcadorDoMolde(id, atual));
        else if (v < atual) fora.push(T.montar.conferir.moldeVelho(id, v, atual));
      }
    }
    // no --conferir, a base do molde inteira em cada papel no molde de hoje, na mesma lista do que não bate: um problema
    // não esconde o outro
    let cortes = [];
    if (conferir && !molde) console.error(T.montar.conferir.semMolde(moldes));
    if (conferir && molde) {
      const base = baseDoMolde(molde);
      if (!base) sair(T.montar.conferir.moldeSemSecoes(moldes));
      cortes = ids.flatMap((id) => (versao(textos[id]) === atual ? faltaNaBase(id, textos[id], base) : []));
    }
    if (fora.length || cortes.length) {
      const partes = [
        ...(fora.length ? [T.montar.conferir.naoBatem(conferir)] : []),
        ...(cortes.length ? [T.montar.conferir.baseIncompleta(atual)] : []),
      ];
      // a lista vai por último: quem só mostra o fim da saída (o contrato do piloto) mostra o papel e o que falta
      sair(T.montar.conferir.depoisRode(partes.join('\n'), [...fora, ...cortes].map((p) => `- ${p}`).join('\n')));
    }
  }
  if (conferir) {
    console.log(existsSync(resolve(time, 'team.md')) ? T.montar.saida.emDia(entrada) : T.montar.saida.soFormato(entrada));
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
  console.log(T.montar.saida.gravado(destino, dados.agents.length, modelo.nos.length, modelo.arestas.length, modelo.simulacao.length, kb));
  // o painel do Claude desktop não abre página muito maior que isso
  if (kb > 290) console.error(T.montar.saida.grande(kb));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { sair(e.message); }
}
