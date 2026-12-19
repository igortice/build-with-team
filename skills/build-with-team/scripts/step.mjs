#!/usr/bin/env node
// Incrementally render Setup, Update and Retro. Each step retains what the user saw at that time.
import { assertNoSecrets } from './secrets.mjs';
import { safeJson } from './check-access.mjs';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { steps, stepNames, panelData, v2, readPanelHistory, savePanelHistory } from './schema.mjs';
import { validate, validGuidance, badge, allItems, acceptanceMethod, showParts, writeFile, useLanguage } from './assemble.mjs';
import { stringsFor } from './locales/index.mjs';

// Switch the entire page to the team language as soon as the draft has been read.
let T = stringsFor();
const folder = dirname(fileURLToPath(import.meta.url));
const abortWithMessage = (m) => { console.error(m); process.exit(1); };
// Use an explicit output directory for a private Codex session or isolated tests.
let OUTPUT = process.env.BWT_OUTPUT || process.env.SAIDA;
if (!OUTPUT) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let gitDir, topFolder;
  try { gitDir = realpathSync(git('rev-parse', '--absolute-git-dir')); topFolder = realpathSync(git('rev-parse', '--show-toplevel')); }
  catch { abortWithMessage(T.passo.inicio.semGit); }
  if (gitDir.startsWith(topFolder + sep)) OUTPUT = join(gitDir, 'build-with-team');
  else {
    // In a linked checkout the Git metadata is elsewhere. Keep the private panel in the checkout and exclude it.
    OUTPUT = join(topFolder, '.build-with-team');
    // Reject tracked paths and links supplied by the repository before writing any panel data.
    if (git('-C', topFolder, 'ls-files', '--', '.build-with-team')) abortWithMessage(T.passo.inicio.versionada(OUTPUT));
    const exclude = git('rev-parse', '--path-format=absolute', '--git-path', 'info/exclude');
    const lines = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
    if (!lines.split('\n').includes('/.build-with-team/')) {
      mkdirSync(dirname(exclude), { recursive: true });
      appendFileSync(exclude, `${lines && !lines.endsWith('\n') ? '\n' : ''}/.build-with-team/\n`);
    }
  }
}
const format = process.env.BWT_FORMAT || (process.env.BWT_OUTPUT ? '2' : '');
if (format && !['1','2'].includes(format)) abortWithMessage('Unsupported BWT_FORMAT.');
const hasModernDraft = existsSync(join(OUTPUT, 'draft.json'));
if (!format && hasModernDraft && existsSync(join(OUTPUT, 'rascunho.json')))
  abortWithMessage('Both draft.json and rascunho.json exist. Set BWT_FORMAT to the approved team format.');
const modern = format ? format === '2' : hasModernDraft;
const DRAFT = join(OUTPUT, modern ? 'draft.json' : 'rascunho.json');
const HIST = join(OUTPUT, modern ? 'history.json' : 'historico.json');
const RESP = join(OUTPUT, modern ? 'answer.txt' : 'resposta.txt');
// Do not follow symlinks in the output directory or its managed files.
const link = (c) => { try { return lstatSync(c).isSymbolicLink(); } catch { return false; } };
const noLinks = (...cs) => { for (const c of cs) if (link(c)) abortWithMessage(T.passo.inicio.link(c)); };
noLinks(OUTPUT, DRAFT, HIST, RESP);
const CORE = ['spec-writer', 'revisor-codigo', 'revisor-testes'];
// Select the grammatical form of the mode name.
const DA = () => ({ setup: T.passo.da.setup, update: T.passo.da.update, retro: T.passo.da.retro });

// Parse step and mode arguments.
const args = process.argv.slice(2);
const id = Object.hasOwn(steps,args[0]) ? steps[args[0]] : args[0];
const allArgs = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1] ?? ''] : []));
if (!id || id.startsWith('--')) abortWithMessage(T.passo.inicio.uso);
if (args.includes('--resposta')) abortWithMessage(T.passo.inicio.respostaNaLinha(RESP));
// Treat an empty reply as absent.
const answer = existsSync(RESP) ? readFileSync(RESP, 'utf8').trim() || null : null;

// Opening and reset must also work after an interrupted write left unreadable history.
let h = { passos: [] };
if (id !== 'zerar') {
  try { assertNoSecrets(answer); } catch (e) { abortWithMessage(e.message); }
}
if (existsSync(HIST) && !['abertura', 'zerar'].includes(id)) {
  try { h = readPanelHistory(safeJson(readFileSync(HIST, 'utf8')), modern); } catch (e) { abortWithMessage(T.passo.inicio.historicoIlegivel(HIST, e.message)); }
  if (!Array.isArray(h?.passos)) abortWithMessage(T.passo.inicio.historicoSemPassos(HIST));
}
if (id === 'zerar') {
  try { mkdirSync(OUTPUT, { recursive: true }); writeFile(HIST, JSON.stringify(savePanelHistory({ passos: [] },modern))); } catch (e) { abortWithMessage(e.message); }
  rmSync(RESP, { force: true }); console.log(T.passo.saida.zerado); process.exit(0);
}
// Opening establishes the mode. Subsequent steps use the mode saved in history.
const requestedMode = allArgs('skill').at(-1);
if (id !== 'abertura' && !h.passos.length) abortWithMessage(T.passo.inicio.historicoVazio);
const SKILL = id === 'abertura' ? (requestedMode ?? 'setup') : (h.skill ?? 'setup');
if (id !== 'abertura' && requestedMode && requestedMode !== SKILL) abortWithMessage(T.passo.inicio.outraSkill(DA()[SKILL], DA()[requestedMode] ?? requestedMode, requestedMode));
if (!['setup', 'update', 'retro'].includes(SKILL)) abortWithMessage(T.passo.inicio.skillInvalida);
// Keep the previous mode's history when opening a different page.
let storeNew = null;
if (id === 'abertura' && existsSync(HIST)) {
  try {
    const txt = readFileSync(HIST, 'utf8'), j = readPanelHistory(safeJson(txt),modern), k = j?.skill ?? 'setup';
    // An empty reset must never replace a useful history backup.
    if (j?.passos?.length && k !== SKILL && Object.hasOwn(DA(), k)) storeNew = [join(OUTPUT, (modern ? 'history-' : 'historico-') + k + '.json'), txt];
  } catch {}
}
if (id === 'abertura') h = { skill: SKILL, passos: [] };
if (existsSync(join(OUTPUT, 'codex.json'))) h.codex = true;

let r, original;
try { original = safeJson(readFileSync(DRAFT, 'utf8')); r = panelData(original); } catch (e) { abortWithMessage(T.passo.inicio.rascunhoIlegivel(DRAFT, e.message)); }
if (!r || typeof r !== 'object' || Array.isArray(r)) abortWithMessage(T.passo.inicio.rascunhoNaoObjeto(DRAFT));
// Share the current draft language with the validator and embedded viewer.
T = useLanguage(r.idioma, v2(original));
if (modern !== v2(original)) abortWithMessage('Incompatible draft format.');
if (h.passos.length && v2(h.passos[0].r) !== v2(r)) abortWithMessage('Incompatible draft format.');

// Derive choices from this snapshot. Only ask applicable questions, including separate approvals on shortcuts.
const clientsFor = (s) => (Array.isArray(s.ferramentas) && s.ferramentas.length ? s.ferramentas : ['claude']);
const choicesFor = (s) => (s.atalho
  ? [...(s.atalho.lentes === true ? ['lentes'] : []), ...(s.perguntar_base === true ? ['base'] : []), ...(clientsFor(s).includes('claude') ? ['allowlist'] : [])]
  : ['ferramentas', 'lentes', 'modelos', 'builder', 'validar', 'parar',
    ...(s.perguntar_base === true ? ['base'] : []), ...(clientsFor(s).includes('claude') ? ['allowlist'] : [])]);
const NAME = () => ({ ferramentas: T.passo.escolha.ferramentas, lentes: T.passo.escolha.lentes, modelos: T.passo.escolha.modelos, builder: T.passo.escolha.builder, validar: T.passo.escolha.validar, parar: T.passo.escolha.parar, base: T.passo.escolha.base, allowlist: T.passo.escolha.allowlist });

// Each mode defines its own opening, step order and headings.
const FLOWS = {
  setup: {
    etapas: () => [[T.passo.roteiro.setup.etapas.ler.nome, T.passo.roteiro.setup.etapas.ler.faz, 'le'], [T.passo.roteiro.setup.etapas.propor.nome, T.passo.roteiro.setup.etapas.propor.faz, 'voce'], [T.passo.roteiro.setup.etapas.escolher.nome, T.passo.roteiro.setup.etapas.escolher.faz, 'voce'], [T.passo.roteiro.setup.etapas.rascunho.nome, T.passo.roteiro.setup.etapas.rascunho.faz, 'voce'], [T.passo.roteiro.setup.etapas.gravar.nome, T.passo.roteiro.setup.etapas.gravar.faz, 'grava']],
    ordem: (s) => ['abertura', 'ler', 'entendi', 'negocio', 'proposta', ...choicesFor(s), 'rascunho', 'gravado', 'ensaio'],
    cab: () => ({
      abertura: [T.passo.roteiro.setup.cab.abertura.etapa, T.passo.roteiro.setup.cab.abertura.titulo],
      ler: [T.passo.roteiro.setup.cab.ler.etapa, T.passo.roteiro.setup.cab.ler.titulo],
      entendi: [T.passo.roteiro.setup.cab.entendi.etapa, T.passo.roteiro.setup.cab.entendi.titulo],
      negocio: [T.passo.roteiro.setup.cab.negocio.etapa, T.passo.roteiro.setup.cab.negocio.titulo],
      proposta: [T.passo.roteiro.setup.cab.proposta.etapa, T.passo.roteiro.setup.cab.proposta.titulo],
      rascunho: [T.passo.roteiro.setup.cab.rascunho.etapa, T.passo.roteiro.setup.cab.rascunho.titulo],
      gravado: [T.passo.roteiro.setup.cab.gravado.etapa, T.passo.roteiro.setup.cab.gravado.titulo],
      ensaio: [T.passo.roteiro.setup.cab.ensaio.etapa, T.passo.roteiro.setup.cab.ensaio.titulo],
    }),
  },
  update: {
    etapas: () => [[T.passo.roteiro.update.etapas.conferir.nome, T.passo.roteiro.update.etapas.conferir.faz, 'le'], [T.passo.roteiro.update.etapas.pedido.nome, T.passo.roteiro.update.etapas.pedido.faz, 'voce'], [T.passo.roteiro.update.etapas.rascunho.nome, T.passo.roteiro.update.etapas.rascunho.faz, 'voce'], [T.passo.roteiro.update.etapas.gravar.nome, T.passo.roteiro.update.etapas.gravar.faz, 'grava']],
    ordem: () => ['abertura', 'conferir', 'fora', 'hoje', 'pedido', 'negocio', 'rascunho', 'gravado', 'ensaio'],
    cab: () => ({
      abertura: [T.passo.roteiro.update.cab.abertura.etapa, T.passo.roteiro.update.cab.abertura.titulo],
      conferir: [T.passo.roteiro.update.cab.conferir.etapa, T.passo.roteiro.update.cab.conferir.titulo],
      fora: [T.passo.roteiro.update.cab.fora.etapa, T.passo.roteiro.update.cab.fora.titulo],
      hoje: [T.passo.roteiro.update.cab.hoje.etapa, T.passo.roteiro.update.cab.hoje.titulo],
      pedido: [T.passo.roteiro.update.cab.pedido.etapa, T.passo.roteiro.update.cab.pedido.titulo],
      negocio: [T.passo.roteiro.update.cab.negocio.etapa, T.passo.roteiro.update.cab.negocio.titulo],
      rascunho: [T.passo.roteiro.update.cab.rascunho.etapa, T.passo.roteiro.update.cab.rascunho.titulo],
      gravado: [T.passo.roteiro.update.cab.gravado.etapa, T.passo.roteiro.update.cab.gravado.titulo],
      ensaio: [T.passo.roteiro.update.cab.ensaio.etapa, T.passo.roteiro.update.cab.ensaio.titulo],
    }),
  },
  retro: {
    etapas: () => [[T.passo.roteiro.retro.etapas.ler.nome, T.passo.roteiro.retro.etapas.ler.faz, 'le'], [T.passo.roteiro.retro.etapas.propor.nome, T.passo.roteiro.retro.etapas.propor.faz, 'voce'], [T.passo.roteiro.retro.etapas.escolher.nome, T.passo.roteiro.retro.etapas.escolher.faz, 'voce'], [T.passo.roteiro.retro.etapas.rascunho.nome, T.passo.roteiro.retro.etapas.rascunho.faz, 'voce'], [T.passo.roteiro.retro.etapas.gravar.nome, T.passo.roteiro.retro.etapas.gravar.faz, 'grava']],
    ordem: () => ['abertura', 'ler', 'aconteceu', 'propostas', 'escolher', 'negocio', 'rascunho', 'gravado'],
    cab: () => ({
      abertura: [T.passo.roteiro.retro.cab.abertura.etapa, T.passo.roteiro.retro.cab.abertura.titulo],
      ler: [T.passo.roteiro.retro.cab.ler.etapa, T.passo.roteiro.retro.cab.ler.titulo],
      aconteceu: [T.passo.roteiro.retro.cab.aconteceu.etapa, T.passo.roteiro.retro.cab.aconteceu.titulo],
      propostas: [T.passo.roteiro.retro.cab.propostas.etapa, T.passo.roteiro.retro.cab.propostas.titulo],
      escolher: [T.passo.roteiro.retro.cab.escolher.etapa, T.passo.roteiro.retro.cab.escolher.titulo],
      negocio: [T.passo.roteiro.retro.cab.negocio.etapa, T.passo.roteiro.retro.cab.negocio.titulo],
      rascunho: [T.passo.roteiro.retro.cab.rascunho.etapa, T.passo.roteiro.retro.cab.rascunho.titulo],
      gravado: [T.passo.roteiro.retro.cab.gravado.etapa, T.passo.roteiro.retro.cab.gravado.titulo],
    }),
  },
};
const FLOW = FLOWS[SKILL];

// Validate what the step will display before changing history.
const targetStep = id === 'refazer' ? h.passos.at(-1).id : id;
// Validate the shortcut before using it to select the flow.
if (r.atalho !== undefined && !(r.atalho && typeof r.atalho === 'object' && !Array.isArray(r.atalho) && typeof r.atalho.lentes === 'boolean')) abortWithMessage(T.passo.inicio.atalho);
const publicStep = value => modern && Object.hasOwn(stepNames, value) ? stepNames[value] : value;
if (!FLOW.ordem(r).includes(targetStep)) abortWithMessage(T.passo.inicio.passoInvalido(id === 'refazer', publicStep(targetStep), SKILL, publicStep(id), FLOW.ordem(r).map(publicStep).join(', ')));
{
  const p = [], txt = (v) => typeof v === 'string' && v.trim() !== '', fs = clientsFor(r), order = FLOW.ordem(r);
  // Update and Retro start from an existing team, including models and Builder settings.
  const reached = (k) => (SKILL !== 'setup' && ['proposta', 'lentes', 'modelos', 'builder', 'validar', 'parar'].includes(k)) || order.indexOf(targetStep) >= order.indexOf(k);
  if (!txt(r.projeto)) p.push(T.passo.rascunho.faltaProjeto);
  if (r.consulta !== undefined && (!txt(r.consulta?.resumo) ||
    !['consultando', 'concluida', 'parcial', 'indisponivel', 'dispensada'].includes(r.consulta?.estado))) {
    p.push(T.passo.consulta.invalida);
  }
  if (targetStep === 'entendi' && !['stack', 'valida', 'critico'].every((k) => txt(r.entendi?.[k]))) p.push(T.passo.rascunho.entendi);
  // Business data covers the product, audience, permanent rules and exclusions.
  const validBusiness = (n) => n && typeof n === 'object' && txt(n.produto) && [n.regras, n.fora_do_escopo].every((l) => Array.isArray(l) && l.every(txt));
  if ((targetStep === 'negocio' || (SKILL === 'setup' && reached('negocio'))) && !validBusiness(r.negocio)) p.push(T.passo.rascunho.negocio);
  // Require readable text for excluded lenses. Avoid rendering objects as strings.
  if (r.fora !== undefined && !(Array.isArray(r.fora) && r.fora.every(txt))) p.push(T.passo.rascunho.fora);
  if (targetStep === 'fora' && !(Array.isArray(r.conferir) && r.conferir.every((x) => txt(x?.titulo) && txt(x?.texto)))) p.push(T.passo.rascunho.conferir);
  if (SKILL === 'retro') {
    if (targetStep === 'ler' && !txt(r.periodo)) p.push(T.passo.rascunho.faltaPeriodo);
    if (targetStep === 'aconteceu' && !['laco', 'git', 'sessao'].every((k) => txt(r.aconteceu?.[k]))) p.push(T.passo.rascunho.aconteceu);
    if (reached('propostas')) {
      if (!Array.isArray(r.propostas)) p.push(T.passo.rascunho.faltaPropostas);
      else r.propostas.forEach((x, k) => {
        if ((x?.fora !== undefined && x.fora !== true) || (!x?.fora && !txt(x?.agent)) || !txt(x?.texto) || !txt(x?.evidencia)) p.push(T.passo.rascunho.proposta(k));
        // Proposals outside the team have no owner. Other proposals must identify an existing agent.
        else if (!x.fora && !['builder', 'negocio'].includes(x.agent) && !(r.agents || []).some((a) => a?.id === x.agent)) p.push(T.passo.rascunho.propostaAgent(k, x.agent));
        else if (!x.coberto) {
          // The decision card connects evidence, change, expected benefit and effect of acceptance.
          if (!(Array.isArray(x.historia) && x.historia.length && x.historia.every(txt))) p.push(T.passo.rascunho.propostaHistoria(k));
          if (!txt(x.muda?.entra) && !txt(x.muda?.sai)) p.push(T.passo.rascunho.propostaMuda(k));
          if (!txt(x.melhora)) p.push(T.passo.rascunho.propostaMelhora(k));
          if (!txt(x.aceitar)) p.push(T.passo.rascunho.propostaAceitar(k));
        }
      });
    }
    const n = Array.isArray(r.propostas) ? r.propostas.length : 0;
    if (reached('rascunho') && n && !(Array.isArray(r.escolhidas) && r.escolhidas.every((k) => Number.isInteger(k) && k >= 1 && k <= n) && new Set(r.escolhidas).size === r.escolhidas.length)) p.push(T.passo.rascunho.escolhidas(n));
  }
  // Validate rehearsal cases, expected verdicts and proposed rule adjustments.
  if (targetStep === 'ensaio') {
    // Setup can rehearse installed agents only. Update starts from an installed team.
    if (SKILL === 'setup' && !h.passos.some((x) => x.id === 'gravado')) p.push(T.passo.rascunho.ensaioAntes);
    // Acceptance uses the finished feature and does not participate in rehearsal.
    const e = r.ensaio, revs = new Set((r.agents || []).filter((a) => !['produz', 'aceite'].includes(a?.tipo)).map((a) => a?.id));
    const adjustments = Array.isArray(e?.ajustes) ? e.ajustes : [];
    if (!Array.isArray(e?.agents) || !e.agents.length) p.push(T.passo.rascunho.ensaioAgents);
    else if (new Set(e.agents.map((x) => x?.id)).size !== e.agents.length) p.push(T.passo.rascunho.ensaioRepete);
    else e.agents.forEach((x, k) => {
      const q = (modern ? "rehearsal" : "ensaio") + `.agents[${k}]`;
      if (!revs.has(x?.id)) p.push(T.passo.rascunho.ensaioNaoRevisor(q, x?.id));
      if (!(Array.isArray(x?.regras) && x.regras.length && x.regras.every((g) => txt(g?.texto) && txt(g?.plantado)))) p.push(T.passo.rascunho.ensaioRegras(q));
      else {
        // Score only the agent's actual rules. Accepted adjustments may already have replaced a rule.
        const accepted = adjustments.filter((a) => a?.agent === x.id && a.aceito === true);
        const currentRules = (r.agents || []).find((a) => a?.id === x.id)?.regras || [], rehearsedRules = x.regras.map((g) => g.texto);
        if (new Set(rehearsedRules).size !== rehearsedRules.length) p.push(T.passo.rascunho.ensaioRegraRepetida(q));
        const missing = currentRules.filter((t) => !rehearsedRules.includes(t) && !accepted.some((a) => a.depois === t));
        const excess = rehearsedRules.filter((t) => !currentRules.includes(t) && !accepted.some((a) => a.antes === t));
        if (missing.length) p.push(T.passo.rascunho.ensaioFaltam(q, missing.join(' | ')));
        if (excess.length) p.push(T.passo.rascunho.ensaioSobram(q, excess.join(' | ')));
        // An agent without a verdict has no detection or clean-case result.
        if (!txt(x.nao_rodou)) {
          if (!x.regras.every((g) => typeof g.pegou === 'boolean')) p.push(T.passo.rascunho.ensaioPegou(q));
          if (!['PASS', 'falso positivo', 'achado real', 'não rodou'].includes(x.limpa)) p.push(T.passo.rascunho.ensaioLimpa(q));
          const aj = adjustments.filter((a) => a?.agent === x.id), missed = x.regras.filter((g) => g.pegou === false);
          for (const g of missed) if (!aj.some((a) => a?.antes === g.texto)) p.push(T.passo.rascunho.ensaioNaoPega(q, g.texto));
          if (x.limpa === 'falso positivo' && !aj.some((a) => !missed.some((g) => g.texto === a?.antes))) p.push(T.passo.rascunho.ensaioFalsoPositivo(q));
        }
      }
    });
    if (e?.ajustes !== undefined && !Array.isArray(e.ajustes)) p.push(T.passo.rascunho.ajustesLista);
    else adjustments.forEach((a, k) => {
      if (!(Array.isArray(e.agents) && e.agents.some((x) => x?.id === a?.agent && !txt(x?.nao_rodou))) || !txt(a?.plantado) || !txt(a?.disse) || !txt(a?.depois) || (a.antes !== undefined && !txt(a.antes))) p.push(T.passo.rascunho.ajuste(k));
      // Match decisions by agent and seeded case.
      if (adjustments.findIndex((b) => b?.agent === a?.agent && b?.plantado === a?.plantado) !== k) p.push(T.passo.rascunho.ajusteRepete(k));
      if (a?.aceito !== undefined && typeof a.aceito !== 'boolean') p.push(T.passo.rascunho.ajusteAceito(k));
    });
  }
  // Require a client selection before inferring client-specific choices.
  if (reached('lentes') && !(Array.isArray(r.ferramentas) && r.ferramentas.length && r.ferramentas.every((f) => ['claude', 'codex'].includes(f)))) p.push(T.passo.rascunho.ferramentas);
  if (reached('rascunho')) p.push(...validate(r));
  else {
    if (reached('proposta')) {
      if (!Array.isArray(r.agents) || !r.agents.length) p.push(T.passo.rascunho.faltaAgents);
      else {
        r.agents.forEach((a, i) => { if (!txt(a?.id) || !txt(a?.titulo) || !['produz', 'revisa', 'lente', 'aceite'].includes(a?.tipo)) p.push(T.passo.rascunho.agent(i)); });
        if (targetStep === 'proposta') r.agents.forEach((a, i) => { if (!txt(a?.proposta)) p.push(T.passo.rascunho.agentProposta(i, txt(a?.id) ? a.id : '')); });
        for (const k of CORE) if (!r.agents.some((a) => a?.id === k)) p.push(T.passo.rascunho.nucleo(k));
      }
    }
    if (reached('modelos') && Array.isArray(r.agents)) r.agents.forEach((a, i) => { if (!fs.every((f) => txt(a?.modelos?.[f]))) p.push(T.passo.rascunho.modelos(i, fs.join(', '))); });
    const b = r.builder || {};
    if (!validGuidance(b.orientacoes)) p.push(T.montar.validar.orientacoes);
    if (reached('builder') && (!fs.every((f) => txt(b.modelos?.[f])) || typeof b.exigido !== 'boolean')) p.push(T.passo.rascunho.builder);
    if (reached('validar') && !Array.isArray(b.validar)) p.push(T.passo.rascunho.validar);
    if (reached('validar') && b.validar_final !== undefined && !Array.isArray(b.validar_final)) p.push(T.passo.rascunho.validarFinal);
    if (reached('validar') && 'validar-final' in b) p.push(T.passo.rascunho.validarFinalHifen);
    if (reached('parar') && !Array.isArray(b.sempre_parar)) p.push(T.passo.rascunho.parar);
    if (reached('builder') && !txt(b.base) && r.perguntar_base !== true) p.push(T.passo.rascunho.base);
    if (targetStep === 'base' && !txt(b.base)) p.push(T.passo.rascunho.baseSugerida);
  }
  if (p.length) abortWithMessage(T.passo.rascunho.naoServe(DRAFT, targetStep, p.map((x) => `- ${x}`).join('\n')));
}

// Preserve the project name discovered after the preliminary folder-based name.
const previousValue = h.passos.at(-1)?.r?.projeto;
// Editing an unrelated setting must leave the discovered name intact.
const requestText = answer?.toLowerCase() ?? '';
const currentName = r.projeto.toLowerCase();
const renamed = id === 'rascunho' && (requestText === currentName ||
  (/\b(?:nome|renomear|renomeie|name|rename)\b/.test(requestText) && requestText.includes(currentName)));
const restoreName = SKILL === 'setup' && !renamed && previousValue && previousValue !== r.projeto
  && r.projeto === h.passos[0]?.r?.projeto;
if (restoreName) r.projeto = previousValue;

// Claude stores the page and package separately. Standalone test output has no installation session.
if (targetStep === 'gravado' && (h.codex || !(process.env.SAIDA || process.env.BWT_OUTPUT) || (process.env.BWT_INSTALLATION || process.env.BWT_INSTALACAO))) {
  const dir = h.codex ? OUTPUT : (process.env.BWT_INSTALLATION || process.env.BWT_INSTALACAO);
  if (!dir) abortWithMessage('Expected BWT_INSTALACAO for the verified package.');
  try {
    execFileSync(process.execPath, [join(folder, 'codex.mjs'), 'verificar', dir], { encoding: 'utf8', stdio: 'pipe' });
    if (!h.codex && (safeJson(readFileSync(join(dir,'codex.json'),'utf8')).modo !== SKILL ||
        !isDeepStrictEqual(r, panelData(safeJson(readFileSync(join(dir,modern ? 'draft.json' : 'rascunho.json'),'utf8')))))) {
      abortWithMessage('The installed draft differs from the current page.');
    }
  } catch (e) { abortWithMessage(e.stderr?.trim() || e.message); }
}

if (id === 'refazer' && answer !== null) abortWithMessage(T.passo.inicio.refazerComResposta(RESP));
if (answer !== null && h.passos.length) h.passos.at(-1).resposta = answer;
// Repeating a step without an answer redraws it. A new reply records another version.
if (id !== 'refazer' && !(h.passos.at(-1)?.id === id && answer === null)) h.passos.push({ id });
// Freeze the draft shown at each step so later edits cannot rewrite earlier choices.
h.passos.at(-1).r = structuredClone(r);
if (modern) {
  const draft = restoreName ? {...original,project:r.projeto} : original;
  h.passos.at(-1).draft = draft;
  if (SKILL !== 'setup' && targetStep === 'abertura') h.originalBase = draft;
}
// Use the opening team as the baseline for Update and Retro.
if (SKILL !== 'setup' && targetStep === 'abertura') h.base = structuredClone(r);

// Select the team snapshot represented by each card.
let BY_ID, RAW, B, LENSES, ACCEPTANCE, FS;
const ms = (x) => (x && FS.every((f) => x[f]) ? x : null);
const processItem = (a) => ({
  ...a, papel: a.faz, modelo: ms(a.modelos) && badge(a.modelos, FS), modelos: ms(a.modelos) ? allItems(a.modelos, FS) : '',
  skills: (a.skills || []).map((k) => ({ n: k.nome, ...(k.rede && { rede: k.rede }) })),
});
function use(s) {
  FS = clientsFor(s);
  RAW = Object.fromEntries((s.agents || []).map((a) => [a.id, a]));
  BY_ID = Object.fromEntries((s.agents || []).map((a) => [a.id, processItem(a)]));
  const b = s.builder || {};
  B = { ...b, modelo: ms(b.modelos) ? badge(b.modelos, FS) : T.passo.fluxo.modeloAEscolher, validar: b.validar || [], validar_final: b.validar_final || [], sempre_parar: b.sempre_parar || [] };
  BY_ID.builder = { titulo: T.passo.fluxo.builder, tipo: 'produz' };
  LENSES = (s.agents || []).filter((a) => a.tipo === 'lente').map((a) => a.id);
  // Optional acceptance runs separately after the reviews pass.
  ACCEPTANCE = (s.agents || []).find((a) => a.tipo === 'aceite')?.id;
}
// Cards follow the manifest order, ending with acceptance when present.
const teamData = () => [...CORE, ...LENSES, ...(ACCEPTANCE ? [ACCEPTANCE] : [])];
// Mark optional roles as proposals until the user chooses.
let SHORTCUT = false;
const optional = (a) => (SHORTCUT ? ['aceite'] : ['lente', 'aceite']).includes(BY_ID[a]?.tipo);

// Compare each snapshot with its reference.
const FIELDS = () => [['modelos', T.passo.campo.modelos], ['skills', T.passo.campo.skills], ['regras', T.passo.campo.regras], ['cuida', T.passo.campo.cuida], ['faz', T.passo.campo.faz], ['quando', T.passo.campo.quando], ['checa', T.passo.campo.checa], ['como', T.passo.campo.como], ['metodo', T.passo.campo.metodo],
  ['titulo', T.passo.campo.titulo], ['sub', T.passo.campo.sub], ['fala', T.passo.campo.fala], ['responde', T.passo.campo.responde]];
// Object key order has no effect on client selection.
const sortItems = (v) => (Array.isArray(v) ? v.map(sortItems) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortItems(v[k])])) : v);
const equal = (x, y) => JSON.stringify(sortItems(x ?? null)) === JSON.stringify(sortItems(y ?? null));
function difference(ref) {
  const before = (a) => ref?.agents?.find((x) => x.id === a);
  const removedItems = (ref?.agents || []).filter((x) => !RAW[x.id]);
  for (const a of removedItems) BY_ID[a.id] = processItem(a); // Use the same card data for departing agents.
  // The Builder has its own settings outside the agent list.
  const words = (a) => {
    if (!ref) return [];
    if (a === 'builder') return [
      ...(!equal(B.modelos, ref.builder?.modelos) ? [T.passo.campo.modelos] : []),
      ...(!equal(B.orientacoes, ref.builder?.orientacoes) ? [T.passo.campo.orientacoes] : []),
    ];
    if (!before(a)) return [];
    return FIELDS().filter(([k]) => !equal(RAW[a]?.[k], before(a)[k])).map(([, w]) => w);
  };
  const newValue = (a) => !!ref && !before(a) && a !== 'builder';
  return {
    nova: newValue,
    palavras: words,
    antes: before,
    // Identify newly added skills for the badge.
    novas: (a) => (ref && before(a) ? BY_ID[a].skills.map((k) => k.n).filter((k) => !(before(a).skills || []).some((x) => x.nome === k)) : []),
    // Summarize changes on a single badge.
    tag: (a) => {
      if (newValue(a)) return T.passo.tag.novo;
      const w = words(a);
      if (!w.length) return '';
      return w.length < 3 ? T.passo.tag.mudou(T.montar.modelo.lista(w)) : T.passo.tag.mudancas(w.length);
    },
    // Keep departing agents visible but dimmed and labeled for removal.
    saem: removedItems,
    // Compare normalized Builder defaults against the reference team.
    builder: ref && { ...ref.builder, validar: ref.builder?.validar || [], validar_final: ref.builder?.validar_final || [], sempre_parar: ref.builder?.sempre_parar || [] },
  };
}

// Reusable visual components.
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cod = (s) => esc(s).split('`').map((p, i) => (i % 2 ? `<code>${p}</code>` : p)).join('');
const EYES = '<g class="olhos"><g class="pup"><ellipse class="ch" cx="13.5" cy="17" rx="2.4" ry="3"/><ellipse class="ch" cx="22.5" cy="17" rx="2.4" ry="3"/></g></g>';
const FACES = {
  escritor: `<path class="tr" d="M20.5 11.5q2.8-2 5.5 0"/>${EYES}<path class="tr" d="M14.5 23.5q3.5 2.6 7 0"/>`,
  builder: `<path class="tr" d="M10 11.5l5 1.5M26 11.5l-5 1.5"/>${EYES}<path class="tr" d="M14 24.5h8"/>`,
  oculos: '<circle class="tr" cx="13" cy="17" r="4.6"/><circle class="tr" cx="23" cy="17" r="4.6"/><path class="tr" d="M17.6 17h.8"/><g class="olhos"><g class="pup"><circle class="ch" cx="13" cy="17.4" r="1.8"/><circle class="ch" cx="23" cy="17.4" r="1.8"/></g></g><path class="tr" d="M15 25.2q3 1.6 6 0"/>',
  testes: `${EYES}<path class="tr" d="M14 23.5l3 2.6 5.2-5"/>`,
  lente: '<circle class="tr" cx="18" cy="16" r="7"/><g class="olhos"><g class="pup"><circle class="ch" cx="18" cy="16.5" r="3"/></g></g><path class="tr" d="M23 21.2l4 4"/>',
};
const ICON_KEY = { 'spec-writer': 'escritor', builder: 'builder', 'revisor-codigo': 'oculos', 'revisor-testes': 'testes' };
let blink = 0;
const face = (a, cls = '') => `<span class="rosto ${cls}${blink % 2 ? ' duplo' : ''}" style="--atraso:${((blink++ * 1.7) % 5).toFixed(1)}s" aria-hidden="true"><svg viewBox="0 0 36 36">${FACES[ICON_KEY[a] || 'lente']}</svg></span>`;
const color = (a) => (a === 'builder' ? 'builder' : BY_ID[a]?.tipo === 'lente' ? 'lente' : a === 'spec-writer' ? 'produz' : 'revisa');
const CHECK = '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CLIENTS = () => ({ claude: T.passo.ferramenta.claude, codex: T.passo.ferramenta.codex });

// An agent node includes the avatar, name and status.
const mini = (a, no, { nome: displayName, tag, estado: state = '' }) => `
  <div class="mini cor-${color(a)}${BY_ID[a]?.tipo === 'lente' ? ' t-lente' : ''} ${state}" data-no="${no}">
    ${face(a)}<div><p class="nome">${esc(displayName)}</p><span class="tag">${esc(tag)}</span></div>
  </div>`;
const pill = (txt, dark, no) => `<span class="pilula${dark ? ' escura' : ''}" data-no="${no}">${esc(txt)}</span>`;

// The browser measures the rendered cards before drawing arrows.
function flow({ lentes: lensRoles, aceite: acceptanceReview = ACCEPTANCE, atual: currentValue, nome: displayName = (a) => BY_ID[a].titulo, tag, estado: state = () => '' }) {
  const revs = [...CORE.slice(1), ...lensRoles];
  // Screen readers must also announce that departing reviewers no longer run.
  const removeAcceptance = !!acceptanceReview && /\bsai\b/.test(state(acceptanceReview)), usesAcceptance = !!acceptanceReview && !removeAcceptance;
  const removedItems = [...revs.filter((a) => /\bsai\b/.test(state(a))), ...(removeAcceptance ? [acceptanceReview] : [])], runList = revs.filter((a) => !removedItems.includes(a));
  // Keep history neutral, with the recorded response instead of the current selection.
  const est = (a) => (currentValue ? state(a) : state(a).replace(/\b(agora|leve)\b/g, '')).trim();
  const m = (a, no) => mini(a, no, { nome: displayName(a), tag: tag(a), estado: est(a) });
  return `
  <div class="fluxo" aria-hidden="true">
    ${pill(T.passo.fluxo.voce, true, 'voce')}
    ${m('spec-writer', 'spec')}
    ${pill(T.passo.fluxo.aprova, false, 'aprova')}
    ${m('builder', 'builder')}
    <div class="leque" data-no="revs"><span class="paralelo">${T.passo.fluxo.paralelo}</span>${revs.map((a) => m(a, 'rev')).join('')}</div>
    ${pill(T.passo.fluxo.pass, false, 'pass')}${acceptanceReview ? m(acceptanceReview, 'aceite') : ''}
    ${pill(T.passo.fluxo.resumo, true, 'resumo')}
  </div>
  <p class="sr-only">${T.passo.fluxo.leitor(esc(T.montar.modelo.lista(runList.map((a) => displayName(a)))), usesAcceptance, esc(T.montar.modelo.lista(removedItems.map((a) => BY_ID[a].titulo))), removedItems.length)}</p>
  <ul class="chave" aria-label="${T.passo.fluxo.legenda.rotulo}"><li><i class="cor-produz"></i>${T.passo.fluxo.legenda.produz}</li><li><i class="cor-builder"></i>${T.passo.fluxo.legenda.builder}</li><li><i class="cor-revisa"></i>${T.passo.fluxo.legenda.revisa}</li><li><i class="cor-lente k-lente"></i>${T.passo.fluxo.legenda.lente}</li></ul>`;
}

// Highlight additions and removals relative to the selected baseline.
function changedFlow(d, currentValue) {
  const removed = new Set(d.saem.map((a) => a.id));
  // Keep any removed acceptance role after the review gate.
  const removedAcceptance = d.saem.find((a) => a.tipo === 'aceite')?.id;
  return flow({ lentes: [...LENSES, ...[...removed].filter((a) => a !== removedAcceptance)], aceite: ACCEPTANCE ?? removedAcceptance, atual: currentValue,
    tag: (a) => (removed.has(a) ? T.passo.marca.saiDoTime : (a === 'builder' ? B.modelo : BY_ID[a].modelo) + d.tag(a)),
    estado: (a) => (removed.has(a) ? 'sai' : d.nova(a) || d.palavras(a).length ? 'novo' : '') });
}

// Show a compact proposal for each role, including its project-specific focus.
function proposalCards(ids) {
  return `<h3 class="rot titulo-grupo">${T.passo.cartoes.titulo}</h3><div class="grade">${ids.map((a) => {
    const n = BY_ID[a], lens = n.tipo === 'lente', optionalItem = optional(a);
    return `
    <article class="cartao cor-${color(a)}${lens ? ' t-lente' : ''}">
      <div class="cab">${face(a, 'grande')}<div><h3 class="nome">${esc(n.titulo)}${optionalItem ? '?' : ''}</h3><span class="tag">${optionalItem ? T.passo.cartoes.proposta : T.passo.cartoes.nucleo}</span></div></div>
      <p class="faz">${cod(n.proposta)}</p>
    </article>`;
  }).join('')}</div>`;
}

// Agent cards expose responsibilities, skills and expandable rules.
function cards(ids, d) {
  const removed = new Set(d.saem.map((a) => a.id));
  return `<h3 class="rot titulo-grupo">${T.passo.cartoes.titulo}</h3><div class="grade">${[...ids, ...removed].map((a) => {
    const n = BY_ID[a], nv = removed.has(a) ? [] : d.novas(a), hasChanged = !removed.has(a) && (d.nova(a) || d.palavras(a).length);
    const skills = n.skills.map((s) => ({ ...s, novo: nv.includes(s.n) }));
    const network = skills.filter((s) => s.rede);
    const method = n.tipo === 'aceite' ? acceptanceMethod(n) : null;
    // Mark added rules and strike through removed ones.
    const previousItem = removed.has(a) ? null : d.antes(a);
    const mark = (listItems, before, pre = '') => [
      ...listItems.map((x) => `<li>${pre}${cod(x)}${previousItem && !before.includes(x) ? ` <b>${T.passo.marca.novo}</b>` : ''}</li>`),
      ...(previousItem ? before.filter((x) => !listItems.includes(x)).map((x) => `<li class="sai">${pre}${cod(x)} ${T.passo.marca.sai}</li>`) : []),
    ];
    const rules = n.regras || [], checks = n.checa || [], beforeRule = previousItem?.regras || [], beforeCheck = previousItem?.checa || [];
    const items = [...mark(rules, beforeRule), ...mark(checks, beforeCheck, T.passo.cartoes.checa)];
    const opening = !!previousItem && (!equal(rules, beforeRule) || !equal(checks, beforeCheck));
    return `
    <article class="cartao cor-${color(a)}${n.tipo === 'lente' ? ' t-lente' : ''}${hasChanged ? ' novo' : ''}${removed.has(a) ? ' sai' : ''}">
      <div class="cab">${face(a, 'grande')}<div><h3 class="nome">${esc(n.titulo)}</h3><span class="tag">${removed.has(a) ? T.passo.marca.saiDoTime : esc(n.modelos) + d.tag(a)}</span></div></div>
      ${n.quando ? `<p class="quando">${T.passo.cartoes.entraQuando(cod(n.quando))}</p>` : ''}${n.tipo === 'aceite' && Array.isArray(n.como) && n.como.length ? `
      <div><h4 class="rot">${T.passo.cartoes.comoUsa}${method ? ' · ' + method : ''}</h4><ul class="lista">${n.como.map((c) => `<li>${cod(c)}</li>`).join('')}</ul></div>` : ''}
      <p class="faz">${cod(n.papel)}</p>
      <div><h4 class="rot">${T.passo.cartoes.cuidaDe}</h4><ul class="lista">${(n.cuida || []).map((c) => `<li>${cod(c)}</li>`).join('')}</ul></div>
      <div class="chips"><span class="rot">${T.passo.cartoes.skills}</span>${skills.length ? skills.map((s) => `<span class="sk${s.rede ? ' rede' : ''}${s.novo ? ' novo' : ''}"${s.rede ? ` title="${esc(s.rede)}"` : ''}>${esc(s.n)}${s.rede ? T.passo.cartoes.rede : ''}${s.novo ? T.passo.cartoes.novo : ''}</span>`).join('') : `<span class="vazio">${T.passo.cartoes.nenhuma}</span>`}</div>
      <details${opening ? ' open' : ''}><summary>${T.passo.cartoes.regras} <span>${(n.regras || []).length + (n.checa || []).length}</span></summary>
        <ol>${items.join('')}${network.map((s) => `<li>${T.passo.cartoes.skillComRede(esc(s.n), esc(s.rede))}</li>`).join('')}</ol></details>
    </article>`;
  }).join('')}</div>`;
}

// Distinguish current, completed and future Builder choices.
function group(da, esc0, currentValue, ref) {
  const M = esc0.length, num = (k) => esc0.indexOf(k) + 1;
  const hasBase = num('base'), hasAllowlist = num('allowlist');
  const suggested = (txt) => `<p class="rot sug">${txt}</p>`;
  const cmds = (cs) => (cs.length ? `<ul class="lista">${cs.map((c) => `<li><code>${esc(c)}</code></li>`).join('')}</ul>` : `<p class="vazio">${T.passo.grupo.semComando}</p>`);
  const currentItems = B.orientacoes || [], previousItems = ref?.orientacoes || [];
  const guides = [
    ...currentItems.map(s => `<li>${cod(s)}${ref && !previousItems.includes(s) ? ` <b>${T.passo.marca.novo}</b>` : ''}</li>`),
    ...previousItems.filter(s => !currentItems.includes(s)).map(s => `<li class="sai">${cod(s)} ${T.passo.marca.sai}</li>`),
  ];
  const guidance = guides.length ? `<ul class="lista">${guides.join('')}</ul>` : '';
  const builder = `<p>${T.passo.grupo.builderValor(esc(B.modelo), B.exigido)}</p>${guidance}`;
  const allow = typeof B.allowlist === 'boolean' ? (B.allowlist ? T.passo.grupo.sim : T.passo.grupo.nao) : T.passo.grupo.aEscolher;
  const hasChanged = (...ks) => !!ref && ks.some((k) => !equal(B[k], ref[k]));
  const items = [
    { n: num('builder'), nome: T.passo.grupo.builder, valor: `${builder}<p class="nota-bvl">${T.passo.grupo.notaBuilder}</p>`, sug: suggested(T.passo.grupo.sugerido) + builder, novo: hasChanged('modelos', 'exigido', 'orientacoes') },
    { n: num('validar'), nome: T.passo.grupo.validar, valor: B.validar_final.length ? `<p class="nota-bvl">${T.passo.grupo.aCadaRodada}</p>${cmds(B.validar)}<p class="nota-bvl">${T.passo.grupo.noFim}</p>${cmds(B.validar_final)}` : B.validar.length ? cmds(B.validar) : `<p class="vazio">${T.passo.grupo.semComando}</p>`, novo: hasChanged('validar', 'validar_final') },
    { n: num('parar'), nome: T.passo.grupo.parar, valor: `<ul class="lista">${B.sempre_parar.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`, novo: hasChanged('sempre_parar') },
    { n: hasBase || hasAllowlist, ate: hasAllowlist || hasBase, base: true, nome: T.passo.grupo.base,
      valor: `<ul class="lista"><li>${T.passo.grupo.baseValor(esc(B.base || T.passo.grupo.aEscolher))}</li>${FS.includes('claude') ? `<li>${T.passo.grupo.allowValor(allow)}</li>` : ''}</ul>`, novo: hasChanged('base', 'allowlist') },
  ];
  for (const [i, t] of [[1, T.passo.grupo.sugeridos], [2, T.passo.grupo.sugeridos], [3, T.passo.grupo.sugerido]]) items[i].sug = suggested(t) + items[i].valor;
  return `<h3 class="rot titulo-grupo">${T.passo.grupo.titulo}</h3><div class="grupo">${items.map((x) => {
    // Share the base and permissions card across the applicable steps.
    const st = da === 'final' ? 'feito' : !x.n ? (SHORTCUT && !x.base ? 'rec' : '') : (x.ate || x.n) < da ? 'feito' : x.n <= da ? (currentValue ? 'agora' : 'feito') : 'pend';
    // Update badges only describe changes.
    const initialBadge = ref ? (x.novo ? `<span class="selo novo-selo">${T.passo.selo.novo}</span>` : '')
      : st === 'agora' ? `<span class="selo">${T.passo.selo.escolha(da, M)}</span>` : st === 'feito' ? `<span class="selo ok-selo">${T.passo.selo.escolhido}</span>` : st === 'rec' ? `<span class="selo ok-selo">${T.passo.selo.recomendado}</span>` : '';
    const bodyText = st === 'pend' ? `<p class="vazio">${T.passo.grupo.pendente(x.n)}</p>` : st === 'agora' ? x.sug : x.valor;
    const cls = ['bvl', ref ? '' : st === 'rec' ? 'feito' : st, x.novo ? 'novo' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}"><h4>${x.nome}</h4>${initialBadge}${bodyText}</div>`;
  }).join('')}</div>`;
}

// The choice strip includes answers already given in history.
function choiceStrip(n, esc0, currentValue) {
  return `<ol class="faixa" aria-label="${T.passo.faixa.rotulo}">${esc0.map((k, i) => {
    const st = i + 1 < n || (i + 1 === n && !currentValue) ? 'feito' : i + 1 === n ? 'agora' : '';
    return `<li class="${st}"${st === 'agora' ? ' aria-current="step"' : ''}>${st === 'feito' ? CHECK : `<b>${i + 1}</b>`}<span class="fx-nome">${NAME()[k]}</span></li>`;
  }).join('')}</ol>`;
}

// Mark a read-only card complete once its step is in history.
const reading = (titleText, complete, items, currentValue, extra = '') => `<div class="grupo um"><div class="bvl ${currentValue ? 'agora' : 'feito'}"><h4>${titleText}</h4>${currentValue ? `<span class="selo">${T.passo.selo.agora}</span>` : `<span class="selo ok-selo">✓ ${complete}</span>`}
      <ul class="lista">${items.map((x) => `<li>${x}</li>`).join('')}</ul>${extra}</div></div>`;

// Map each Retro proposal number to its affected agent above the decision cards.
function proposals(R, p, currentValue, nextStep) {
  const ps = R.propostas || [];
  if (!ps.length) return `<div class="grupo um"><div class="bvl feito"><h4>${T.passo.propostas.nada}</h4><span class="selo ok-selo">${T.passo.propostas.emDia}</span><p>${T.passo.propostas.nenhuma}</p></div></div>`;
  const chosen = p === 'escolher' && !currentValue && Array.isArray(nextStep?.escolhidas) ? nextStep.escolhidas : null;
  // Exclude proposals that are already covered or outside the team from the map.
  const nums = (a) => ps.map((x, k) => (x.agent === a && !x.coberto && !x.fora ? k + 1 : 0)).filter(Boolean);
  const mapView = flow({ lentes: LENSES, atual: currentValue,
    tag: (a) => {
      const ns = nums(a);
      if (ns.length) return T.passo.propostas.mapa(ns.length, T.montar.modelo.lista(ns.map(String)));
      return a === 'builder' ? B.modelo : BY_ID[a].modelo;
    },
    estado: (a) => (nums(a).length ? 'novo' : '') });
  const card = (x, k) => {
    const a = x.agent, n = BY_ID[a] || { titulo: a === 'negocio' ? T.passo.propostas.negocio : a || T.passo.propostas.foraDoTime, tipo: 'revisa' };
    let st = '', badge = '';
    if (x.coberto) { st = 'coberto'; badge = `<span class="selo ok-selo">${T.passo.propostas.jaCoberto}</span>`; }
    else if (chosen) {
      const added = chosen.includes(k + 1);
      st = added ? 'novo' : 'sai';
      badge = added ? `<span class="selo novo-selo">${T.passo.propostas.entra}</span>` : `<p class="vazio">${T.passo.propostas.ficaDeFora}</p>`;
    } else if (x.recomendada && p === 'escolher' && currentValue) { st = 'agora'; badge = `<span class="selo">${T.passo.propostas.recomendada}</span>`; }
    const kind = x.coberto ? T.passo.propostas.nadaAMudar : x.fora ? T.passo.propostas.sugestaoDeSpec : x.tipo || T.passo.propostas.proposta;
    const sectionName = (titleText, bodyText) => `<div><h4 class="rot">${titleText}</h4>${bodyText}</div>`;
    const bodyText = x.coberto
      ? `<p class="quando">${T.passo.propostas.jaCobertoPor(cod(x.coberto))}</p>`
      : [
        x.historia?.length && sectionName(T.passo.propostas.aconteceu, `<div class="linha-tempo">${x.historia.map((t, j) => `<span class="pilula${j === x.historia.length - 1 ? ' escura' : ''}">${cod(t)}</span>`).join('<i class="seta" aria-hidden="true">›</i>')}</div>`),
        (x.muda?.entra || x.muda?.sai) && sectionName(x.fora ? T.passo.propostas.muda : a === 'negocio' ? T.passo.propostas.mudaNegocio : T.passo.propostas.mudaAgent, `<ul class="lista">${x.muda.entra ? `<li>${cod(x.muda.entra)} <b>${T.passo.marca.novo}</b></li>` : ''}${x.muda.sai ? `<li class="sai">${cod(x.muda.sai)} ${T.passo.marca.sai}</li>` : ''}</ul>`),
        x.melhora && sectionName(T.passo.propostas.melhora, `<div class="onde">${mini(a, '', { nome: n.titulo, tag: x.fora ? T.passo.propostas.tagFora : n.modelo || '' })}<i class="seta" aria-hidden="true">›</i><p>${cod(x.melhora)}</p></div>`),
        x.aceitar && sectionName(T.passo.propostas.seVoce, `<div class="decide"><p class="quando">${T.passo.propostas.aceitar(cod(x.aceitar))}</p><p class="quando nao">${T.passo.propostas.recusar(cod(x.recusar || T.passo.propostas.recusarPadrao))}</p></div>`),
      ].filter(Boolean).join('');
    return `
    <article class="cartao cor-${color(a)}${n.tipo === 'lente' ? ' t-lente' : ''}${st ? ` ${st}` : ''}">
      <div class="cab">${face(a, 'grande')}<div><h3 class="nome">${k + 1} · ${esc(n.titulo)}</h3><span class="tag">${esc(kind)}</span></div></div>
      ${badge}<p class="faz">${cod(x.texto)}</p>${bodyText}
      ${sectionName(T.passo.propostas.evidencia, `<p class="faz">${cod(x.evidencia)}</p>`)}
    </article>`;
  };
  return `${mapView}<p class="nota">${T.passo.propostas.nota}</p><h3 class="rot titulo-grupo">${T.passo.propostas.titulo}</h3><div class="grade props">${ps.map(card).join('')}</div>`;
}

// Summarize saved changes relative to the opening team.
function teamSummary(R) {
  const d = difference(h.base), t = (a) => esc(BY_ID[a]?.titulo ?? a);
  const addedItems = Object.keys(RAW).filter(d.nova).map(t), removedItems = d.saem.map((a) => esc(a.titulo));
  const changedItems = Object.keys(RAW).filter((a) => !d.nova(a) && d.palavras(a).length).map((a) => `${t(a)} (${T.montar.modelo.lista(d.palavras(a))})`);
  const b = d.builder, hasChanged = (...ks) => ks.some((k) => !equal(B[k], b[k]));
  // Describe model and effort changes for the Builder.
  const replacements = FS.filter((f) => b.modelos?.[f] !== B.modelos?.[f]).map((f) => `${FS.length > 1 ? `${CLIENTS()[f]} ` : ''}${b.modelos?.[f] ?? T.passo.resumo.semModelo} → ${B.modelos?.[f]}`);
  const builder = [replacements.length && T.passo.resumo.builderMudou(esc(T.montar.modelo.lista(replacements))), hasChanged('exigido') && T.passo.resumo.exigido(B.exigido)];
  if (hasChanged('orientacoes')) builder.push(T.passo.resumo.orientacoes);
  const groupChanged = [[T.passo.resumo.validar, hasChanged('validar', 'validar_final')], [T.passo.resumo.parar, hasChanged('sempre_parar')], [T.passo.resumo.base, hasChanged('base', 'allowlist')]].filter(([, m]) => m).map(([n]) => n);
  const nb = h.base?.negocio, na = R.negocio;
  const business = na && !equal(na, nb) && (nb ? T.passo.resumo.negocioMudou : T.passo.resumo.negocioEscrito);
  const parts = [addedItems.length && T.passo.resumo.entrou(T.montar.modelo.lista(addedItems)), removedItems.length && T.passo.resumo.saiu(T.montar.modelo.lista(removedItems)), changedItems.length && T.passo.resumo.mudou(T.montar.modelo.lista(changedItems)), ...builder, groupChanged.length && T.passo.resumo.noBuilder(T.montar.modelo.lista(groupChanged)), business].filter(Boolean);
  // Report maintenance work even if the agent list stayed the same.
  const didSave = parts.length || SKILL === 'update';
  const teamDir = `${parts.length ? parts.join(' ') : SKILL === 'update' ? T.passo.resumo.emDiaUpdate : T.passo.resumo.semMudanca}${didSave ? ` ${T.passo.resumo.tudoGravado}` : ''}`;
  // Record the Retro marker and any selected spec suggestions.
  const outside = SKILL === 'retro' ? (R.propostas || []).filter((x, k) => x.fora && (R.escolhidas || []).includes(k + 1)).map((x) => cod(x.texto)) : [];
  return [teamDir, SKILL === 'retro' && T.passo.resumo.retroAnotada, outside.length && T.passo.resumo.sugestaoDeSpec(outside.join('; '))].filter(Boolean).join(' ');
}

// Show the rehearsal score, agent results and adjustment choices.
const CLEAN = () => ({ PASS: T.passo.ensaio.limpa.pass, 'falso positivo': T.passo.ensaio.limpa.falsoPositivo, 'achado real': T.passo.ensaio.limpa.achadoReal, 'não rodou': T.passo.ensaio.limpa.naoRodou });
function rehearsal(R, currentValue, scoreOnly, decisions) {
  // A later snapshot may hold the decision for an earlier seeded case.
  const ags = R.ensaio.agents, titleText = (a) => esc(BY_ID[a]?.titulo ?? a);
  const initialDecision = (a) => decisions?.find((d) => d?.agent === a.agent && d.plantado === a.plantado)?.aceito;
  const ajs = (R.ensaio.ajustes || []).map((a) => (typeof a.aceito !== 'boolean' && typeof initialDecision(a) === 'boolean' ? { ...a, aceito: initialDecision(a) } : a));
  const ran = ags.filter((x) => !x.nao_rodou), outside = ags.length - ran.length;
  const total = ran.reduce((s, x) => s + x.regras.length, 0), caught = ran.reduce((s, x) => s + x.regras.filter((g) => g.pegou).length, 0);
  const fps = ran.filter((x) => x.limpa === 'falso positivo').length, noCleanRun = ran.filter((x) => x.limpa === 'não rodou').length, pend = ajs.filter((a) => typeof a.aceito !== 'boolean').length;
  const initialBadge = pend ? `<span class="selo">${T.passo.ensaio.ajustesPendentes(pend)}</span>`
    : `<span class="selo ok-selo">${T.passo.ensaio.decididos(ajs.length)}</span>`;
  const score = `<div class="grupo um"><div class="bvl${!pend && !outside && !noCleanRun ? ' feito' : ''}"><h4>${T.passo.ensaio.placar(caught, total)}</h4>${initialBadge}
      <p>${T.passo.ensaio.placarTexto(ags.length, fps, noCleanRun, outside)}</p></div></div>`;
  if (scoreOnly) return `${score}<p class="nota">${T.passo.ensaio.maisNova}</p>`;
  const card = (x) => {
    if (x.nao_rodou) return `<div class="bvl pend"><h4>${titleText(x.id)}</h4><p class="vazio">${T.passo.ensaio.naoRodou(cod(x.nao_rodou))}</p></div>`;
    // Require all detections and a clean case without false positives for a passing score.
    const n = x.regras.filter((g) => g.pegou).length, correct = n === x.regras.length && x.limpa === 'PASS';
    const rest = { 'falso positivo': T.passo.ensaio.restoFalsoPositivo, 'não rodou': T.passo.ensaio.restoLimpaNaoRodou }[x.limpa] || '';
    return `<div class="bvl${correct ? ' feito' : ''}"><h4>${titleText(x.id)}</h4>${correct ? `<span class="selo ok-selo">${T.passo.ensaio.pegouTudo(n)}</span>` : `<span class="selo">${T.passo.ensaio.pegou(n, x.regras.length, rest)}</span>`}
      <ul class="lista">${x.regras.map((g) => `<li>${cod(g.texto)}${g.pegou ? '' : ` <b>${T.passo.ensaio.naoPegou}</b>`}</li>`).join('')}</ul>
      <p class="nota-bvl">${T.passo.ensaio.mudancaLimpa(CLEAN()[x.limpa])}</p></div>`;
  };
  // Distinguish pending, accepted and rejected adjustments.
  const decision = (a, k) => {
    const st = a.aceito === true ? ' novo' : a.aceito === false ? ' pend' : currentValue ? ' agora' : '';
    const badge = a.aceito === true ? `<span class="selo novo-selo">${T.passo.ensaio.aceito}</span>` : a.aceito === false ? `<p class="vazio">${T.passo.ensaio.recusado(a.antes)}</p>` : `<span class="selo">${T.passo.ensaio.pendente}</span>`;
    return `<div class="bvl cor-${color(a.agent)}${st}"><h4>${k + 1} · ${titleText(a.agent)}</h4>${badge}
      <p class="rot">${T.passo.ensaio.aconteceu}</p><div class="linha-tempo"><span class="pilula">${cod(a.plantado)}</span><i class="seta" aria-hidden="true">›</i><span class="pilula escura">${titleText(a.agent)}: ${cod(a.disse)}</span></div>
      <p class="rot">${T.passo.ensaio.mudaNaRegra}</p><ul class="lista">${a.antes ? `<li class="sai">${cod(a.antes)} ${T.passo.marca.sai}</li>` : ''}<li>${cod(a.depois)} <b>${T.passo.marca.novo}</b></li></ul>
      <p class="rot">${T.passo.ensaio.seVoce}</p><div class="decide"><p class="quando">${T.passo.ensaio.aceitar(a.antes)}</p><p class="quando nao">${T.passo.ensaio.recusar(a.antes)}</p></div></div>`;
  };
  return `${score}<h3 class="rot titulo-grupo">${T.passo.ensaio.porAgent}</h3><div class="grupo">${ags.map(card).join('')}</div>`
    + (ajs.length ? `<h3 class="rot titulo-grupo">${T.passo.ensaio.ajustes}</h3><div class="grupo decisoes">${ajs.map(decision).join('')}</div>` : '');
}

// Render each step from its own snapshot, with details for the latest version.
const VERSIONS = ['hoje', 'pedido', 'rascunho'];
const hasNewer = (i) => h.passos.slice(i + 1).some((x) => VERSIONS.includes(x.id));
const LATEST_NOTE = () => `<p class="nota">${T.passo.bloco.maisNova}</p>`;
function block(i, currentValue) {
  const s = h.passos[i], p = s.id, R = s.r, esc0 = choicesFor(R);
  use(R);
  SHORTCUT = SKILL === 'setup' && !!R.atalho;
  const lensRoles = LENSES, n = esc0.indexOf(p) + 1;
  // A shortcut already included the model choices.
  const acceptedModel = (a) => (a === 'builder' ? Object.values(R.builder?.modelos || {}).join(' / ') || T.passo.fluxo.modeloAEscolher : BY_ID[a].modelo);
  const proposed = { nome: (a) => BY_ID[a].titulo + (optional(a) ? '?' : ''), tag: (a) => (optional(a) ? T.passo.cartoes.proposta : SHORTCUT ? acceptedModel(a) : T.passo.fluxo.modeloAEscolher) };
  // Show full cards and settings only on the newest team version.
  const teamChanged = (d) => changedFlow(d, currentValue) + (hasNewer(i) ? LATEST_NOTE() : cards(teamData(), d) + group('final', esc0, currentValue, d.builder));
  switch (p) {
    case 'abertura': return `
      <div class="entendi">
        <div><h3 class="rot">${T.passo.bloco.abertura.respondeTitulo}</h3><p>${h.codex ? T.passo.bloco.abertura.respondeCodex : T.passo.bloco.abertura.responde}</p></div>
        <div><h3 class="rot">${T.passo.bloco.abertura.acompanhaTitulo}</h3><p>${T.passo.bloco.abertura.acompanha}</p></div>
        <div><h3 class="rot">${T.passo.bloco.abertura.nadaGravadoTitulo}</h3><p>${T.passo.bloco.abertura.nadaGravado}</p></div>
      </div>
      <h3 class="rot titulo-grupo">${T.passo.bloco.abertura.etapas(FLOW.etapas().length)}</h3>
      <div class="etapas">
        ${FLOW.etapas().map(([t, d, c], k) => `<div class="etapa e-${c}"><b>${k + 1}</b><h3 class="nome">${t}</h3><p>${d}</p></div>`).join('<i class="seta" aria-hidden="true">›</i>')}
      </div>
      <ul class="chave" aria-label="${T.passo.bloco.abertura.legenda}"><li><i class="e-le"></i>${T.passo.bloco.abertura.le}</li><li><i class="e-voce"></i>${T.passo.bloco.abertura.voce}</li><li><i class="e-grava"></i>${T.passo.bloco.abertura.grava}</li></ul>`;
    case 'ler': return SKILL === 'retro'
      ? reading(T.passo.bloco.ler.titulo, T.passo.bloco.ler.feito, [T.passo.bloco.ler.laco, T.passo.bloco.ler.sessao, T.passo.bloco.ler.git, T.passo.bloco.ler.skills], currentValue, `<p>${T.passo.bloco.ler.periodo(cod(R.periodo))}</p>`)
      : reading(T.passo.bloco.ler.titulo, T.passo.bloco.ler.feito, [T.passo.bloco.ler.stack, T.passo.bloco.ler.valida, T.passo.bloco.ler.critico, T.passo.bloco.ler.existentes], currentValue);
    case 'aconteceu': return `
      <div class="entendi">
        <div><h3 class="rot">${T.passo.bloco.aconteceu.laco}</h3><p>${cod(R.aconteceu?.laco)}</p></div>
        <div><h3 class="rot">${T.passo.bloco.aconteceu.git}</h3><p>${cod(R.aconteceu?.git)}</p></div>
        <div><h3 class="rot">${T.passo.bloco.aconteceu.sessao}</h3><p>${cod(R.aconteceu?.sessao)}</p></div>
      </div>`;
    case 'propostas': case 'escolher': return proposals(R, p, currentValue, h.passos.slice(i + 1).find((x) => Array.isArray(x.r?.escolhidas))?.r);
    case 'conferir': return reading(T.passo.bloco.conferir.titulo, T.passo.bloco.conferir.feito, [T.passo.bloco.conferir.versao, T.passo.bloco.conferir.adaptadores, T.passo.bloco.conferir.evidencias, T.passo.bloco.conferir.ferramenta], currentValue);
    case 'fora': return R.conferir.length
      ? `<div class="grupo">${R.conferir.map((x) => `<div class="bvl novo"><h4>${esc(x.titulo)}</h4><span class="selo novo-selo">${T.passo.bloco.fora.vaiProRascunho}</span><p>${cod(x.texto)}</p></div>`).join('')}</div>`
      : `<div class="grupo um"><div class="bvl feito"><h4>${T.passo.bloco.fora.emDiaTitulo}</h4><span class="selo ok-selo">${T.passo.bloco.fora.emDia}</span><p>${T.passo.bloco.fora.emDiaTexto}</p></div></div>`;
    case 'hoje': case 'pedido': return teamChanged(difference(h.base));
    case 'entendi': return `
      <div class="entendi">
        <div><h3 class="rot">${T.passo.bloco.entendi.stack}</h3><p>${cod(R.entendi.stack)}</p></div>
        <div><h3 class="rot">${T.passo.bloco.entendi.valida}</h3><p>${cod(R.entendi.valida)}</p></div>
        <div><h3 class="rot">${T.passo.bloco.entendi.critico}</h3><p>${cod(R.entendi.critico)}</p></div>
      </div>`;
    case 'negocio': {
      // Compare business rules to the original team during Update and Retro.
      const N = (!currentValue && h.passos[i + 1]?.r?.negocio) || R.negocio, previousItem = SKILL !== 'setup' ? h.base?.negocio : null;
      const listItems = (items, before = []) => {
        const li = [...items.map((x) => `<li>${cod(x)}${previousItem && !before.includes(x) ? ` <b>${T.passo.marca.novo}</b>` : ''}</li>`),
          ...(previousItem ? before.filter((x) => !items.includes(x)).map((x) => `<li class="sai">${cod(x)} ${T.passo.marca.sai}</li>`) : [])];
        return li.length ? `<ul class="lista">${li.join('')}</ul>` : `<p class="vazio">${T.passo.bloco.negocio.nenhuma}</p>`;
      };
      return `
      <div class="entendi">
        <div><h3 class="rot">${T.passo.bloco.negocio.produto}</h3><p>${cod(N.produto)}${previousItem && previousItem.produto !== N.produto ? ` <b>${T.passo.marca.novo}</b>` : ''}</p></div>
        <div><h3 class="rot">${T.passo.bloco.negocio.regras}</h3>${listItems(N.regras, previousItem?.regras)}</div>
        <div><h3 class="rot">${T.passo.bloco.negocio.fora}</h3>${listItems(N.fora_do_escopo, previousItem?.fora_do_escopo)}</div>
      </div>
      <p class="nota">${T.passo.bloco.negocio.nota(currentValue && SKILL === 'setup')}</p>`;
    }
    case 'proposta': return flow({ lentes: lensRoles, atual: currentValue, ...proposed, estado: (a) => (optional(a) ? 'proposto' : '') })
      + proposalCards(teamData())
      + (Array.isArray(R.fora) && R.fora.length ? `<p class="nota">${T.passo.bloco.foraDoDesenho(R.fora.map(cod).join(' '))}</p>` : '');
    case 'ferramentas': return choiceStrip(n, esc0, currentValue)
      + `<div class="grupo um"><div class="bvl ${currentValue ? 'agora' : 'feito'}"><h4>${T.passo.bloco.ferramentas.titulo}</h4>${currentValue ? `<span class="selo">${T.passo.selo.escolha(n, esc0.length)}</span>` : `<span class="selo ok-selo">${T.passo.selo.escolhido}</span>`}<p>${T.passo.bloco.ferramentas.texto(esc0.indexOf('modelos') + 1)}</p></div></div>`;
    case 'lentes': return choiceStrip(n, esc0, currentValue) + flow({ lentes: lensRoles, atual: currentValue, ...proposed, estado: (a) => (optional(a) ? 'proposto agora' : 'leve') });
    case 'modelos': return choiceStrip(n, esc0, currentValue) + flow({ lentes: lensRoles, atual: currentValue,
      tag: (a) => (a === 'builder' ? T.passo.fluxo.modeloAEscolher : BY_ID[a].modelo),
      estado: (a) => (a === 'builder' ? 'leve' : 'agora') })
      + (currentValue ? `<p class="nota">${T.passo.bloco.modelosNota}</p>` : '');
    case 'builder': case 'validar': case 'parar': case 'base': case 'allowlist':
      // A recorded answer can appear first in the following snapshot.
      if (!currentValue && h.passos[i + 1]) use(h.passos[i + 1].r);
      return choiceStrip(n, esc0, currentValue) + group(n, esc0, currentValue);
    case 'rascunho': {
      // Use the previous draft for Setup and the opening team for Update.
      if (SKILL !== 'setup') return teamChanged(difference(h.base)) + (R.negocio && !equal(R.negocio, h.base?.negocio) ? `<p class="nota">${T.passo.bloco.negocioMuda}</p>` : '');
      const d = difference(h.passos.slice(0, i).findLast((x) => x.id === 'rascunho')?.r);
      return changedFlow(d, currentValue) + (hasNewer(i) ? LATEST_NOTE() : cards(teamData(), d) + group('final', esc0, currentValue));
    }
    case 'gravado': {
      const adapt = T.montar.modelo.lista(FS.map((f) => CLIENTS()[f]));
      const what = SKILL !== 'setup' ? teamSummary(R)
        : T.passo.bloco.gravado.setup(lensRoles.length, ACCEPTANCE, adapt, FS.includes('claude') && B.allowlist);
      return `<div class="grupo um"><div class="bvl feito"><h4>${T.passo.bloco.gravado.titulo}</h4><span class="selo ok-selo">${T.passo.bloco.gravado.selo}</span>
      <p>${T.passo.bloco.gravado.texto(what)}</p></div></div>`;
    }
    case 'ensaio': return rehearsal(R, currentValue, h.passos.slice(i + 1).some((x) => x.id === 'ensaio'),
      h.passos.slice(i + 1).find((x) => (x.r?.ensaio?.ajustes || []).some((a) => typeof a?.aceito === 'boolean'))?.r.ensaio.ajustes);
  }
  return '';
}

// Embed the team view after saving, before any optional rehearsal.
const savedIndex = h.passos.findLastIndex((x) => x.id === 'gravado'), hasShow = savedIndex >= 0;
// Only a rehearsal preserves the saved state after the last save.
let savePosition = savedIndex;
while (hasShow && h.passos[savePosition + 1]?.id === 'ensaio') savePosition++;
const end = hasShow && savePosition === h.passos.length - 1;
// Show exact immutable paths, access choices and saved decisions in the final draft.
function approvalDetails(team) {
  const pt = T.lang === 'pt-BR';
  const lines = [];
  for (const agent of team.agents) {
    const entries = [...(agent.paths ?? []), ...(agent.mcp ?? []),
      ...(agent.skills ?? []).filter(skill => skill.always).map(skill => skill.nome)];
    if (entries.length) lines.push(esc(agent.titulo)+' — '+entries.map(x=>esc(x)).join(', '));
  }
  for (const note of team.notes ?? []) lines.push(esc(note));
  const heading = (pt ? 'Idioma da equipe' : 'Team language')+' · '+esc(team.idioma);
  return `<aside class="consulta"><strong>${heading}</strong>${lines.map(line=>' <p>'+line+'</p>').join('')}</aside>`;
}

function lookupStatus(c) {
  if (!c) return '';
  const titleText = {
    consultando: T.passo.consulta.consultando, concluida: T.passo.consulta.concluida,
    parcial: T.passo.consulta.parcial, indisponivel: T.passo.consulta.indisponivel,
    dispensada: T.passo.consulta.dispensada,
  }[c.estado];
  return `<aside class="consulta" role="status"><strong>${esc(titleText)}</strong>${cod(c.resumo)}</aside>`;
}
let requests = 0;
const sections = h.passos.map((s, i) => {
  const currentValue = i === h.passos.length - 1, p = s.id, esc0 = choicesFor(s.r);
  let [num, titleText] = FLOW.cab()[p] || [T.passo.cabecalho.escolha(esc0.indexOf(p) + 1, esc0.length), NAME()[p]];
  if (p === 'pedido') titleText = T.passo.cabecalho.mudanca(++requests);
  if (p === 'ensaio' && SKILL === 'update' && !h.passos.slice(0, i).some((x) => x.id === 'gravado')) num = T.passo.roteiro.update.cab.pedido.etapa;
  // Complete rehearsal after all adjustments have decisions.
  const decided = p === 'ensaio' && currentValue && (s.r.ensaio?.ajustes || []).every((a) => typeof a.aceito === 'boolean');
  const chip = p === 'gravado' || decided ? `<span class="resp">${CHECK}${T.passo.cabecalho.concluido}</span>`
    : currentValue ? `<span class="agora-chip">${['ler', 'conferir'].includes(p) || s.r.consulta?.estado === 'consultando' ? T.passo.cabecalho.soLendo : T.passo.cabecalho.responda}</span>`
    : s.resposta ? `<span class="resp">${CHECK}<span class="sr-only">${T.passo.cabecalho.suaResposta}</span>${esc(s.resposta)}</span>` : '';
  return `
  <section class="passo${currentValue ? ' atual' : ''}"${currentValue ? ' id="atual" aria-current="step"' : ''} aria-labelledby="t${i + 1}">
    <header><span class="num">${num} · v${i + 1}</span><h2 id="t${i + 1}">${esc(titleText)}</h2>${chip}</header>
    ${equal(s.r.consulta, h.passos[i - 1]?.r.consulta) ? '' : lookupStatus(s.r.consulta)}
    ${block(i, currentValue)}
    ${p === 'rascunho' && v2(s.r) ? approvalDetails(s.r) : ''}
  </section>`;
});

// Insert the standalone team view as the next item after saving.
if (hasShow) {
  // The team view stays current until rehearsal starts.
  const now = savedIndex === h.passos.length - 1;
  const { viewer, marcador: markerText, css, modulos: modules } = showParts(h.passos[savePosition].r);
  const gz = gzipSync(JSON.stringify({ viewer, marcador: markerText, css, modulos: modules }), { level: 9 }).toString('base64');
  sections.splice(savedIndex + 1, 0, `
  <section class="passo depois${now ? ' ativo' : ''}" aria-labelledby="tshow">
    <header><span class="num">${T.passo.show.depois(DA()[SKILL])}</span><h2 id="tshow">${T.passo.show.titulo}</h2>${now ? `<span class="agora-chip">${T.passo.show.clique}</span>` : ''}</header>
    <div class="grupo um"><div class="bvl${now ? ' agora' : ''}"><h4>${T.passo.show.cartao}</h4>${now ? `<span class="selo">${T.passo.selo.agora}</span>` : ''}
      <p>${T.passo.show.texto}</p>
      <button class="pilula escura abrir-show" type="button" aria-expanded="false" aria-controls="quadro-show">${T.navegador.show.abrir}</button></div></div>
    <div class="quadro-show" id="quadro-show" hidden><iframe title="${T.passo.show.quadro}"></iframe></div>
    <script type="text/plain" id="show-dados">${gz}</script>
  </section>`);
}

const CSS = readFileSync(join(folder, 'setup.css'), 'utf8');
const ARROWS = readFileSync(join(folder, 'arrows.js'), 'utf8');
const receipt = join(OUTPUT, modern ? 'prepared.json' : 'preparado.json');
let prepared = false;
if (!end && targetStep === 'rascunho' && existsSync(join(OUTPUT, 'codex.json')) && existsSync(receipt)) {
  noLinks(receipt);
  try {
    execFileSync(process.execPath, [join(folder, 'codex.mjs'), 'pronto', OUTPUT], { stdio: 'pipe' });
    prepared = true;
  } catch { /* o pacote mudou ou está incompleto, manter a etiqueta de rascunho */ }
}
const label = end ? T.passo.pagina.gravado(SKILL) : prepared ? T.passo.pagina.preparado(SKILL) : T.passo.pagina.rascunho(SKILL);
const pageHtml = `<!doctype html>
<html lang="${T.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
<title>${{ setup: T.passo.pagina.titulo.setup, update: T.passo.pagina.titulo.update, retro: T.passo.pagina.titulo.retro }[SKILL]} · ${esc(r.projeto)}</title><style>${CSS}</style></head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><marker id="seta" viewBox="-10 -10 20 20" markerWidth="11" markerHeight="11" orient="auto-start-reverse" refX="0" refY="0"><polyline points="-5,-4 0,0 -5,4" style="stroke: var(--faint); fill: none; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round"/></marker></defs></svg>
<header class="topo"><div class="projeto">
  <span class="ic-projeto" aria-hidden="true"><svg class="marca-svg" viewBox="0 0 24 24"><path class="m-ligas" d="M12 5 5.5 12M12 5v7M12 5l6.5 7M5.5 12 12 19M12 12v7M18.5 12 12 19"/><circle class="m-ponta" cx="12" cy="5" r="2.4"/><circle class="m-produz" cx="5.5" cy="12" r="2.2"/><circle class="m-revisa" cx="12" cy="12" r="2.2"/><circle class="m-lente" cx="18.5" cy="12" r="2.2"/><circle class="m-builder" cx="12" cy="19" r="2.4"/></svg></span>
  <h1><span class="skill">${T.passo.pagina.marca}</span><i class="sep" aria-hidden="true"></i><span class="proj">${esc(r.projeto)}</span></h1><span class="etiqueta${end ? ' gravado' : ''}" title="${label}">${label}</span>
</div></header>
<main>${sections.join('')}</main>
<script>const TEXTOS = ${JSON.stringify(T.navegador).replace(/</g, '\\u003c')};</script>
<script>${ARROWS}</script>${hasShow ? `\n<script>${readFileSync(join(folder, 'open-show.js'), 'utf8')}</script>` : ''}
</body></html>`;
mkdirSync(OUTPUT, { recursive: true });
const PAGE_PATH = join(OUTPUT, `${SKILL}.html`);
noLinks(PAGE_PATH);
try {
  if (storeNew) writeFile(...storeNew); // Back up the old history before changing anything.
  // Preserve the same project identity for the next step and team.json.
  if (restoreName) writeFile(DRAFT, JSON.stringify(v2(original) ? {...original, project:r.projeto} : r, null, 2) + '\n');
  writeFile(PAGE_PATH, pageHtml);
  writeFile(HIST, JSON.stringify(savePanelHistory(h,modern))); // Only persist history once the page is ready.
} catch (e) { abortWithMessage(e.message); }
rmSync(RESP, { force: true }); // Consume each reply once.
const kb = Math.round(Buffer.byteLength(pageHtml) / 1024);
console.log(T.passo.saida.gravada(PAGE_PATH, h.passos.length, publicStep(h.passos.at(-1).id), kb));
// Warn when the Claude desktop page may exceed the supported size.
if (kb > 290) console.error(T.passo.saida.grande(kb));
