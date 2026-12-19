#!/usr/bin/env node
// Build team.html from team.json. See references/data.md and references/format.md. Requires Node 18+.
import { verifyFiles } from './team-files.mjs';
import { panelData, v2 } from './schema.mjs';
import { assertNoSecrets } from './secrets.mjs';
import { checkAccess, safeJson } from './check-access.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringsFor } from './locales/index.mjs';

// Default to Portuguese until the team language is known.
let T = stringsFor();
export const useLanguage = (language, modern = false) => (T = stringsFor(language, modern));

const REFERENCES = join(dirname(fileURLToPath(import.meta.url)), '..', 'references');
const MODULES = {
  react: 'react.mjs',
  'react/jsx-runtime': 'react-jsx-runtime.mjs',
  'react-dom': 'react-dom.mjs',
  'react-dom/client': 'react-dom-client.mjs',
  '@xyflow/react': 'xyflow-react.mjs',
  htm: 'htm.mjs',
};

function exitWith(msg) {
  console.error(msg);
  process.exit(1);
}

// Refuse symlinks when writing. A checkout may contain a link in place of the destination.
export function writeFile(outputPath, isText) {
  let link = false;
  try { link = lstatSync(outputPath).isSymbolicLink(); } catch {}
  if (link) throw new Error(T.montar.gravar.link(outputPath));
  const tmp = `${outputPath}.tmp`;
  rmSync(tmp, { force: true });
  try {
    writeFileSync(tmp, isText, { flag: 'wx' });
    renameSync(tmp, outputPath);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
}

// Validate the internal representation shared by both formats.
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const textList = (v) => Array.isArray(v) && v.every(isText);
export const validGuidance = (v) => v === undefined ||
  (textList(v) && v.length > 0 && v.every(s => !/[\r\n]/.test(s)) && new Set(v).size === v.length);

// Builder guidance must be the same one-line JSON list in the manifest and the visual.
function guidanceMatches(header, expectedValue) {
  const block = header.match(/^builder:[^\n]*((?:\n(?:[ \t#][^\n]*)?)*)/m)?.[1] || '';
  const lines = [...block.matchAll(/^ +orientacoes:[ \t]*(.*)$/gm)];
  if (!lines.length) return expectedValue === undefined;
  if (lines.length !== 1 || !expectedValue) return false;
  try {
    return JSON.stringify(JSON.parse(lines[0][1])) === JSON.stringify(expectedValue);
  } catch { return false; }
}
// Require a model selection for each configured client.
const validModels = (m, clients) => m && typeof m === 'object' && !Array.isArray(m)
  && clients.every((f) => isText(m[f])) && Object.keys(m).every((f) => clients.includes(f));

export function validate(d) {
  const roleName = id => !v2(d) || typeof id !== 'string' ? id :
    id.replace(/^revisor-codigo$/,'code-reviewer').replace(/^revisor-testes$/,'test-reviewer')
      .replace(/^lente-/,'lens-').replace(/^aceite$/,'acceptance');
  try { assertNoSecrets(d); } catch (e) { return [e.message]; }
  const p = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) return [T.montar.validar.naoEObjeto];
  if (!isText(d.projeto)) p.push(T.montar.validar.faltaProjeto);
  // An absent legacy language indicates a Brazilian Portuguese team.
  if (d.idioma !== undefined && !isText(d.idioma)) p.push(T.montar.validar.idiomaInvalido);
  const brazilianPortuguese = !isText(d.idioma) || ['pt-br', 'pt'].includes(d.idioma.trim().toLowerCase());
  if (!Array.isArray(d.ferramentas) || !d.ferramentas.length || !d.ferramentas.every((f) => f === 'claude' || f === 'codex') || new Set(d.ferramentas).size !== d.ferramentas.length) {
    p.push(T.montar.validar.ferramentas);
  }
  const b = d.builder;
  if (!b || typeof b !== 'object') p.push(T.montar.validar.faltaBuilder);
  else {
    if (Array.isArray(d.ferramentas) && !validModels(b.modelos, d.ferramentas)) p.push(T.montar.validar.builderModelos((d.ferramentas || []).join(', ')));
    if (typeof b.exigido !== 'boolean') p.push(T.montar.validar.builderExigido);
    if (!validGuidance(b.orientacoes)) p.push(T.montar.validar.orientacoes);
    if (!isText(b.base)) p.push(T.montar.validar.faltaBuilderBase);
    if (typeof b.allowlist !== 'boolean') p.push(T.montar.validar.builderAllowlist);
    if (!textList(b.validar)) p.push(T.montar.validar.builderValidar);
    if (b.validar_final !== undefined && !textList(b.validar_final)) p.push(T.montar.validar.builderValidarFinal);
    if ('validar-final' in b) p.push(T.montar.validar.builderValidarFinalHifen);
    if (!textList(b.sempre_parar)) p.push(T.montar.validar.builderSempreParar);
  }
  if (!Array.isArray(d.agents) || !d.agents.length) {
    p.push(T.montar.validar.faltaAgents);
    return p;
  }
  const seen = new Set();
  d.agents.forEach((a, i) => {
    const displayName = `agents[${i}]${isText(a?.id) ? ` (${roleName(a.id)})` : ''}`;
    if (!a || typeof a !== 'object') return p.push(T.montar.validar.agentNaoEObjeto(displayName));
    if (!isText(a.id)) p.push(T.montar.validar.faltaId(displayName));
    else if (seen.has(a.id)) p.push(T.montar.validar.idRepetido(displayName));
    else seen.add(a.id);
    for (const c of ['tipo', 'titulo', 'sub', 'faz', 'responde']) if (!isText(a[c])) p.push(T.montar.validar.faltaCampo(displayName, c));
    if (a.fala !== undefined && !isText(a.fala)) p.push(T.montar.validar.falaInvalida(displayName));
    // The Portuguese UI can supply the standard card introductions without a custom voice.
    if (a.fala === undefined && !brazilianPortuguese) p.push(T.montar.validar.faltaFala(displayName, d.idioma.trim()));
    // For other languages each lens supplies its own first-person introduction.
    if (a.tipo === 'lente' && a.fala !== undefined && brazilianPortuguese) p.push(T.montar.validar.lenteComFala(displayName));
    if (Array.isArray(d.ferramentas) && !validModels(a.modelos, d.ferramentas)) p.push(T.montar.validar.modelos(displayName, d.ferramentas.join(', ')));
    if (isText(a.tipo) && !['produz', 'revisa', 'lente', 'aceite'].includes(a.tipo)) p.push(T.montar.validar.tipoInvalido(displayName, a.tipo));
    if (!textList(a.cuida) || !a.cuida.length) p.push(T.montar.validar.cuida(displayName));
    if (!textList(a.regras)) p.push(T.montar.validar.regras(displayName));
    if (!Array.isArray(a.skills) || !a.skills.every((s) => isText(s?.nome) && (s.rede === undefined || isText(s.rede)))
      || new Set(a.skills.map((s) => s.nome)).size !== a.skills.length) {
      p.push(T.montar.validar.skills(displayName));
    }
    if (a.tipo === 'lente') {
      if (Array.isArray(a.quando)) p.push(T.montar.validar.quandoLista(displayName));
      else if (!isText(a.quando)) p.push(T.montar.validar.lenteSemQuando(displayName));
      if (!textList(a.checa) || !a.checa.length) p.push(T.montar.validar.lenteSemCheca(displayName));
    }
    // Acceptance describes startup, access, an isolated test account and shutdown in plain language.
    if (a.tipo === 'aceite' && a.metodo !== undefined && !['comando', 'api', 'tela'].includes(a.metodo)) {
      p.push(T.montar.validar.aceiteMetodo(displayName));
    }
    if (a.tipo === 'aceite' && (!textList(a.como) || !a.como.length)) p.push(T.montar.validar.aceiteSemComo(displayName));
  });
  // Validate role types and order against the manifest.
  const ids = d.agents.map((a) => a?.id);
  // Allow at most one acceptance role at the end.
  const expectedValue = (id, i) => (i < 3 ? id === ['spec-writer', 'revisor-codigo', 'revisor-testes'][i] : /^lente-./.test(id ?? '') || (id === 'aceite' && i === ids.length - 1));
  if (ids.length < 3 || !ids.every(expectedValue)) {
    p.push(T.montar.validar.ordem(ids.map(roleName).join(', ')));
  }
  const TYPE = { 'spec-writer': 'produz', 'revisor-codigo': 'revisa', 'revisor-testes': 'revisa', aceite: 'aceite' };
  for (const a of d.agents) {
    const t = TYPE[a?.id] ?? (/^lente-/.test(a?.id ?? '') ? 'lente' : null);
    if (t && isText(a.tipo) && a.tipo !== t) p.push(T.montar.validar.tipoErrado(roleName(a.id), t, a.tipo));
  }
  return p;
}

// Build the viewer model.
const CLIENT = { claude: 'Claude', codex: 'Codex' };
// The badge uses the first client's model. The panel shows all clients.
export const badge = (m, fs) => m[fs[0]];
export const allItems = (m, fs) => fs.map((f) => `${CLIENT[f]} ${m[f]}`).join(' · ');

// Describe the planned method without implying it was executed. Older teams may omit the operator.
const computer = /^(?:Tela|Screen)\s*[:—–-]\s*(?:(?:Codex )?Computer Use|@Computer)\b/i;
const screenLabel = line => line.trim().replace(/^[-*+]\s+/, '').replace(/\*\*/g, '').replace(/\s+/g,' ');
const screenPrefix = /^(?:Tela|Screen)\s*[:—–-]\s*/i;
const screenUsage = (usage) => (Array.isArray(usage) ? usage : [])
  .filter(isText).map(screenLabel).find(line => screenPrefix.test(line));
function matchesCodexScreen(rolePrompt, roleData) {
  const blocks = sections(rolePrompt, 2).filter(s => ['como usar','how to use'].includes(normal(s.titulo)));
  const lines = items => items.map(screenLabel).filter(x => /^(?:Tela|Screen)\s*[:—–-]/i.test(x));
  const savedItems = lines(blocks.flatMap(s => s.linhas)), displayedItems = lines(roleData.como);
  if (![...savedItems,...displayedItems].some(x => computer.test(x))) return true;
  return blocks.length === 1 && savedItems.length === 1 && displayedItems.length === 1 && savedItems[0] === displayedItems[0]
    && (roleData.metodo === undefined || roleData.metodo === 'tela');
}

export function acceptanceMethod(a) {
  let method = a.metodo;
  if (!method) {
    const screen = screenUsage(a.como);
    const fieldValue = screen?.replace(screenPrefix, '') ?? '';
    if (/^(?:api|http)\b/i.test(fieldValue)) {
      method = /\b(?:simulad[ao]|simulated|mock(?:ed)?|em memória|in[ -]memory)\b/i.test(fieldValue) ? 'comando' : 'api';
    } else if (computer.test(screen) || /^(?:(?:navegador|browser|chrome-devtools)\b|mcp__chrome-devtools__)/i.test(fieldValue)) method = 'tela';
    else if (/^(?:somente comando|por comando|não usa: confere por comando|command only|by command)\b/i.test(fieldValue)) method = 'comando';
  }
  if (method === 'comando') return T.montar.modelo.aceite.comando;
  if (method === 'api') return T.montar.modelo.aceite.api;
  if (method === 'tela') return T.montar.modelo.aceite.tela;
  return null;
}

function simulateAcceptance(acceptanceReview) {
  if (acceptanceReview.sub === T.montar.modelo.aceite.criterio) return T.montar.modelo.simulacao.aceitePorCriterio;
  if (acceptanceReview.sub === T.montar.modelo.aceite.tela) {
    // The screen line identifies the agent or external operator.
    const screen = screenUsage(acceptanceReview.como) ?? '';
    // Do not infer a primary operator from fallback instructions.
    const direct = /\b(?:(?:pelo|por um) agente|by (?:the |an )?agent)\b/i;
    const primaryText = /\b(?:pela conversa principal|by the main conversation)\b/i;
    const external = /\b(?:(?:por|pel[oa]|com) (?:uma? )?operador(?: externo|a externa)|(?:by|with) (?:the |an )?external operator)\b/i;
    if (direct.test(screen)) return T.montar.modelo.simulacao.aceite(acceptanceReview.sub);
    if (primaryText.test(screen)) return T.montar.modelo.simulacao.aceitePrincipal;
    if (external.test(screen)) return T.montar.modelo.simulacao.aceiteAssistido;
    // Legacy records can specify a method without an operator.
    return T.montar.modelo.simulacao.aceiteTela;
  }
  return T.montar.modelo.simulacao.aceite(acceptanceReview.sub);
}

export function buildModel(d, generatedAt) {
  assertNoSecrets(d);
  const b = d.builder, fs = d.ferramentas;
  const [spec, ...otherRoles] = d.agents.map((a) => ({
    id: a.id, tipo: a.tipo, titulo: a.titulo,
    sub: a.tipo === 'aceite' ? acceptanceMethod(a) ?? T.montar.modelo.aceite.criterio : a.sub,
    modelo: badge(a.modelos, fs), modelos: allItems(a.modelos, fs),
    papel: a.faz, ...(a.fala && { fala: a.fala }), cuida: a.cuida,
    ...(a.tipo === 'lente' && { quando: a.quando, checa: a.checa }),
    ...(a.tipo === 'aceite' && { como: a.como }),
    skills: a.skills.map((s) => ({ n: s.nome, ...(s.rede && { rede: s.rede }) })),
    regras: a.regras, responde: a.responde,
  }));
  // Acceptance runs separately after all review verdicts pass.
  const reviewers = otherRoles.filter((a) => a.tipo !== 'aceite'), acceptanceReview = otherRoles.find((a) => a.tipo === 'aceite');
  const lensRoles = reviewers.filter((a) => a.tipo === 'lente');
  const vf = Array.isArray(b.validar_final) ? b.validar_final : [];
  const nodes = [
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
      id: 'builder', tipo: 'produz', titulo: T.montar.modelo.builder.titulo, sub: T.montar.modelo.builder.sub, modelo: badge(b.modelos, fs), modelos: allItems(b.modelos, fs),
      papel: T.montar.modelo.builder.papel,
      fala: T.montar.modelo.builder.fala,
      cuida: [
        ...(b.orientacoes || []),
        b.validar.length ? T.montar.modelo.builder.validarAntes(T.montar.modelo.lista(b.validar)) : T.montar.modelo.builder.semValidar,
        ...(vf.length ? [T.montar.modelo.builder.validarFinal(T.montar.modelo.lista(vf))] : []),
        T.montar.modelo.builder.semCommit,
      ],
      exigido: b.exigido, validar: b.validar, validar_final: vf, sempre_parar: b.sempre_parar, base: b.base,
      ...(fs.includes('claude') && { allowlist: b.allowlist }),
    },
    ...reviewers,
    {
      id: 'pass', tipo: 'decide', titulo: T.montar.modelo.pass.titulo, sub: T.montar.modelo.pass.sub,
      papel: T.montar.modelo.pass.papel,
      cuida: [
        T.montar.modelo.pass.changes,
        T.montar.modelo.pass.contestacao,
        T.montar.modelo.pass.terceiraRodada,
      ],
    },
    ...(acceptanceReview ? [acceptanceReview] : []),
    {
      id: 'resumo', tipo: 'voce', titulo: T.montar.modelo.resumo.titulo, sub: T.montar.modelo.resumo.sub,
      papel: T.montar.modelo.resumo.papel,
      cuida: [T.montar.modelo.resumo.historico],
    },
  ];
  const fromBuilder = reviewers.map((r) => ['builder', r.id]);
  const onPass = reviewers.map((r) => [r.id, 'pass']);
  // The simulated feature triggers the first lens only.
  const [touched, ...inactive] = lensRoles;
  const runList = reviewers.filter((r) => !inactive.includes(r));
  const edges = [
    ['voce', spec.id], [spec.id, 'aprova'], ['aprova', 'builder'], ...fromBuilder, ...onPass,
    ...(acceptanceReview ? [['pass', 'aceite', T.montar.modelo.setas.sim], ['aceite', 'resumo', T.montar.modelo.setas.resultadoAceite]] : [['pass', 'resumo', T.montar.modelo.setas.sim]]),
    ['pass', 'builder', T.montar.modelo.setas.nao, 'loop'],
    ...(acceptanceReview ? [['aceite', 'builder', T.montar.modelo.setas.faltou, 'loop']] : []),
  ];
  const simulation = [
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
      nos: runList.map((r) => r.id), via: runList.map((r) => ['builder', r.id]), dormem: inactive.map((r) => r.id),
      txt: inactive.length
        ? T.montar.modelo.simulacao.lenteTocada(touched.titulo)
        : lensRoles.length
          ? T.montar.modelo.simulacao.lenteEntra
          : T.montar.modelo.simulacao.revisores,
    },
    { nos: ['pass'], via: runList.map((r) => [r.id, 'pass']), txt: vf.length ? T.montar.modelo.simulacao.passComFinal(T.montar.modelo.lista(vf)) : T.montar.modelo.simulacao.pass },
    ...(acceptanceReview ? [{ nos: ['aceite'], via: [['pass', 'aceite']], txt: simulateAcceptance(acceptanceReview) }] : []),
    { nos: ['resumo'], via: [[acceptanceReview ? 'aceite' : 'pass', 'resumo']], txt: acceptanceReview ? T.montar.modelo.simulacao.resumoComAceite : T.montar.modelo.simulacao.resumo },
  ];
  // Use a labeled icon for each overview fact.
  const facts = { agents: d.agents.length, ferramentas: T.montar.modelo.lista(d.ferramentas.map((f) => CLIENT[f])) };
  return { projeto: d.projeto, fatos: facts, gerado: generatedAt, nos: nodes, arestas: edges, simulacao: simulation };
}

// Assemble the standalone page.
const LIBRARY = '<!-- @@BIBLIOTECA@@ -->';
const swap = (html, markerText, fieldValue) => {
  const parts = html.split(markerText);
  if (parts.length !== 2) throw new Error(T.montar.show.marcadorUmaVez(markerText, parts.length - 1));
  return parts.join(fieldValue);
};

// Prepare the viewer with its data before inserting the compressed library.
export function showParts(dataObject) {
  const today = new Date(), twoDigits = (n) => String(n).padStart(2, '0');
  const modelSpec = buildModel(dataObject, `${today.getFullYear()}-${twoDigits(today.getMonth() + 1)}-${twoDigits(today.getDate())}`);
  // Escape opening angle brackets so team text cannot close the script element.
  const json = JSON.stringify(modelSpec).replace(/</g, '\\u003c');
  const texts = JSON.stringify(T.visual).replace(/</g, '\\u003c');
  // Escape the language, title and loading message directly in HTML.
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Insert data last so marker-like text cannot trigger another substitution.
  const viewer = [['@@LANG@@', esc(T.lang)], ['@@TITULO@@', esc(T.visual.pagina.titulo)], ['@@CARREGANDO@@', esc(T.visual.pagina.carregando)], ['@@TEXTOS@@', texts], ['@@DADOS@@', json]]
    .reduce((html, [markerText, fieldValue]) => swap(html, markerText, fieldValue), readFileSync(join(REFERENCES, 'viewer.html'), 'utf8'));
  if (!viewer.includes(LIBRARY)) throw new Error(T.montar.show.semMarcador(LIBRARY));
  return {
    viewer, marcador: LIBRARY, modelo: modelSpec,
    css: readFileSync(join(REFERENCES, 'vendor', 'xyflow-style.css'), 'utf8'),
    modulos: Object.fromEntries(Object.entries(MODULES).map(([displayName, filePath]) => [displayName, readFileSync(join(REFERENCES, 'vendor', filePath), 'utf8')])),
  };
}

// Verify the entire mandatory base of each legacy role, including limits and output requirements.
function sections(isText, level) {
  const re = new RegExp(`^#{2,${level}} `), output = [];
  let fence = false, cur = null;
  for (const l of isText.split('\n')) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (!fence && re.test(l)) { cur = { titulo: l.replace(/^#+\s+/, '').trim(), linhas: [] }; output.push(cur); continue; }
    cur?.linhas.push(l);
  }
  return output;
}
// Normalize emphasis, whitespace and case while checking the required text.
const normal = (s) => s.replace(/\*\*/g, '').replace(/[“”„]/g, '"').replace(/[‘’`]/g, "'").replace(/[—–]/g, '-')
  .replace(/\s+/g, ' ').trim().toLowerCase();
const item = (o) => ({ o, n: normal(o).replace(/[;.:,]+$/, '') });
const items = (lines) => lines.filter((l) => l.trim() && !/^\s*(```|~~~)/.test(l)).map((l) => {
  return item(l.replace(/^\s*(-|\d+\.)\s+/, '').replace(/\s+/g, ' ').trim());
}).filter((x) => x.n);
// Parse the marker on the first line. Unmarked legacy roles count as version zero.
export const templateVersion = (t) => Number(t.replace(/^\uFEFF/, '').split('\n', 1)[0].trim()
  .match(/^<!--\s*build-with-team\s*·\s*[\w-]+\s*·\s*molde v(\d+)\s*-->$/)?.[1] ?? 0);
// Extract each role base from the template. Return null for an unrecognized format.
function templateBase(templateText) {
  const M = sections(templateText, 3), findBlock = (re) => M.find((s) => re.test(s.titulo));
  // A field starts with a bold label and an optional colon.
  const fields = (sec) => {
    const out = {}; let currentValue = null;
    for (const l of sec?.linhas ?? []) {
      const m = l.match(/^\*\*([^*]+?):?\*\*:?\s*(.*)$/);
      if (m) { currentValue = m[1].trim(); out[currentValue] = [m[2]]; continue; }
      if (currentValue) out[currentValue].push(l);
    }
    return out;
  };
  const [lim, acceptanceLimits, verdict, acceptanceFormat] = [/^Limites comuns/, /^Limites do aceite/, /^Formato VERDICT/, /^Formato do aceite/].map(findBlock);
  if (!lim || !acceptanceLimits || !verdict || !acceptanceFormat) return null;
  const rolePrompt = (c) => item(c.Papel.join(' ').trim());
  // Check for misplaced responsibility text. The project owns the checklist for a lens.
  const CORE = ['Lê', 'Checa', 'Limites', 'Responda'], LENS = ['Lê', 'Limites', 'Responda'];
  const base = {};
  for (const id of ['spec-writer', 'revisor-codigo', 'revisor-testes', 'lente', 'aceite']) {
    const c = fields(findBlock(id === 'lente' ? /^lente-/ : new RegExp(`^${id}$`)));
    if (!c.Papel || !c['Lê'] || !c.Checa || !c.Responda) return null;
    // For the writer, include the actual spec requirements in the required response.
    const phrase = c.Responda.join(' ').replace(/^.*?in the VERDICT format\.?/i, '').trim();
    const respond = id === 'spec-writer' ? items(c.Responda.slice(1))
      : id === 'aceite' ? items(acceptanceFormat.linhas)
        : [...(id === 'lente' || !phrase ? [] : [item(phrase)]), ...items(verdict.linhas)];
    base[id] = {
      abre: { Papel: c.Papel[0].trim(), Responda: c.Responda[0].trim() },
      papel: rolePrompt(c), le: items(c['Lê']), limites: items((id === 'aceite' ? acceptanceLimits : lim).linhas), responda: respond,
      ...(id !== 'lente' && { checa: items(c.Checa) }), outras: id === 'lente' ? LENS : CORE,
    };
  }
  return base;
}
// Report each missing or extra base item separately.
function missingBase(id, isText, base) {
  const b = base[id] ?? (id.startsWith('lente-') ? base.lente : null);
  if (!b) return [];
  const S = sections(isText, 2), issues = [];
  // Include a following response format section when reading the role response.
  const sec = (displayName) => {
    const i = S.findIndex((x) => new RegExp(`^${displayName}(\\s|$)`).test(x.titulo));
    if (i < 0) return null;
    const combine = displayName === 'Responda' && /^Formato (VERDICT|do aceite)(\s|$)/i.test(S[i + 1]?.titulo ?? '');
    return normal([...S[i].linhas, ...(combine ? S[i + 1].linhas : [])].join('\n'));
  };
  const clip = (s) => (s.length > 90 ? `${s.slice(0, 90)}…` : s);
  const matches = (displayName, expectedItems) => {
    const t = sec(displayName);
    if (t === null) issues.push(T.montar.base.semSecao(id, displayName));
    else for (const e of expectedItems) if (!t.includes(e.n)) issues.push(T.montar.base.faltaNaSecao(id, displayName, clip(e.o)));
  };
  matches('Lê', b.le);
  if (b.checa) matches('Checa', b.checa);
  matches('Limites', b.limites);
  matches('Responda', b.responda);
  // Check raw headings, capitalization and repeated labels separately from normalized content.
  const rawText = (displayName) => S.find((x) => new RegExp(`^${displayName}(\\s|$)`).test(x.titulo))?.linhas ?? [];
  const first = (displayName) => (rawText(displayName).find((l) => l.trim()) ?? '').replace(/\*\*/g, '').trim();
  for (const displayName of ['Papel', 'Lê', ...(b.checa ? ['Checa'] : []), 'Responda']) {
    const l = first(displayName), opening = b.abre[displayName];
    if (new RegExp(`^${displayName}(:|\\s|$)`, 'i').test(l)) issues.push(T.montar.base.rotuloRepetido(id, displayName));
    else if (opening && l[0] !== l[0]?.toUpperCase() && normal(l).startsWith(normal(opening).slice(0, 12))) issues.push(T.montar.base.comecaMinuscula(id, displayName));
  }
  const iR = S.findIndex((x) => /^Responda(\s|$)/.test(x.titulo)), FORMAT = /^Formato (VERDICT|do aceite)(\s|$)/i;
  const title = iR < 0 ? null : FORMAT.test(S[iR + 1]?.titulo ?? '') ? S[iR + 1].titulo
    : sections(S[iR].linhas.join('\n'), 6).find((x) => FORMAT.test(x.titulo))?.titulo;
  if (title) issues.push(T.montar.base.formatoComTitulo(id, title));
  // Ignore the first character to detect repetitions starting mid-word.
  const p = b.papel.n.slice(1), count = (displayName) => (sec(displayName) ?? '').split(p).length - 1, inRole = count('Papel');
  if (inRole === 0) issues.push(T.montar.base.faltaNoPapel(id, clip(b.papel.o)));
  if (inRole > 1) issues.push(T.montar.base.papelRepetido(id, inRole));
  for (const otherValue of b.outras) if (count(otherValue)) issues.push(T.montar.base.papelEmOutra(id, otherValue));
  return issues;
}

// Only accept literal strings in the flat adapter table. Never evaluate expressions.
function readCodexAdapter(toml) {
  const fields = Object.create(null);
  if (/[\x00-\x08\x0b-\x1f\x7f]/.test(toml)) return null;
  const lines = toml.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/^[ \t]+|[ \t]+$/g, '');
    if (!line || line.startsWith('#')) continue;
    const pair = line.match(/^([\w-]+)[ \t]*=[ \t]*(.*)$/);
    if (!pair || Object.hasOwn(fields, pair[1])) return null;
    const [, key, fieldValue] = pair;
    if (key === 'developer_instructions') {
      if (!fieldValue.startsWith("'''")) return null;
      const parts = [];
      let excerpt = fieldValue.slice(3);
      while (!excerpt.includes("'''")) {
        parts.push(excerpt);
        if (++i === lines.length) return null;
        excerpt = lines[i];
      }
      const end = excerpt.indexOf("'''");
      if (!/^[ \t]*(?:#.*)?$/.test(excerpt.slice(end + 3))) return null;
      parts.push(excerpt.slice(0, end));
      fields[key] = parts.join('\n').trim();
    } else {
      const literal = fieldValue.match(/^(?:"((?:[^"\\]|\\["\\btnfr]|\\u(?![dD][89a-fA-F])[\da-fA-F]{4})*)"|'([^']*)')[ \t]*(?:#.*)?$/);
      if (!literal) return null;
      try { fields[key] = literal[2] ?? JSON.parse('"' + literal[1].replaceAll('\t', '\\t') + '"'); }
      catch { return null; }
    }
  }
  return fields;
}

// Legacy core role entries use inline mappings. Lens and acceptance entries use nested blocks.
function codexModels(header) {
  const mapView = new Map();
  let sectionName, id, indent;
  for (const line of header.split('\n')) {
    const m = line.match(/^( *)([\w-]+):[ \t]*(.*)$/);
    if (!m) continue;
    const [, spaces, key, fieldValue] = m;
    if (!spaces) {
      sectionName = key;
      id = sectionName === 'aceite' ? 'aceite' : null;
      indent = null;
    } else if (sectionName === 'papeis' || sectionName === 'lentes') {
      indent ??= spaces.length;
      if (spaces.length === indent) id = (sectionName === 'lentes' ? 'lente-' : '') + key;
    }
    if (!id) continue;
    const field = key === 'codex' ? fieldValue : fieldValue.split('#')[0].match(/(?:^|[,{])\s*codex:\s*([^,}]+)/)?.[1];
    if (field !== undefined) mapView.set(id, field.split('#')[0].trim().replace(/^(['"])(.*)\1$/, '$2'));
  }
  return mapView;
}

function checkCodex(fileName, sourceText, id, rolePrompt, modelSpec, displayed) {
  const c = readCodexAdapter(sourceText);
  if (!c) return [T.montar.conferir.codexFormato(fileName)];
  const errors = [];
  if (!c.developer_instructions) errors.push(T.montar.conferir.codexSemPrompt(fileName));
  else if (c.developer_instructions !== rolePrompt) errors.push(T.montar.conferir.agentVelho(fileName, id));
  if (displayed === undefined) return errors; // An old adapter can remain after switching to Claude only.
  const displayName = 'team_' + id.replaceAll('-', '_');
  const parseRecord = (v) => v?.trim().match(/^(.+?)\s*[·/]\s*([\w-]+)$/);
  const expectedValue = parseRecord(modelSpec ?? displayed);
  const mismatch = (field) => errors.push(T.montar.conferir.codexCampo(fileName, field));
  if (c.name !== displayName) mismatch('name');
  if (!isText(c.description)) mismatch('description');
  if (!isText(c.model) || c.model !== expectedValue?.[1]) mismatch('model');
  if (!['low', 'medium', 'high', 'xhigh', 'max', 'ultra'].includes(c.model_reasoning_effort)
      || c.model_reasoning_effort !== expectedValue?.[2]) mismatch('model_reasoning_effort');
  const panel = parseRecord(displayed);
  if (modelSpec !== undefined && (panel?.[1] !== expectedValue?.[1] || panel?.[2] !== expectedValue?.[2])) {
    errors.push(T.montar.conferir.codexPainel(id));
  }
  return errors;
}

// Only run the CLI on direct invocation. The panel imports the validator and rendering helpers.
function main() {
  const check = process.argv.includes('--conferir') || process.argv.includes('--check'), teamDir = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!teamDir) exitWith(T.montar.saida.uso);
  const inputFile = resolve(teamDir, 'team.json');
  let raw, dataObject;
  try {
    checkAccess(teamDir);
    raw = safeJson(readFileSync(inputFile, 'utf8'));
    dataObject = panelData(raw);
  } catch (e) {
    exitWith(T.montar.saida.naoLi(inputFile, e.message));
  }
  useLanguage(dataObject?.idioma, v2(raw));
  const issues = validate(dataObject);
  if (issues.length) {
    exitWith(T.montar.saida.comProblemas(inputFile, issues.length, issues.map((p) => `- ${p}`).join('\n')));
  }
  // Check agreement between the role files, team snapshot and manifest.
  if (v2(raw)) {
    verifyFiles(teamDir, raw);
    const acceptance = dataObject.agents.find(a => a.id === 'aceite');
    if (acceptance && dataObject.ferramentas.includes('codex') &&
        !matchesCodexScreen(readFileSync(join(teamDir, 'acceptance.md'),'utf8'), acceptance)) exitWith(T.montar.conferir.codexTela);
  } else if (existsSync(resolve(teamDir, 'team.md'))) {
    if (/^schema_version:/m.test(readFileSync(join(teamDir,'team.md'),'utf8')) ||
        readdirSync(teamDir).some(n => /^(?:code-reviewer|test-reviewer|lens-[\w-]+|acceptance|business|history)\.md$/.test(n)))
      exitWith('Mixed team formats.');
    // Only recognized role names count. Ignore unrelated notes.
    const mds = readdirSync(teamDir).filter((f) => f === 'team.md' || /^(spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)\.md$/.test(f));
    const ids = mds.filter((f) => f !== 'team.md').map((f) => f.slice(0, -3)), jsonIds = dataObject.agents.map((a) => a.id);
    const when = statSync(inputFile).mtimeMs;
    // For committed, unchanged files the checkout timestamps do not establish source order.
    const matchesCommit = (f) => {
      try {
        execFileSync('git', ['-C', teamDir, 'ls-files', '--error-unmatch', '--', f], { stdio: 'ignore' });
        execFileSync('git', ['-C', teamDir, 'diff', '--quiet', '--no-ext-diff', 'HEAD', '--', f], { stdio: 'ignore' });
        return true;
      } catch { return false; }
    };
    let jsonMatches;
    const checkTime = (f) => !((jsonMatches ??= matchesCommit('team.json')) && matchesCommit(f));
    const outside = [
      ...ids.filter((x) => !jsonIds.includes(x)).map((x) => T.montar.conferir.mdForaDoJson(x)),
      ...jsonIds.filter((x) => !ids.includes(x)).map((x) => T.montar.conferir.semMd(x)),
      ...mds.filter((f) => statSync(join(teamDir, f)).mtimeMs > when && checkTime(f)).map((f) => T.montar.conferir.mudouDepois(f)),
    ];
    // Compare the language of the legacy JSON with the manifest field.
    const header = readFileSync(resolve(teamDir, 'team.md'), 'utf8').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(\n|$)/)?.[1] ?? '';
    const manifestLanguage = header.match(/^idioma:[ \t]*(.*)$/m)?.[1].replace(/(^|\s)#.*$/, '').trim().replace(/^(["'])(.*)\1$/, '$2').trim().toLowerCase() || undefined;
    const jsonLanguage = isText(dataObject.idioma) ? dataObject.idioma.trim().toLowerCase() : undefined;
    const which = (v) => (v === undefined ? T.montar.conferir.semIdioma : `"${v}"`);
    if (manifestLanguage !== jsonLanguage) outside.push(T.montar.conferir.idiomaNaoBate(which(jsonLanguage), which(manifestLanguage)));
    if (!guidanceMatches(header, dataObject.builder.orientacoes)) outside.push(T.montar.conferir.orientacoes);
    // Both clients must receive the current complete role in the adapter.
    const projectRoot = resolve(teamDir, '..', '..');
    // Normalize Windows line endings.
    const readText = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    const configured = codexModels(header);
    const clients = header.match(/^ferramentas:[ \t]*\[([^\]\n]*)\]/m)?.[1];
    const codexInManifest = clients?.split(',').some((f) => f.trim().replace(/['"]/g, '') === 'codex');
    const codexInJson = dataObject.ferramentas.includes('codex');
    if (codexInManifest !== undefined && codexInManifest !== codexInJson) outside.push(T.montar.conferir.codexFerramentas);
    const withCodex = codexInJson || codexInManifest;
    const byId = new Map(dataObject.agents.map((a) => [a.id, a]));
    for (const id of ids) {
      const rolePrompt = readText(join(teamDir, `${id}.md`)).trim();
      if (withCodex && id === 'aceite' && byId.has(id) && !matchesCodexScreen(rolePrompt, byId.get(id))) {
        outside.push(T.montar.conferir.codexTela);
      }
      const claude = `.claude/agents/team-${id}.md`, codex = `.codex/agents/team_${id.replace(/-/g, '_')}.toml`;
      if (existsSync(join(projectRoot, claude)) && readText(join(projectRoot, claude)).replace(/^---\n[\s\S]*?\n---(\n|$)/, '').trim() !== rolePrompt) outside.push(T.montar.conferir.agentVelho(claude, id));
      const fileName = join(projectRoot, codex);
      if (!existsSync(fileName)) {
        if (withCodex) outside.push(T.montar.conferir.codexAusente(codex));
        continue;
      }
      if (!lstatSync(fileName).isFile()) {
        outside.push(T.montar.conferir.codexFormato(codex));
        continue;
      }
      const modelSpec = configured.get(id);
      if (withCodex && !modelSpec) outside.push(T.montar.conferir.codexSemModelo(id));
      const displayed = byId.get(id)?.modelos.codex;
      outside.push(...checkCodex(codex, readText(fileName), id, rolePrompt, modelSpec, displayed));
    }
    const templates = join(REFERENCES, 'roles.md');
    const templateText = existsSync(templates) ? readText(templates) : null, currentValue = Number(templateText?.match(/Molde dos papéis \(v(\d+)\)/)?.[1]);
    // Check the template heading before interpreting its version.
    if (templateText && !Number.isInteger(currentValue) && (check || (process.argv.includes('--molde') || process.argv.includes('--template')))) exitWith(T.montar.conferir.versaoDoMolde(templates));
    const texts = Object.fromEntries(ids.map((id) => [id, readText(join(teamDir, `${id}.md`))]));
    if ((process.argv.includes('--molde') || process.argv.includes('--template')) && templateText) {
      for (const id of ids) {
        const v = templateVersion(texts[id]);
        if (v === 0 && currentValue > 0) outside.push(T.montar.conferir.semMarcadorDoMolde(id, currentValue));
        else if (v < currentValue) outside.push(T.montar.conferir.moldeVelho(id, v, currentValue));
      }
    }
    // When checking a current template, verify all mandatory role sections.
    let missingLines = [];
    if (check && !templateText) console.error(T.montar.conferir.semMolde(templates));
    if (check && templateText) {
      const base = templateBase(templateText);
      if (!base) exitWith(T.montar.conferir.moldeSemSecoes(templates));
      missingLines = ids.flatMap((id) => (templateVersion(texts[id]) === currentValue ? missingBase(id, texts[id], base) : []));
    }
    if (outside.length || missingLines.length) {
      const parts = [
        ...(outside.length ? [T.montar.conferir.naoBatem(check)] : []),
        ...(missingLines.length ? [T.montar.conferir.baseIncompleta(currentValue)] : []),
      ];
      // Print the list last for callers that retain only the tail of the output.
      exitWith(T.montar.conferir.depoisRode(parts.join('\n'), [...outside, ...missingLines].map((p) => `- ${p}`).join('\n')));
    }
  }
  if (check) {
    console.log(existsSync(resolve(teamDir, 'team.md')) ? T.montar.saida.emDia(inputFile) : T.montar.saida.soFormato(inputFile));
    return;
  }

  const { viewer, css, modulos: modules, modelo: modelSpec } = showParts(dataObject);
  // Compress the embedded library to stay within panel size limits.
  const gz = gzipSync(JSON.stringify({ css, modulos: modules }), { level: 9 }).toString('base64');
  const library = `<script type="text/plain" id="biblioteca" data-forma="gz">${gz}</script>`;
  const output = swap(viewer, LIBRARY, library);
  const outputPath = resolve(teamDir, 'team.html'), kb = Math.round(Buffer.byteLength(output) / 1024);
  writeFile(outputPath, output);
  console.log(T.montar.saida.gravado(outputPath, dataObject.agents.length, modelSpec.nos.length, modelSpec.arestas.length, modelSpec.simulacao.length, kb));
  // Warn when the standalone page may exceed the Claude desktop panel limit.
  if (kb > 290) console.error(T.montar.saida.grande(kb));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { exitWith(e.message); }
}

// Keep existing imports working for callers of the original API.
export { useLanguage as usarIdioma, writeFile as gravar, validGuidance as orientacoesValidas, validate as validar, badge as selo, allItems as todos, acceptanceMethod as metodoAceite, buildModel as montarModelo, showParts as partesDoShow, templateVersion as versao };
