#!/usr/bin/env node
// Página incremental do setup e do update: cada passo acrescenta um bloco com o visual do time naquele ponto
// (as etapas, o fluxo, os cartões dos agents e o grupo "Builder, validação e limites"), no padrão do show.
// A entrada é o rascunho que a skill vai preenchendo, em <git-dir>/build-with-team/rascunho.json, no formato
// do team.json (build-with-team-show/references/dados.md) mais os campos da skill: "negocio" (o negócio, nas três); no setup, "entendi", "fora",
// "perguntar_base", "atalho" e a "proposta" de cada agent; no update, "conferir"; no ensaio do time, opcional depois de gravar, "ensaio".
// A página é gerada inteira, estática e sem arquivos externos, em <git-dir>/build-with-team/<skill>.html:
// dentro da pasta do projeto (o painel do app roda o JavaScript) e fora do git (nada é gravado no projeto).
// Numa worktree, ela fica em <worktree>/.build-with-team/, que o script põe no exclude local.
// Uso, na raiz do projeto: node passo.mjs <passo> [--skill setup|update|retro, só na abertura]
//   a resposta do usuário ao passo anterior vem do arquivo resposta.txt, ao lado do rascunho, e nunca da linha de
//   comando: no shell, uma resposta com crases ou $(...) seria executada. O script lê o arquivo e o apaga;
//   "refazer" redesenha o passo atual com o rascunho de agora; "zerar" apaga o histórico.
// Node 18+, sem dependências.
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validar, selo, todos, partesDoShow, gravar } from '../../build-with-team-show/scripts/montar.mjs';

const pasta = dirname(fileURLToPath(import.meta.url));
const erro = (m) => { console.error(m); process.exit(1); };
// SAIDA no ambiente: para testar sem mexer na página do painel
let SAIDA = process.env.SAIDA;
if (!SAIDA) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let gitDir, topo;
  try { gitDir = realpathSync(git('rev-parse', '--absolute-git-dir')); topo = realpathSync(git('rev-parse', '--show-toplevel')); }
  catch { erro('Rode dentro de um repositório git: a página fica em <git-dir>/build-with-team/.'); }
  if (gitDir.startsWith(topo + sep)) SAIDA = join(gitDir, 'build-with-team');
  else {
    // numa worktree, o git-dir fica na worktree principal, fora da pasta desta sessão, e o painel não roda o
    // JavaScript fora dela: a página fica na própria worktree, em .build-with-team/, posta no exclude local
    SAIDA = join(topo, '.build-with-team');
    // a pasta fica na árvore de trabalho: um checkout não pode trazê-la pronta (versionada ou como link),
    // senão as gravações iriam para onde o repositório quisesse
    if (git('-C', topo, 'ls-files', '--', '.build-with-team')) erro(`${SAIDA} está versionada no git: a página do painel não usa uma pasta que veio do repositório.`);
    const exclude = git('rev-parse', '--path-format=absolute', '--git-path', 'info/exclude');
    const linhas = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
    if (!linhas.split('\n').includes('/.build-with-team/')) {
      mkdirSync(dirname(exclude), { recursive: true });
      appendFileSync(exclude, `${linhas && !linhas.endsWith('\n') ? '\n' : ''}/.build-with-team/\n`);
    }
  }
}
const RASCUNHO = join(SAIDA, 'rascunho.json'), HIST = join(SAIDA, 'historico.json'), RESP = join(SAIDA, 'resposta.txt');
// nunca seguir um link simbólico na pasta da página nem nos arquivos dela: a gravação iria para fora dela
const link = (c) => { try { return lstatSync(c).isSymbolicLink(); } catch { return false; } };
const semLink = (...cs) => { for (const c of cs) if (link(c)) erro(`${c} é um link simbólico: a página do painel não grava através de links.`); };
semLink(SAIDA, RASCUNHO, HIST, RESP);
const NUCLEO = ['spec-writer', 'revisor-codigo', 'revisor-testes'];
// "do setup", "do update", "da retro"
const DA = { setup: 'do setup', update: 'do update', retro: 'da retro' };

// ---------- argumentos ----------
const args = process.argv.slice(2);
const id = args[0];
const todosArg = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1] ?? ''] : []));
if (!id || id.startsWith('--')) erro('Uso: node passo.mjs <passo> [--skill setup|update|retro, só na abertura]. A resposta do usuário vai em resposta.txt, ao lado do rascunho.json.');
if (args.includes('--resposta')) erro(`A resposta não vai mais na linha de comando, onde o shell executaria crases e $(...): grave-a em ${RESP} e rode o passo de novo, sem --resposta.`);
// vazia conta como sem resposta
const resposta = existsSync(RESP) ? readFileSync(RESP, 'utf8').trim() || null : null;

// a abertura e o zerar recomeçam: um histórico ilegível (gravado pela metade, editado à mão) não os impede
let h = { passos: [] };
if (existsSync(HIST) && !['abertura', 'zerar'].includes(id)) {
  try { h = JSON.parse(readFileSync(HIST, 'utf8')); } catch (e) { erro(`Não consegui ler ${HIST} (${e.message}). Rode a abertura de novo, que recomeça a página.`); }
  if (!Array.isArray(h?.passos)) erro(`${HIST} não tem a lista "passos". Rode a abertura de novo, que recomeça a página.`);
}
if (id === 'zerar') {
  try { mkdirSync(SAIDA, { recursive: true }); gravar(HIST, JSON.stringify({ passos: [] })); } catch (e) { erro(e.message); }
  rmSync(RESP, { force: true }); console.log('histórico zerado'); process.exit(0);
}
// a abertura começa do zero e diz de qual skill é a página; os outros passos seguem a skill do histórico
const pedida = todosArg('skill').at(-1);
if (id !== 'abertura' && !h.passos.length) erro('o histórico está vazio: comece pela abertura');
const SKILL = id === 'abertura' ? (pedida ?? 'setup') : (h.skill ?? 'setup');
if (id !== 'abertura' && pedida && pedida !== SKILL) erro(`A página aberta é a ${DA[SKILL]}, e não ${DA[pedida] ?? pedida}: o rascunho e o histórico são um só. Para trocar de skill, rode a abertura com --skill ${pedida}.`);
if (!['setup', 'update', 'retro'].includes(SKILL)) erro('--skill: setup, update ou retro');
// a abertura de outra skill guarda o histórico da página anterior em historico-<skill>.json; a página dela fica
// como estava. Um histórico ilegível não tem de quem é, e a abertura recomeça sem ele
let guardar = null;
if (id === 'abertura' && existsSync(HIST)) {
  try {
    const txt = readFileSync(HIST, 'utf8'), j = JSON.parse(txt), k = j?.skill ?? 'setup';
    // um histórico sem passos (depois do zerar) não tem o que guardar, e não pode cobrir uma cópia de verdade
    if (j?.passos?.length && k !== SKILL && Object.hasOwn(DA, k)) guardar = [join(SAIDA, `historico-${k}.json`), txt];
  } catch {}
}
if (id === 'abertura') h = { skill: SKILL, passos: [] };

let r;
try { r = JSON.parse(readFileSync(RASCUNHO, 'utf8')); } catch (e) { erro(`Não consegui ler ${RASCUNHO}: ${e.message}`); }
if (!r || typeof r !== 'object' || Array.isArray(r)) erro(`${RASCUNHO} não é um objeto JSON`);

// as escolhas do setup saem do retrato: só Codex não tem allowlist; a base só entra se for perguntada. Com o atalho
// (o usuário aceitou tudo como recomendado), sobram só as que pedem o ok próprio: o passo das lentes, quando ele ainda
// pergunta algo (o aceite proposto ou as ferramentas MCP de uma lente), a base não resolvida e a allowlist. O
// "atalho.lentes" é gravado na hora do atalho e não muda depois: o aceite recusado sai do rascunho, mas o passo dele
// continua no roteiro, e a numeração das escolhas não muda
const ferramentasDe = (s) => (Array.isArray(s.ferramentas) && s.ferramentas.length ? s.ferramentas : ['claude']);
const escolhasDe = (s) => (s.atalho
  ? [...(s.atalho.lentes === true ? ['lentes'] : []), ...(s.perguntar_base === true ? ['base'] : []), ...(ferramentasDe(s).includes('claude') ? ['allowlist'] : [])]
  : ['ferramentas', 'lentes', 'modelos', 'builder', 'validar', 'parar',
    ...(s.perguntar_base === true ? ['base'] : []), ...(ferramentasDe(s).includes('claude') ? ['allowlist'] : [])]);
const NOME = { ferramentas: 'Ferramentas', lentes: 'Lentes', modelos: 'Modelos e esforço', builder: 'Builder', validar: 'Validar', parar: 'Sempre parar', base: 'Base', allowlist: 'Allowlist' };

// o roteiro de cada skill: as etapas da abertura, os passos na ordem e o cabeçalho de cada um
const ROTEIRO = {
  setup: {
    etapas: [['Ler o projeto', 'stack, testes e riscos, só lendo', 'le'], ['Propor o time', 'o que entendi, o negócio e o time proposto', 'voce'], ['Você escolhe', 'ferramentas, lentes, modelos e limites: uma por vez, ou tudo como recomendado', 'voce'], ['Rascunho final', 'o time inteiro, para aprovar ou ajustar', 'voce'], ['Gravar', 'só depois do seu “Aprovo”', 'grava']],
    ordem: (s) => ['abertura', 'ler', 'entendi', 'negocio', 'proposta', ...escolhasDe(s), 'rascunho', 'gravado', 'ensaio'],
    cab: {
      abertura: ['Abertura', 'Como funciona'],
      ler: ['Etapa 1 de 5 · Ler o projeto', 'Lendo o projeto'],
      entendi: ['Etapa 2 de 5 · Propor o time', 'O que entendi do projeto'],
      negocio: ['Etapa 2 de 5 · Propor o time', 'O negócio'],
      proposta: ['Etapa 2 de 5 · Propor o time', 'Proposta de time'],
      rascunho: ['Etapa 4 de 5 · Rascunho final', 'Rascunho final · não gravado'],
      gravado: ['Etapa 5 de 5 · Gravar', 'Gravado'],
      ensaio: ['Opcional', 'Ensaio do time'],
    },
  },
  update: {
    etapas: [['Conferir o time', 'se ele está em dia com os moldes, só lendo', 'le'], ['Fazer o pedido', 'uma mudança por vez, com o efeito no desenho', 'voce'], ['Rascunho final', 'o time com o que muda marcado, para aprovar ou ajustar', 'voce'], ['Gravar', 'só depois do seu “Aprovo”', 'grava']],
    ordem: () => ['abertura', 'conferir', 'fora', 'hoje', 'pedido', 'negocio', 'rascunho', 'gravado', 'ensaio'],
    cab: {
      abertura: ['Abertura', 'Como funciona'],
      conferir: ['Etapa 1 de 4 · Conferir o time', 'Conferindo o time'],
      fora: ['Etapa 1 de 4 · Conferir o time', 'O que está fora de dia'],
      hoje: ['Etapa 2 de 4 · Fazer o pedido', 'O time de hoje'],
      pedido: ['Etapa 2 de 4 · Fazer o pedido', 'Mudança'],
      negocio: ['Etapa 2 de 4 · Fazer o pedido', 'O negócio'],
      rascunho: ['Etapa 3 de 4 · Rascunho final', 'Rascunho final · não gravado'],
      gravado: ['Etapa 4 de 4 · Gravar', 'Gravado'],
      ensaio: ['Opcional', 'Ensaio do time'],
    },
  },
  retro: {
    etapas: [['Ler o que aconteceu', 'o histórico do laço, a sessão e o git, só lendo', 'le'], ['Propor mudanças', 'por agent, cada uma com a evidência', 'voce'], ['Você escolhe', 'quais mudanças entram', 'voce'], ['Rascunho final', 'o time com o que muda marcado, para aprovar ou ajustar', 'voce'], ['Gravar', 'só depois do seu “Aprovo”, com a retro anotada no histórico', 'grava']],
    ordem: () => ['abertura', 'ler', 'aconteceu', 'propostas', 'escolher', 'negocio', 'rascunho', 'gravado'],
    cab: {
      abertura: ['Abertura', 'Como funciona'],
      ler: ['Etapa 1 de 5 · Ler o que aconteceu', 'Lendo o que aconteceu'],
      aconteceu: ['Etapa 1 de 5 · Ler o que aconteceu', 'O que aconteceu'],
      propostas: ['Etapa 2 de 5 · Propor mudanças', 'Propostas'],
      escolher: ['Etapa 3 de 5 · Você escolhe', 'Quais entram'],
      negocio: ['Etapa 4 de 5 · Rascunho final', 'O negócio'],
      rascunho: ['Etapa 4 de 5 · Rascunho final', 'Rascunho final · não gravado'],
      gravado: ['Etapa 5 de 5 · Gravar', 'Gravado'],
    },
  },
};
const ROT = ROTEIRO[SKILL];

// ---------- o rascunho tem o que o passo mostra? Validado antes de mexer no histórico ----------
const passoAlvo = id === 'refazer' ? h.passos.at(-1).id : id;
// o formato do atalho vem antes do roteiro, que depende dele: errado, o erro seria só "passo inválido"
if (r.atalho !== undefined && !(r.atalho && typeof r.atalho === 'object' && !Array.isArray(r.atalho) && typeof r.atalho.lentes === 'boolean')) erro('"atalho" é {"lentes": true|false}: true quando o passo das lentes ainda pergunta algo (o aceite proposto ou as ferramentas MCP de uma lente)');
if (!ROT.ordem(r).includes(passoAlvo)) erro(`${id === 'refazer' ? `o passo atual (${passoAlvo}) não existe mais no roteiro com este rascunho` : `passo inválido para o ${SKILL}: ${id}`}. Use: zerar, refazer, ${ROT.ordem(r).join(', ')}`);
{
  const p = [], txt = (v) => typeof v === 'string' && v.trim() !== '', fs = ferramentasDe(r), ordem = ROT.ordem(r);
  // no update e na retro, o time já existe: os agents, os modelos e o builder valem desde a abertura. Uma escolha fora
  // do roteiro (a base resolvida, a allowlist num time só do Codex, as que o atalho pulou) conta como feita: com o
  // atalho, o rascunho já traz as recomendações dela
  const ate = (k) => (SKILL !== 'setup' && ['proposta', 'lentes', 'modelos', 'builder', 'validar', 'parar'].includes(k)) || ordem.indexOf(passoAlvo) >= ordem.indexOf(k);
  if (!txt(r.projeto)) p.push('falta "projeto"');
  if (passoAlvo === 'entendi' && !['stack', 'valida', 'critico'].every((k) => txt(r.entendi?.[k]))) p.push('"entendi" precisa de "stack", "valida" e "critico"');
  // o negócio: o que o produto é e para quem, as regras que nunca mudam e o que fica fora do escopo. No setup, do
  // passo dele em diante (é dele que o negocio.md é gravado); no update e na retro, no passo que o mostra
  const negOk = (n) => n && typeof n === 'object' && txt(n.produto) && [n.regras, n.fora_do_escopo].every((l) => Array.isArray(l) && l.every(txt));
  if ((passoAlvo === 'negocio' || (SKILL === 'setup' && ate('negocio'))) && !negOk(r.negocio)) p.push('"negocio" precisa de "produto" (o que é e para quem), "regras" (as que nunca mudam) e "fora_do_escopo" (listas de textos, vazias se o usuário não disse nenhuma)');
  // as lentes deixadas de fora são frases: um objeto ali sairia como "[object Object]" na página
  if (r.fora !== undefined && !(Array.isArray(r.fora) && r.fora.every(txt))) p.push('"fora" é uma lista de frases, uma por lente deixada de fora, com o nome e o motivo, como "dados: há só uma migration"');
  if (passoAlvo === 'fora' && !(Array.isArray(r.conferir) && r.conferir.every((x) => txt(x?.titulo) && txt(x?.texto)))) p.push('"conferir" deve ser uma lista de {"titulo", "texto"}, um por item fora de dia (vazia se o time estiver em dia)');
  if (SKILL === 'retro') {
    if (passoAlvo === 'ler' && !txt(r.periodo)) p.push('falta "periodo", de onde a retro começa (como "desde 2026-10-01 14:00, a última retro")');
    if (passoAlvo === 'aconteceu' && !['laco', 'git', 'sessao'].every((k) => txt(r.aconteceu?.[k]))) p.push('"aconteceu" precisa de "laco", "git" e "sessao"');
    if (ate('propostas')) {
      if (!Array.isArray(r.propostas)) p.push('falta "propostas", a lista dos candidatos (vazia se não houver nenhum)');
      else r.propostas.forEach((x, k) => {
        if ((x?.fora !== undefined && x.fora !== true) || (!x?.fora && !txt(x?.agent)) || !txt(x?.texto) || !txt(x?.evidencia)) p.push(`propostas[${k}]: precisa de "agent" (só a sugestão fora do time, com "fora": true, fica sem; "fora" é true ou não vem), "texto" e "evidencia" (sem evidência, a proposta não entra)`);
        // fora do time, a proposta não mexe em agent nenhum; nas outras, o agent tem de existir, ou o número some do mapa
        else if (!x.fora && !['builder', 'negocio'].includes(x.agent) && !(r.agents || []).some((a) => a?.id === x.agent)) p.push(`propostas[${k}]: o agent "${x.agent}" não está em "agents" (use o id de um papel, de uma lente, "builder" ou "negocio", para uma regra do negócio)`);
        else if (!x.coberto) {
          // o cartão de decisão: o que aconteceu, o que muda, onde melhora e o que acontece se aceitar
          if (!(Array.isArray(x.historia) && x.historia.length && x.historia.every(txt))) p.push(`propostas[${k}]: falta "historia", os passos do que aconteceu, em ordem (o último é o sinal)`);
          if (!txt(x.muda?.entra) && !txt(x.muda?.sai)) p.push(`propostas[${k}]: falta "muda", com "entra" e/ou "sai"`);
          if (!txt(x.melhora)) p.push(`propostas[${k}]: falta "melhora", onde o laço melhora com ela`);
          if (!txt(x.aceitar)) p.push(`propostas[${k}]: falta "aceitar", o que muda se você aceitar`);
        }
      });
    }
    const n = Array.isArray(r.propostas) ? r.propostas.length : 0;
    if (ate('rascunho') && n && !(Array.isArray(r.escolhidas) && r.escolhidas.every((k) => Number.isInteger(k) && k >= 1 && k <= n) && new Set(r.escolhidas).size === r.escolhidas.length)) p.push(`"escolhidas" deve listar, sem repetir, os números das propostas que entraram, de 1 a ${n} (vazia se nenhuma)`);
  }
  // o ensaio: o gabarito e o veredito de cada agent ensaiado, e um ajuste por regra não pega e por falso positivo
  if (passoAlvo === 'ensaio') {
    // no setup, os agents só existem depois de gravar; no update, o time já existe desde a abertura
    if (SKILL === 'setup' && !h.passos.some((x) => x.id === 'gravado')) p.push('o ensaio vem depois do passo "gravado": antes dele, os agents ainda não foram gravados');
    // o aceite não é ensaiável: ele não revisa a mudança, usa a feature pronta
    const e = r.ensaio, revs = new Set((r.agents || []).filter((a) => !['produz', 'aceite'].includes(a?.tipo)).map((a) => a?.id));
    const ajustes = Array.isArray(e?.ajustes) ? e.ajustes : [];
    if (!Array.isArray(e?.agents) || !e.agents.length) p.push('falta "ensaio.agents", um item por agent ensaiado');
    else if (new Set(e.agents.map((x) => x?.id)).size !== e.agents.length) p.push('"ensaio.agents" repete um agent: um item por agent ensaiado');
    else e.agents.forEach((x, k) => {
      const q = `ensaio.agents[${k}]`;
      if (!revs.has(x?.id)) p.push(`${q}: "${x?.id}" não é um revisor nem uma lente de "agents"`);
      if (!(Array.isArray(x?.regras) && x.regras.length && x.regras.every((g) => txt(g?.texto) && txt(g?.plantado)))) p.push(`${q}: "regras" deve trazer cada regra com "texto" e "plantado", o gabarito gravado antes de chamar o agent`);
      else {
        // o placar conta todas as regras do agent, e só elas; um ajuste aceito já trocou o texto no rascunho
        const aceitos = ajustes.filter((a) => a?.agent === x.id && a.aceito === true);
        const deHoje = (r.agents || []).find((a) => a?.id === x.id)?.regras || [], doEnsaio = x.regras.map((g) => g.texto);
        if (new Set(doEnsaio).size !== doEnsaio.length) p.push(`${q}: uma regra aparece mais de uma vez no ensaio`);
        const faltam = deHoje.filter((t) => !doEnsaio.includes(t) && !aceitos.some((a) => a.depois === t));
        const sobram = doEnsaio.filter((t) => !deHoje.includes(t) && !aceitos.some((a) => a.antes === t));
        if (faltam.length) p.push(`${q}: faltam regras do agent no ensaio: ${faltam.join(' | ')}`);
        if (sobram.length) p.push(`${q}: não são regras do agent: ${sobram.join(' | ')}`);
        // um agent que não rodou (barrado, sem veredito) fica sem "pegou" e sem "limpa"
        if (!txt(x.nao_rodou)) {
          if (!x.regras.every((g) => typeof g.pegou === 'boolean')) p.push(`${q}: cada regra precisa de "pegou", true ou false (ou o agent leva "nao_rodou", com o motivo)`);
          if (!['PASS', 'falso positivo', 'achado real', 'não rodou'].includes(x.limpa)) p.push(`${q}: "limpa" é o resultado na mudança limpa: "PASS", "falso positivo", "achado real" ou "não rodou" (a chamada barrada ou sem veredito)`);
          const aj = ajustes.filter((a) => a?.agent === x.id), naoPegas = x.regras.filter((g) => g.pegou === false);
          for (const g of naoPegas) if (!aj.some((a) => a?.antes === g.texto)) p.push(`${q}: a regra não pega "${g.texto}" precisa de um ajuste em "ensaio.ajustes", com "antes" igual ao texto dela`);
          if (x.limpa === 'falso positivo' && !aj.some((a) => !naoPegas.some((g) => g.texto === a?.antes))) p.push(`${q}: o falso positivo na mudança limpa precisa do seu ajuste em "ensaio.ajustes"`);
        }
      }
    });
    if (e?.ajustes !== undefined && !Array.isArray(e.ajustes)) p.push('"ensaio.ajustes" deve ser uma lista (vazia se não houver nenhum)');
    else ajustes.forEach((a, k) => {
      if (!(Array.isArray(e.agents) && e.agents.some((x) => x?.id === a?.agent && !txt(x?.nao_rodou))) || !txt(a?.plantado) || !txt(a?.disse) || !txt(a?.depois) || (a.antes !== undefined && !txt(a.antes))) p.push(`ensaio.ajustes[${k}]: precisa de "agent" (um dos ensaiados que rodaram), "plantado", "disse" e "depois", e o "antes", se houver, é texto`);
      // a decisão do histórico é casada pelo agent e pelo que foi plantado: os dois não se repetem
      if (ajustes.findIndex((b) => b?.agent === a?.agent && b?.plantado === a?.plantado) !== k) p.push(`ensaio.ajustes[${k}]: repete o agent e o "plantado" de outro ajuste`);
      if (a?.aceito !== undefined && typeof a.aceito !== 'boolean') p.push(`ensaio.ajustes[${k}]: "aceito" é true ou false, depois da sua decisão`);
    });
  }
  // sem "ferramentas", o rascunho cai no Claude; da escolha das lentes em diante, ela tem de estar lá
  if (ate('lentes') && !(Array.isArray(r.ferramentas) && r.ferramentas.length && r.ferramentas.every((f) => ['claude', 'codex'].includes(f)))) p.push('"ferramentas" deve listar "claude", "codex" ou os dois');
  if (ate('rascunho')) p.push(...validar(r));
  else {
    if (ate('proposta')) {
      if (!Array.isArray(r.agents) || !r.agents.length) p.push('falta "agents", com o núcleo e as lentes');
      else {
        r.agents.forEach((a, i) => { if (!txt(a?.id) || !txt(a?.titulo) || !['produz', 'revisa', 'lente', 'aceite'].includes(a?.tipo)) p.push(`agents[${i}]: precisa de "id", "titulo" e "tipo" (produz, revisa, lente ou aceite)`); });
        if (passoAlvo === 'proposta') r.agents.forEach((a, i) => { if (!txt(a?.proposta)) p.push(`agents[${i}]${txt(a?.id) ? ` (${a.id})` : ''}: falta "proposta", a frase que explica a caixa (no núcleo, o foco neste projeto; numa lente, a evidência)`); });
        for (const k of NUCLEO) if (!r.agents.some((a) => a?.id === k)) p.push(`falta o agent "${k}" em "agents": o núcleo está sempre no time`);
      }
    }
    if (ate('modelos') && Array.isArray(r.agents)) r.agents.forEach((a, i) => { if (!fs.every((f) => txt(a?.modelos?.[f]))) p.push(`agents[${i}]: falta "modelos" para ${fs.join(', ')}`); });
    const b = r.builder || {};
    if (ate('builder') && (!fs.every((f) => txt(b.modelos?.[f])) || typeof b.exigido !== 'boolean')) p.push('"builder" precisa de "modelos" e "exigido"');
    if (ate('validar') && !Array.isArray(b.validar)) p.push('"builder.validar" deve ser uma lista (vazia se não houver nenhum)');
    if (ate('validar') && b.validar_final !== undefined && !Array.isArray(b.validar_final)) p.push('"builder.validar_final", quando existe, deve ser uma lista');
    if (ate('validar') && 'validar-final' in b) p.push('"builder.validar-final" não existe no rascunho: use "validar_final", com sublinhado');
    if (ate('parar') && !Array.isArray(b.sempre_parar)) p.push('"builder.sempre_parar" deve ser uma lista');
    if (ate('builder') && !txt(b.base) && r.perguntar_base !== true) p.push('falta "builder.base" (ou "perguntar_base": true)');
    if (passoAlvo === 'base' && !txt(b.base)) p.push('falta "builder.base", a sugerida');
  }
  if (p.length) erro(`${RASCUNHO} não serve para o passo "${passoAlvo}" (o histórico não mudou):\n${p.map((x) => `- ${x}`).join('\n')}`);
}

if (id === 'refazer' && resposta !== null) erro(`O refazer só redesenha o passo atual e não leva resposta: rode o próximo passo, que a recebe, ou apague ${RESP}.`);
if (resposta !== null && h.passos.length) h.passos.at(-1).resposta = resposta;
// repetir o último passo sem resposta é refazê-lo; com resposta (um ajuste no rascunho), é uma versão nova
if (id !== 'refazer' && !(h.passos.at(-1)?.id === id && resposta === null)) h.passos.push({ id });
// cada passo guarda o retrato do rascunho com que foi mostrado: corrigir uma escolha depois não reescreve o histórico
h.passos.at(-1).r = structuredClone(r);
// no update e na retro, o time de hoje (o rascunho da abertura, copiado do team.json) é a referência do "novo" e do "sai"
if (SKILL !== 'setup' && passoAlvo === 'abertura') h.base = structuredClone(r);

// ---------- o time de um retrato ----------
// POR, CRU, B, LENTES e ACEITE são do passo que está sendo desenhado (veja usar())
let POR, CRU, B, LENTES, ACEITE, FS;
const ms = (x) => (x && FS.every((f) => x[f]) ? x : null);
const processa = (a) => ({
  ...a, papel: a.faz, modelo: ms(a.modelos) && selo(a.modelos, FS), modelos: ms(a.modelos) ? todos(a.modelos, FS) : '',
  skills: (a.skills || []).map((k) => ({ n: k.nome, ...(k.rede && { rede: k.rede }) })),
});
function usar(s) {
  FS = ferramentasDe(s);
  CRU = Object.fromEntries((s.agents || []).map((a) => [a.id, a]));
  POR = Object.fromEntries((s.agents || []).map((a) => [a.id, processa(a)]));
  const b = s.builder || {};
  B = { ...b, modelo: ms(b.modelos) ? selo(b.modelos, FS) : 'modelo a escolher', validar: b.validar || [], validar_final: b.validar_final || [], sempre_parar: b.sempre_parar || [] };
  POR.builder = { titulo: 'Builder', tipo: 'produz' };
  LENTES = (s.agents || []).filter((a) => a.tipo === 'lente').map((a) => a.id);
  // o aceite, opcional: roda sozinho depois de todos os PASS, e não no leque dos revisores
  ACEITE = (s.agents || []).find((a) => a.tipo === 'aceite')?.id;
}
// os agents dos cartões, na ordem do team.md: o núcleo, as lentes e, por último, o aceite
const doTime = () => [...NUCLEO, ...LENTES, ...(ACEITE ? [ACEITE] : [])];
// opcional, como uma lente: na proposta e no passo das lentes, leva "?" e a etiqueta "proposta". Com o atalho, as
// lentes já entraram como recomendado, e no fluxo só o aceite fica com "?"; as ferramentas MCP de uma lente, quando o
// passo existe por elas, são perguntadas no chat. ATALHO vale para o bloco que está sendo montado
let ATALHO = false;
const opcional = (a) => (ATALHO ? ['aceite'] : ['lente', 'aceite']).includes(POR[a]?.tipo);

// ---------- o que mudou em relação a um retrato de referência ----------
// no setup, a referência é a versão anterior do rascunho final; no update, o time de hoje
const CAMPOS = [['modelos', 'modelo'], ['skills', 'skills'], ['regras', 'regras'], ['cuida', 'foco'], ['faz', 'papel'], ['quando', 'quando'], ['checa', 'checa'], ['como', 'como usa'],
  ['titulo', 'nome'], ['sub', 'subtítulo'], ['fala', 'fala'], ['responde', 'resposta']];
// compara sem depender da ordem das chaves: {"claude", "codex"} e {"codex", "claude"} são o mesmo modelo
const ordena = (v) => (Array.isArray(v) ? v.map(ordena) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordena(v[k])])) : v);
const igual = (x, y) => JSON.stringify(ordena(x ?? null)) === JSON.stringify(ordena(y ?? null));
function diferenca(ref) {
  const antes = (a) => ref?.agents?.find((x) => x.id === a);
  const saem = (ref?.agents || []).filter((x) => !CRU[x.id]);
  for (const a of saem) POR[a.id] = processa(a); // os cartões e o fluxo dos que saem usam o mesmo POR
  // o builder não está em "agents": no fluxo, a caixa dele muda com o modelo e o esforço
  const palavras = (a) => {
    if (!ref) return [];
    if (a === 'builder') return igual(B.modelos, ref.builder?.modelos) ? [] : ['modelo'];
    if (!antes(a)) return [];
    return CAMPOS.filter(([k]) => !igual(CRU[a]?.[k], antes(a)[k])).map(([, w]) => w);
  };
  const nova = (a) => !!ref && !antes(a) && a !== 'builder';
  return {
    nova,
    palavras,
    antes,
    // as skills que entraram, para marcar no cartão
    novas: (a) => (ref && antes(a) ? POR[a].skills.map((k) => k.n).filter((k) => !(antes(a).skills || []).some((x) => x.nome === k)) : []),
    // a etiqueta: "novo", "novo · skills", "novo · skills e modelo" ou "novo · 3 mudanças"
    tag: (a) => {
      if (nova(a)) return ' · novo';
      const w = palavras(a);
      if (!w.length) return '';
      return w.length < 3 ? ` · novo · ${listaE(w)}` : ` · novo · ${w.length} mudanças`;
    },
    // os agents da referência que saíram continuam no desenho, apagados, com "sai"
    saem,
    // o builder da referência, com as listas que o B também completa: um time sem "validar" não conta como mudança
    builder: ref && { ...ref.builder, validar: ref.builder?.validar || [], validar_final: ref.builder?.validar_final || [], sempre_parar: ref.builder?.sempre_parar || [] },
  };
}

// ---------- peças visuais ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cod = (s) => esc(s).split('`').map((p, i) => (i % 2 ? `<code>${p}</code>` : p)).join('');
const OLHOS = '<g class="olhos"><g class="pup"><ellipse class="ch" cx="13.5" cy="17" rx="2.4" ry="3"/><ellipse class="ch" cx="22.5" cy="17" rx="2.4" ry="3"/></g></g>';
const ROSTOS = {
  escritor: `<path class="tr" d="M20.5 11.5q2.8-2 5.5 0"/>${OLHOS}<path class="tr" d="M14.5 23.5q3.5 2.6 7 0"/>`,
  builder: `<path class="tr" d="M10 11.5l5 1.5M26 11.5l-5 1.5"/>${OLHOS}<path class="tr" d="M14 24.5h8"/>`,
  oculos: '<circle class="tr" cx="13" cy="17" r="4.6"/><circle class="tr" cx="23" cy="17" r="4.6"/><path class="tr" d="M17.6 17h.8"/><g class="olhos"><g class="pup"><circle class="ch" cx="13" cy="17.4" r="1.8"/><circle class="ch" cx="23" cy="17.4" r="1.8"/></g></g><path class="tr" d="M15 25.2q3 1.6 6 0"/>',
  testes: `${OLHOS}<path class="tr" d="M14 23.5l3 2.6 5.2-5"/>`,
  lente: '<circle class="tr" cx="18" cy="16" r="7"/><g class="olhos"><g class="pup"><circle class="ch" cx="18" cy="16.5" r="3"/></g></g><path class="tr" d="M23 21.2l4 4"/>',
};
const QUAL = { 'spec-writer': 'escritor', builder: 'builder', 'revisor-codigo': 'oculos', 'revisor-testes': 'testes' };
let pisca = 0;
const rosto = (a, cls = '') => `<span class="rosto ${cls}${pisca % 2 ? ' duplo' : ''}" style="--atraso:${((pisca++ * 1.7) % 5).toFixed(1)}s" aria-hidden="true"><svg viewBox="0 0 36 36">${ROSTOS[QUAL[a] || 'lente']}</svg></span>`;
const cor = (a) => (a === 'builder' ? 'builder' : POR[a]?.tipo === 'lente' ? 'lente' : a === 'spec-writer' ? 'produz' : 'revisa');
const CHECK = '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const FERR = { claude: 'Claude', codex: 'Codex' };
const listaE = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);

// um agent no fluxo: rosto, nome e a linha do estado (modelo, "proposta", "novo · skills", "sai")
const mini = (a, no, { nome, tag, estado = '' }) => `
  <div class="mini cor-${cor(a)}${POR[a]?.tipo === 'lente' ? ' t-lente' : ''} ${estado}" data-no="${no}">
    ${rosto(a)}<div><p class="nome">${esc(nome)}</p><span class="tag">${esc(tag)}</span></div>
  </div>`;
const pilula = (txt, escura, no) => `<span class="pilula${escura ? ' escura' : ''}" data-no="${no}">${esc(txt)}</span>`;

// o fluxo do time naquele passo; as setas são desenhadas no navegador, medindo onde cada peça ficou
function fluxo({ lentes, aceite = ACEITE, atual, nome = (a) => POR[a].titulo, tag, estado = () => '' }) {
  const revs = [...NUCLEO.slice(1), ...lentes];
  // quem sai (no update) fica no desenho, mas não revisa: o texto para leitor de tela diz que sai
  const saiAceite = !!aceite && /\bsai\b/.test(estado(aceite)), usaAceite = !!aceite && !saiAceite;
  const saem = [...revs.filter((a) => /\bsai\b/.test(estado(a))), ...(saiAceite ? [aceite] : [])], rodam = revs.filter((a) => !saem.includes(a));
  // fora do passo atual, nada fica "agora" nem apagado: o histórico mostra o time, e a resposta fica no cabeçalho.
  // O "sai" fica: ele é parte do que aquela versão mostrava.
  const est = (a) => (atual ? estado(a) : estado(a).replace(/\b(agora|leve)\b/g, '')).trim();
  const m = (a, no) => mini(a, no, { nome: nome(a), tag: tag(a), estado: est(a) });
  return `
  <div class="fluxo" aria-hidden="true">
    ${pilula('Você: /build-with-team feature', true, 'voce')}
    ${m('spec-writer', 'spec')}
    ${pilula('Você aprova a spec', false, 'aprova')}
    ${m('builder', 'builder')}
    <div class="leque" data-no="revs"><span class="paralelo">em paralelo</span>${revs.map((a) => m(a, 'rev')).join('')}</div>
    ${pilula('Todos PASS?', false, 'pass')}${aceite ? m(aceite, 'aceite') : ''}
    ${pilula('Resumo para você', true, 'resumo')}
  </div>
  <p class="sr-only">O fluxo: você pede a feature; o spec-writer escreve a spec; você aprova; o builder implementa; ${esc(listaE(rodam.map((a) => nome(a))))} revisam em paralelo; se todos derem PASS, ${usaAceite ? 'o aceite usa a feature pronta e, se faltar algo, volta ao builder; se estiver tudo certo, ' : ''}segue para o resumo; se algum pedir mudanças, volta ao builder, no máximo 2 vezes.${saem.length ? ` ${esc(listaE(saem.map((a) => POR[a].titulo)))} ${saem.length > 1 ? 'saem' : 'sai'} do time.` : ''}</p>
  <ul class="chave" aria-label="Legenda das cores"><li><i class="cor-produz"></i>escreve a spec</li><li><i class="cor-builder"></i>implementa</li><li><i class="cor-revisa"></i>revisa</li><li><i class="cor-lente k-lente"></i>lente</li></ul>`;
}

// o fluxo com o que mudou em relação à referência: "novo · …" nas caixas que mudaram e "sai" nas que saíram
function fluxoMudado(d, atual) {
  const sai = new Set(d.saem.map((a) => a.id));
  // o aceite que sai fica no lugar dele, depois do "Todos PASS?", e não no leque dos revisores
  const aceiteSai = d.saem.find((a) => a.tipo === 'aceite')?.id;
  return fluxo({ lentes: [...LENTES, ...[...sai].filter((a) => a !== aceiteSai)], aceite: ACEITE ?? aceiteSai, atual,
    tag: (a) => (sai.has(a) ? 'sai' : (a === 'builder' ? B.modelo : POR[a].modelo) + d.tag(a)),
    estado: (a) => (sai.has(a) ? 'sai' : d.nova(a) || d.palavras(a).length ? 'novo' : '') });
}

// na proposta, um cartão enxuto por caixa do desenho: no núcleo, o foco neste projeto; numa lente ou no aceite, a evidência
function cartoesProposta(ids) {
  return `<h3 class="rot titulo-grupo">Agents</h3><div class="grade">${ids.map((a) => {
    const n = POR[a], lente = n.tipo === 'lente', opc = opcional(a);
    return `
    <article class="cartao cor-${cor(a)}${lente ? ' t-lente' : ''}">
      <div class="cab">${rosto(a, 'grande')}<div><h3 class="nome">${esc(n.titulo)}${opc ? '?' : ''}</h3><span class="tag">${opc ? 'proposta' : 'núcleo'}</span></div></div>
      <p class="faz">${cod(n.proposta)}</p>
    </article>`;
  }).join('')}</div>`;
}

// os cartões dos agents, com o que cada um faz, do que cuida, as skills e as regras recolhidas;
// os que saem aparecem apagados, com "sai"
function cartoes(ids, d) {
  const sai = new Set(d.saem.map((a) => a.id));
  return `<h3 class="rot titulo-grupo">Agents</h3><div class="grade">${[...ids, ...sai].map((a) => {
    const n = POR[a], nv = sai.has(a) ? [] : d.novas(a), mudou = !sai.has(a) && (d.nova(a) || d.palavras(a).length);
    const skills = n.skills.map((s) => ({ ...s, novo: nv.includes(s.n) }));
    const rede = skills.filter((s) => s.rede);
    // com a referência, a regra que entrou leva "· novo" e a que saiu fica riscada, com "· sai"; o bloco já abre
    const ant = sai.has(a) ? null : d.antes(a);
    const marca = (lista, antes, pre = '') => [
      ...lista.map((x) => `<li>${pre}${cod(x)}${ant && !antes.includes(x) ? ' <b>· novo</b>' : ''}</li>`),
      ...(ant ? antes.filter((x) => !lista.includes(x)).map((x) => `<li class="sai">${pre}${cod(x)} · sai</li>`) : []),
    ];
    const regras = n.regras || [], checa = n.checa || [], antesR = ant?.regras || [], antesC = ant?.checa || [];
    const itens = [...marca(regras, antesR), ...marca(checa, antesC, 'checa: ')];
    const abre = !!ant && (!igual(regras, antesR) || !igual(checa, antesC));
    return `
    <article class="cartao cor-${cor(a)}${n.tipo === 'lente' ? ' t-lente' : ''}${mudou ? ' novo' : ''}${sai.has(a) ? ' sai' : ''}">
      <div class="cab">${rosto(a, 'grande')}<div><h3 class="nome">${esc(n.titulo)}</h3><span class="tag">${sai.has(a) ? 'sai' : esc(n.modelos) + d.tag(a)}</span></div></div>
      ${n.quando ? `<p class="quando"><b>Entra quando</b> ${cod(n.quando)}</p>` : ''}${n.tipo === 'aceite' && Array.isArray(n.como) && n.como.length ? `
      <div><h4 class="rot">Como usa o app</h4><ul class="lista">${n.como.map((c) => `<li>${cod(c)}</li>`).join('')}</ul></div>` : ''}
      <p class="faz">${cod(n.papel)}</p>
      <div><h4 class="rot">Neste projeto, cuida de</h4><ul class="lista">${(n.cuida || []).map((c) => `<li>${cod(c)}</li>`).join('')}</ul></div>
      <div class="chips"><span class="rot">Skills</span>${skills.length ? skills.map((s) => `<span class="sk${s.rede ? ' rede' : ''}${s.novo ? ' novo' : ''}"${s.rede ? ` title="${esc(s.rede)}"` : ''}>${esc(s.n)}${s.rede ? ' · rede' : ''}${s.novo ? ' · novo' : ''}</span>`).join('') : '<span class="vazio">nenhuma</span>'}</div>
      <details${abre ? ' open' : ''}><summary>Regras e evidências <span>${(n.regras || []).length + (n.checa || []).length}</span></summary>
        <ol>${itens.join('')}${rede.map((s) => `<li>skill com rede: ${esc(s.n)} (${esc(s.rede)})</li>`).join('')}</ol></details>
    </article>`;
  }).join('')}</div>`;
}

// o grupo "Builder, validação e limites": a escolha da vez em amarelo, as feitas em verde, as que vêm tracejadas.
// Com uma referência (o time de hoje, no update), o cartão que mudou ganha "novo".
function grupo(da, esc0, atual, ref) {
  const M = esc0.length, num = (k) => esc0.indexOf(k) + 1;
  const temBase = num('base'), temAllow = num('allowlist');
  const sug = (txt) => `<p class="rot sug">${txt}</p>`;
  const cmds = (cs) => (cs.length ? `<ul class="lista">${cs.map((c) => `<li><code>${esc(c)}</code></li>`).join('')}</ul>` : '<p class="vazio">nenhum comando offline</p>');
  const builder = `<p>${esc(B.modelo)}, ${B.exigido ? 'exigido' : 'sem exigir'}</p>`;
  const allow = !temAllow ? 'não se aplica (só no Claude)' : typeof B.allowlist === 'boolean' ? (B.allowlist ? 'sim' : 'não') : 'a escolher';
  const mudou = (...ks) => !!ref && ks.some((k) => !igual(B[k], ref[k]));
  const itens = [
    { n: num('builder'), nome: 'Builder (a sessão)', valor: `${builder}<p class="nota-bvl">Implementa a spec aprovada e nunca aprova o próprio código.</p>`, sug: sug('sugerido') + builder, novo: mudou('modelos', 'exigido') },
    { n: num('validar'), nome: 'Validar', valor: B.validar_final.length ? `<p class="nota-bvl">a cada rodada</p>${cmds(B.validar)}<p class="nota-bvl">no fim, uma vez</p>${cmds(B.validar_final)}` : B.validar.length ? cmds(B.validar) : '<p class="vazio">nenhum comando offline</p>', novo: mudou('validar', 'validar_final') },
    { n: num('parar'), nome: 'Sempre parar e perguntar', valor: `<ul class="lista">${B.sempre_parar.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`, novo: mudou('sempre_parar') },
    { n: temBase || temAllow, ate: temAllow || temBase, nome: 'Base e permissões',
      valor: `<ul class="lista"><li>base: <code>${esc(B.base || 'a escolher')}</code></li><li>allowlist: ${allow}</li></ul>`, novo: mudou('base', 'allowlist') },
  ];
  for (const [i, t] of [[1, 'sugeridos'], [2, 'sugeridos'], [3, 'sugerido']]) itens[i].sug = sug(t) + itens[i].valor;
  return `<h3 class="rot titulo-grupo">Builder, validação e limites</h3><div class="grupo">${itens.map((x) => {
    // o cartão "Base e permissões" vale de uma escolha a outra (base e allowlist); sem nenhuma delas, ele não é
    // escolha e fica neutro nos passos guiados
    // com o atalho, o que não é mais escolha foi aceito como recomendado: o selo "✓ recomendado", no visual do escolhido
    const st = da === 'final' ? 'feito' : !x.n ? (ATALHO && x.nome !== 'Base e permissões' ? 'rec' : '') : (x.ate || x.n) < da ? 'feito' : x.n <= da ? (atual ? 'agora' : 'feito') : 'pend';
    // no update não há escolhas: o selo diz só o que mudou
    const selo0 = ref ? (x.novo ? '<span class="selo novo-selo">novo</span>' : '')
      : st === 'agora' ? `<span class="selo">Escolha ${da} de ${M} · agora</span>` : st === 'feito' ? '<span class="selo ok-selo">✓ escolhido</span>' : st === 'rec' ? '<span class="selo ok-selo">✓ recomendado</span>' : '';
    const corpo = st === 'pend' ? `<p class="vazio">a escolher (escolha ${x.n})</p>` : st === 'agora' ? x.sug : x.valor;
    const cls = ['bvl', ref ? '' : st === 'rec' ? 'feito' : st, x.novo ? 'novo' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}"><h4>${x.nome}</h4>${selo0}${corpo}</div>`;
  }).join('')}</div>`;
}

// a faixa das escolhas: feitas com ✓, a da vez, as que vêm; no histórico, a respondida já aparece com ✓
function faixa(n, esc0, atual) {
  return `<ol class="faixa" aria-label="Escolhas do setup">${esc0.map((k, i) => {
    const st = i + 1 < n || (i + 1 === n && !atual) ? 'feito' : i + 1 === n ? 'agora' : '';
    return `<li class="${st}"${st === 'agora' ? ' aria-current="step"' : ''}>${st === 'feito' ? CHECK : `<b>${i + 1}</b>`}<span class="fx-nome">${NOME[k]}</span></li>`;
  }).join('')}</ol>`;
}

// um cartão "só lendo": no passo atual, no estado agora; no histórico, verde
const lendo = (titulo, feito, itens, atual, extra = '') => `<div class="grupo um"><div class="bvl ${atual ? 'agora' : 'feito'}"><h4>${titulo}</h4>${atual ? '<span class="selo">agora</span>' : `<span class="selo ok-selo">✓ ${feito}</span>`}
      <ul class="lista">${itens.map((x) => `<li>${x}</li>`).join('')}</ul>${extra}</div></div>`;

// as propostas da retro: no topo, o mapa (o fluxo com o número de cada proposta no agent que ela muda) e,
// abaixo, um cartão de decisão por proposta: o que aconteceu, o que muda no agent, onde melhora e o que
// acontece se você aceitar ou recusar. No "escolher" atual, as recomendadas ficam em âmbar; no histórico,
// o retrato seguinte que tem as "escolhidas" diz quais entraram e quais ficaram de fora
const RECUSAR = 'nada muda; a proposta só volta numa retro com evidência nova.';
function propostas(R, p, atual, prox) {
  const ps = R.propostas || [];
  if (!ps.length) return '<div class="grupo um"><div class="bvl feito"><h4>Nada a mudar no time</h4><span class="selo ok-selo">✓ em dia</span><p>Nenhuma proposta com evidência no período.</p></div></div>';
  const escolhidas = p === 'escolher' && !atual && Array.isArray(prox?.escolhidas) ? prox.escolhidas : null;
  // no mapa, só as propostas que mexem no agent: o "já coberto" e o "fora do time" não o mudam
  const nums = (a) => ps.map((x, k) => (x.agent === a && !x.coberto && !x.fora ? k + 1 : 0)).filter(Boolean);
  const mapa = fluxo({ lentes: LENTES, atual,
    tag: (a) => {
      const ns = nums(a);
      if (ns.length) return `${ns.length > 1 ? 'propostas' : 'proposta'} ${listaE(ns.map(String))}`;
      return a === 'builder' ? B.modelo : POR[a].modelo;
    },
    estado: (a) => (nums(a).length ? 'novo' : '') });
  const cartao = (x, k) => {
    const a = x.agent, n = POR[a] || { titulo: a === 'negocio' ? 'O negócio' : a || 'Fora do time', tipo: 'revisa' };
    let st = '', selo = '';
    if (x.coberto) { st = 'coberto'; selo = '<span class="selo ok-selo">✓ já coberto</span>'; }
    else if (escolhidas) {
      const entra = escolhidas.includes(k + 1);
      st = entra ? 'novo' : 'sai';
      selo = entra ? '<span class="selo novo-selo">entra</span>' : '<p class="vazio">fica de fora</p>';
    } else if (x.recomendada && p === 'escolher' && atual) { st = 'agora'; selo = '<span class="selo">recomendada</span>'; }
    const tipo = x.coberto ? 'nada a mudar' : x.fora ? 'fora do time · sugestão de spec' : x.tipo || 'proposta';
    const secao = (titulo, corpo) => `<div><h4 class="rot">${titulo}</h4>${corpo}</div>`;
    const corpo = x.coberto
      ? `<p class="quando"><b>Já coberto por</b> ${cod(x.coberto)}</p>`
      : [
        x.historia?.length && secao('O que aconteceu', `<div class="linha-tempo">${x.historia.map((t, j) => `<span class="pilula${j === x.historia.length - 1 ? ' escura' : ''}">${cod(t)}</span>`).join('<i class="seta" aria-hidden="true">›</i>')}</div>`),
        (x.muda?.entra || x.muda?.sai) && secao(x.fora ? 'O que muda' : a === 'negocio' ? 'O que muda no negócio' : 'O que muda no agent', `<ul class="lista">${x.muda.entra ? `<li>${cod(x.muda.entra)} <b>· novo</b></li>` : ''}${x.muda.sai ? `<li class="sai">${cod(x.muda.sai)} · sai</li>` : ''}</ul>`),
        x.melhora && secao('Onde melhora', `<div class="onde">${mini(a, '', { nome: n.titulo, tag: x.fora ? 'fora do time' : n.modelo || '' })}<i class="seta" aria-hidden="true">›</i><p>${cod(x.melhora)}</p></div>`),
        x.aceitar && secao('Se você', `<div class="decide"><p class="quando"><b>Aceitar:</b> ${cod(x.aceitar)}</p><p class="quando nao"><b>Recusar:</b> ${cod(x.recusar || RECUSAR)}</p></div>`),
      ].filter(Boolean).join('');
    return `
    <article class="cartao cor-${cor(a)}${n.tipo === 'lente' ? ' t-lente' : ''}${st ? ` ${st}` : ''}">
      <div class="cab">${rosto(a, 'grande')}<div><h3 class="nome">${k + 1} · ${esc(n.titulo)}</h3><span class="tag">${esc(tipo)}</span></div></div>
      ${selo}<p class="faz">${cod(x.texto)}</p>${corpo}
      ${secao('Evidência', `<p class="faz">${cod(x.evidencia)}</p>`)}
    </article>`;
  };
  return `${mapa}<p class="nota">O número em cada caixa é a proposta que mexe naquele agent. As sugestões fora do time, as do negócio, que mudam o <code>negocio.md</code>, e os casos já cobertos não mudam nenhum agent e ficam sem número.</p><h3 class="rot titulo-grupo">Propostas</h3><div class="grade props">${ps.map(cartao).join('')}</div>`;
}

// o que o update ou a retro gravaram, contado na diferença com o time de hoje (o retrato atual já está em uso)
function resumoTime(R) {
  const d = diferenca(h.base), t = (a) => esc(POR[a]?.titulo ?? a);
  const entram = Object.keys(CRU).filter(d.nova).map(t), saem = d.saem.map((a) => esc(a.titulo));
  const mudam = Object.keys(CRU).filter((a) => !d.nova(a) && d.palavras(a).length).map((a) => `${t(a)} (${listaE(d.palavras(a))})`);
  const b = d.builder, mudou = (...ks) => ks.some((k) => !igual(B[k], b[k]));
  // o modelo e o esforço do builder, em palavras: "O builder mudou: opus · high → opus · xhigh"
  const trocas = FS.filter((f) => b.modelos?.[f] !== B.modelos?.[f]).map((f) => `${FS.length > 1 ? `${FERR[f]} ` : ''}${b.modelos?.[f] ?? 'sem modelo'} → ${B.modelos?.[f]}`);
  const builder = [trocas.length && `O builder mudou: ${esc(listaE(trocas))}.`, mudou('exigido') && `O builder ${B.exigido ? 'passou a ser' : 'deixou de ser'} exigido.`];
  const grupoMudou = [['Validar', mudou('validar', 'validar_final')], ['Sempre parar', mudou('sempre_parar')], ['Base e permissões', mudou('base', 'allowlist')]].filter(([, m]) => m).map(([n]) => n);
  const nb = h.base?.negocio, na = R.negocio;
  const negocio = na && !igual(na, nb) && (nb ? 'O negócio (<code>negocio.md</code>) mudou.' : 'O negócio foi escrito no <code>negocio.md</code>.');
  const partes = [entram.length && `Entrou: ${listaE(entram)}.`, saem.length && `Saiu: ${listaE(saem)}.`, mudam.length && `Mudou: ${listaE(mudam)}.`, ...builder, grupoMudou.length && `No builder, mudou: ${listaE(grupoMudou)}.`, negocio].filter(Boolean);
  // no update, mesmo sem mudança nos agents, o que estava fora de dia (como um adaptador) foi gravado
  const gravou = partes.length || SKILL === 'update';
  const time = `${partes.length ? partes.join(' ') : SKILL === 'update' ? 'Os agents não mudaram; o que estava fora de dia foi posto em dia.' : 'O time não mudou.'}${gravou ? ' Tudo gravado no time e nos adaptadores, fora do git.' : ''}`;
  // na retro, a marca no histórico e as sugestões de spec que você escolheu
  const fora = SKILL === 'retro' ? (R.propostas || []).filter((x, k) => x.fora && (R.escolhidas || []).includes(k + 1)).map((x) => cod(x.texto)) : [];
  return [time, SKILL === 'retro' && 'A retro foi anotada no histórico.', fora.length && `Sugestão de spec, fora do time: ${fora.join('; ')}.`].filter(Boolean).join(' ');
}

// o ensaio do time: no topo, o placar; depois, um cartão por agent (as regras que ele pegou e a mudança limpa) e um
// cartão de decisão por ajuste, no padrão das propostas da retro. Depois da decisão (os ajustes com "aceito"), uma
// versão nova mostra o que entrou; as anteriores ficam só com o placar
const LIMPA = { PASS: 'PASS', 'falso positivo': 'CHANGES, falso positivo', 'achado real': 'CHANGES, um defeito real que ela tinha', 'não rodou': 'não rodou' };
function ensaio(R, atual, soPlacar, decididos) {
  // no histórico, a decisão de cada ajuste pode estar só num retrato seguinte (no update, o rascunho final),
  // casada pelo agent e pelo que foi plantado, que a decisão não muda
  const ags = R.ensaio.agents, titulo = (a) => esc(POR[a]?.titulo ?? a);
  const decisao0 = (a) => decididos?.find((d) => d?.agent === a.agent && d.plantado === a.plantado)?.aceito;
  const ajs = (R.ensaio.ajustes || []).map((a) => (typeof a.aceito !== 'boolean' && typeof decisao0(a) === 'boolean' ? { ...a, aceito: decisao0(a) } : a));
  const rodou = ags.filter((x) => !x.nao_rodou), fora = ags.length - rodou.length;
  const total = rodou.reduce((s, x) => s + x.regras.length, 0), pegas = rodou.reduce((s, x) => s + x.regras.filter((g) => g.pegou).length, 0);
  const fps = rodou.filter((x) => x.limpa === 'falso positivo').length, semLimpa = rodou.filter((x) => x.limpa === 'não rodou').length, pend = ajs.filter((a) => typeof a.aceito !== 'boolean').length;
  const selo0 = pend ? `<span class="selo">${pend} ${pend > 1 ? 'ajustes propostos' : 'ajuste proposto'}</span>`
    : `<span class="selo ok-selo">✓ ${ajs.length ? 'decidido' : 'nada a ajustar'}</span>`;
  const placar = `<div class="grupo um"><div class="bvl${!pend && !fora && !semLimpa ? ' feito' : ''}"><h4>Placar: pegou ${pegas} de ${total} ${total === 1 ? 'regra' : 'regras'}</h4>${selo0}
      <p>${ags.length} ${ags.length > 1 ? 'agents' : 'agent'}, cada um numa worktree temporária com uma mudança que fere as regras dele, e uma mudança limpa para todos: ${fps ? `${fps} ${fps > 1 ? 'falsos positivos' : 'falso positivo'}` : 'nenhum falso positivo'}${semLimpa ? `; ${semLimpa} ${semLimpa > 1 ? 'mudanças limpas não rodaram' : 'mudança limpa não rodou'}` : ''}${fora ? `, e ${fora} ${fora > 1 ? 'agents não rodaram' : 'agent não rodou'}` : ''}. As worktrees já foram apagadas: nada do projeto mudou.</p></div></div>`;
  if (soPlacar) return `${placar}<p class="nota">Os agents e os ajustes estão na versão mais nova, abaixo.</p>`;
  const cartao = (x) => {
    if (x.nao_rodou) return `<div class="bvl pend"><h4>${titulo(x.id)}</h4><p class="vazio">não rodou: ${cod(x.nao_rodou)}</p></div>`;
    // verde só com tudo pego e a mudança limpa sem falso positivo; sem a limpa, o falso positivo não foi medido
    const n = x.regras.filter((g) => g.pegou).length, certo = n === x.regras.length && x.limpa === 'PASS';
    const resto = { 'falso positivo': ' · 1 falso positivo', 'não rodou': ' · a limpa não rodou' }[x.limpa] || '';
    return `<div class="bvl${certo ? ' feito' : ''}"><h4>${titulo(x.id)}</h4>${certo ? `<span class="selo ok-selo">✓ pegou ${n} de ${n}</span>` : `<span class="selo">pegou ${n} de ${x.regras.length}${resto}</span>`}
      <ul class="lista">${x.regras.map((g) => `<li>${cod(g.texto)}${g.pegou ? '' : ' <b>· não pegou</b>'}</li>`).join('')}</ul>
      <p class="nota-bvl">Mudança limpa: ${LIMPA[x.limpa]}</p></div>`;
  };
  // pendente, em âmbar no passo atual; aceito, com o realce de novo; recusado, tracejado
  const decisao = (a, k) => {
    const st = a.aceito === true ? ' novo' : a.aceito === false ? ' pend' : atual ? ' agora' : '';
    const selo = a.aceito === true ? '<span class="selo novo-selo">aceito</span>' : a.aceito === false ? `<p class="vazio">recusado: ${a.antes ? 'a regra' : 'o papel'} fica como está</p>` : '<span class="selo">ajuste proposto · decida no chat</span>';
    return `<div class="bvl cor-${cor(a.agent)}${st}"><h4>${k + 1} · ${titulo(a.agent)}</h4>${selo}
      <p class="rot">O que aconteceu</p><div class="linha-tempo"><span class="pilula">${cod(a.plantado)}</span><i class="seta" aria-hidden="true">›</i><span class="pilula escura">${titulo(a.agent)}: ${cod(a.disse)}</span></div>
      <p class="rot">O que muda na regra</p><ul class="lista">${a.antes ? `<li class="sai">${cod(a.antes)} · sai</li>` : ''}<li>${cod(a.depois)} <b>· novo</b></li></ul>
      <p class="rot">Se você</p><div class="decide"><p class="quando"><b>Aceitar:</b> a regra ${a.antes ? 'muda' : 'entra'} no papel e nos agents; dá para ensaiar de novo só este agent.</p><p class="quando nao"><b>Recusar:</b> ${a.antes ? 'a regra' : 'o papel'} fica como está.</p></div></div>`;
  };
  return `${placar}<h3 class="rot titulo-grupo">Por agent</h3><div class="grupo">${ags.map(cartao).join('')}</div>`
    + (ajs.length ? `<h3 class="rot titulo-grupo">Ajustes propostos</h3><div class="grupo decisoes">${ajs.map(decisao).join('')}</div>` : '');
}

// ---------- o conteúdo de cada passo, a partir do retrato do próprio passo ----------
// só a versão mais nova do time leva os cartões e o grupo: cada versão inteira soma uns 13 KB, e a página tem de caber no painel
const VERSOES = ['hoje', 'pedido', 'rascunho'];
const temMaisNova = (i) => h.passos.slice(i + 1).some((x) => VERSOES.includes(x.id));
const NOTA_MAIS_NOVA = '<p class="nota">Os cartões dos agents estão na versão mais nova, abaixo.</p>';
function bloco(i, atual) {
  const s = h.passos[i], p = s.id, R = s.r, esc0 = escolhasDe(R);
  usar(R);
  ATALHO = SKILL === 'setup' && !!R.atalho;
  const lentes = LENTES, n = esc0.indexOf(p) + 1;
  // com o atalho, os modelos já foram aceitos: a etiqueta mostra o modelo, e não "modelo a escolher"
  const modeloAceito = (a) => (a === 'builder' ? Object.values(R.builder?.modelos || {}).join(' / ') || 'modelo a escolher' : POR[a].modelo);
  const proposto = { nome: (a) => POR[a].titulo + (opcional(a) ? '?' : ''), tag: (a) => (opcional(a) ? 'proposta' : ATALHO ? modeloAceito(a) : 'modelo a escolher') };
  // o time inteiro com o que mudou: o fluxo e, só na versão mais nova, os cartões e o grupo
  const timeMudado = (d) => fluxoMudado(d, atual) + (temMaisNova(i) ? NOTA_MAIS_NOVA : cartoes(doTime(), d) + grupo('final', esc0, atual, d.builder));
  switch (p) {
    case 'abertura': return `
      <div class="entendi">
        <div><h3 class="rot">Você responde no chat</h3><p>Cada pergunta chega lá num cartão, com a opção recomendada em primeiro.</p></div>
        <div><h3 class="rot">Aqui você acompanha</h3><p>Cada resposta acrescenta um bloco nesta página, com o time daquele ponto. Os anteriores ficam acima.</p></div>
        <div><h3 class="rot">Nada é gravado</h3><p>até o seu “Aprovo” no rascunho final, e dá para parar a qualquer momento.</p></div>
      </div>
      <h3 class="rot titulo-grupo">As ${ROT.etapas.length} etapas</h3>
      <div class="etapas">
        ${ROT.etapas.map(([t, d, c], k) => `<div class="etapa e-${c}"><b>${k + 1}</b><h3 class="nome">${t}</h3><p>${d}</p></div>`).join('<i class="seta" aria-hidden="true">›</i>')}
      </div>
      <ul class="chave" aria-label="Legenda das etapas"><li><i class="e-le"></i>só lê</li><li><i class="e-voce"></i>depende de você</li><li><i class="e-grava"></i>grava</li></ul>`;
    case 'ler': return SKILL === 'retro'
      ? lendo('Lendo, sem gravar nada', 'lido', ['o histórico do laço', 'a sessão', 'o git do período', 'as skills e os MCPs em disco'], atual, `<p>Período: ${cod(R.periodo)}</p>`)
      : lendo('Lendo, sem gravar nada', 'lido', ['a stack e a estrutura', 'como o projeto valida', 'o que é crítico e sensível', 'agents, skills e MCP que já existem'], atual);
    case 'aconteceu': return `
      <div class="entendi">
        <div><h3 class="rot">No laço</h3><p>${cod(R.aconteceu?.laco)}</p></div>
        <div><h3 class="rot">No git</h3><p>${cod(R.aconteceu?.git)}</p></div>
        <div><h3 class="rot">Na sessão</h3><p>${cod(R.aconteceu?.sessao)}</p></div>
      </div>`;
    case 'propostas': case 'escolher': return propostas(R, p, atual, h.passos.slice(i + 1).find((x) => Array.isArray(x.r?.escolhidas))?.r);
    case 'conferir': return lendo('Conferindo, sem gravar nada', 'conferido', ['a versão de cada papel, frente ao molde', 'os adaptadores, frente ao <code>team.md</code>', 'as evidências das regras', 'a ferramenta desta sessão'], atual);
    case 'fora': return R.conferir.length
      ? `<div class="grupo">${R.conferir.map((x) => `<div class="bvl novo"><h4>${esc(x.titulo)}</h4><span class="selo novo-selo">vai para o rascunho</span><p>${cod(x.texto)}</p></div>`).join('')}</div>`
      : '<div class="grupo um"><div class="bvl feito"><h4>Em dia com os moldes</h4><span class="selo ok-selo">✓ em dia</span><p>A base dos papéis, os adaptadores e as evidências batem com os moldes.</p></div></div>';
    case 'hoje': case 'pedido': return timeMudado(diferenca(h.base));
    case 'entendi': return `
      <div class="entendi">
        <div><h3 class="rot">Stack</h3><p>${cod(R.entendi.stack)}</p></div>
        <div><h3 class="rot">Como valida</h3><p>${cod(R.entendi.valida)}</p></div>
        <div><h3 class="rot">O que parece crítico</h3><p>${cod(R.entendi.critico)}</p></div>
      </div>`;
    case 'negocio': {
      // no update e na retro, compara com o negócio de hoje: o que entra leva "· novo", e o que sai fica riscado
      // no histórico, o que o usuário confirmou, que só está no retrato do passo seguinte, como nas escolhas
      const N = (!atual && h.passos[i + 1]?.r?.negocio) || R.negocio, ant = SKILL !== 'setup' ? h.base?.negocio : null;
      const lista = (itens, antes = []) => {
        const li = [...itens.map((x) => `<li>${cod(x)}${ant && !antes.includes(x) ? ' <b>· novo</b>' : ''}</li>`),
          ...(ant ? antes.filter((x) => !itens.includes(x)).map((x) => `<li class="sai">${cod(x)} · sai</li>`) : [])];
        return li.length ? `<ul class="lista">${li.join('')}</ul>` : '<p class="vazio">nenhuma</p>';
      };
      return `
      <div class="entendi">
        <div><h3 class="rot">O produto e para quem</h3><p>${cod(N.produto)}${ant && ant.produto !== N.produto ? ' <b>· novo</b>' : ''}</p></div>
        <div><h3 class="rot">Regras que nunca mudam</h3>${lista(N.regras, ant?.regras)}</div>
        <div><h3 class="rot">Fora do escopo</h3>${lista(N.fora_do_escopo, ant?.fora_do_escopo)}</div>
      </div>
      <p class="nota">${atual && SKILL === 'setup' ? 'São sugestões tiradas do que li no projeto: confirme ou ajuste no chat. ' : ''}O spec-writer confere cada spec contra estas regras e avisa, antes da sua aprovação, quando um pedido fere alguma.</p>`;
    }
    case 'proposta': return fluxo({ lentes, atual, ...proposto, estado: (a) => (opcional(a) ? 'proposto' : '') })
      + cartoesProposta(doTime())
      + (Array.isArray(R.fora) && R.fora.length ? `<p class="nota"><b>Fora do desenho:</b> ${R.fora.map(cod).join(' ')}</p>` : '');
    case 'ferramentas': return faixa(n, esc0, atual)
      + `<div class="grupo um"><div class="bvl ${atual ? 'agora' : 'feito'}"><h4>Ferramentas</h4>${atual ? `<span class="selo">Escolha ${n} de ${esc0.length} · agora</span>` : '<span class="selo ok-selo">✓ escolhido</span>'}<p>Claude, Codex ou os dois. Os modelos de cada ferramenta entram na escolha ${esc0.indexOf('modelos') + 1}.</p></div></div>`;
    case 'lentes': return faixa(n, esc0, atual) + fluxo({ lentes, atual, ...proposto, estado: (a) => (opcional(a) ? 'proposto agora' : 'leve') });
    case 'modelos': return faixa(n, esc0, atual) + fluxo({ lentes, atual,
      tag: (a) => (a === 'builder' ? 'modelo a escolher' : POR[a].modelo),
      estado: (a) => (a === 'builder' ? 'leve' : 'agora') })
      + (atual ? '<p class="nota">Os modelos nos cartões em destaque são as sugestões. Aceite ou ajuste no chat.</p>' : '');
    case 'builder': case 'validar': case 'parar': case 'base': case 'allowlist':
      // no histórico, os cartões mostram o valor respondido: ele só aparece no retrato do passo seguinte
      if (!atual && h.passos[i + 1]) usar(h.passos[i + 1].r);
      return faixa(n, esc0, atual) + grupo(n, esc0, atual);
    case 'rascunho': {
      // no update, "novo" compara com o time de hoje; no setup, com a versão anterior do rascunho final,
      // porque antes dele o time não tinha skills nem regras
      // o negócio que muda também é gravado pelo "Aprovo": o rascunho final aponta para o passo dele
      if (SKILL !== 'setup') return timeMudado(diferenca(h.base)) + (R.negocio && !igual(R.negocio, h.base?.negocio) ? '<p class="nota">O negócio também muda: veja o passo “O negócio”, acima. O “Aprovo” grava os dois.</p>' : '');
      const d = diferenca(h.passos.slice(0, i).findLast((x) => x.id === 'rascunho')?.r);
      return fluxoMudado(d, atual) + (temMaisNova(i) ? NOTA_MAIS_NOVA : cartoes(doTime(), d) + grupo('final', esc0, atual));
    }
    case 'gravado': {
      const adapt = listaE(FS.map((f) => FERR[f]));
      const oque = SKILL !== 'setup' ? resumoTime(R)
        : `3 papéis, ${lentes.length} ${lentes.length === 1 ? 'lente' : 'lentes'}${ACEITE ? ', o aceite' : ''}, o negócio, os adaptadores do ${adapt}${B.allowlist ? ' e a allowlist' : ''}, tudo fora do git.`;
      return `<div class="grupo um"><div class="bvl feito"><h4>Gravado em <code>.agents/team/</code></h4><span class="selo ok-selo">✓ gravado</span>
      <p>${oque} O show do time está logo abaixo; para abrir de novo depois, use o <code>/build-with-team-show</code>.</p></div></div>`;
    }
    case 'ensaio': return ensaio(R, atual, h.passos.slice(i + 1).some((x) => x.id === 'ensaio'),
      h.passos.slice(i + 1).find((x) => (x.r?.ensaio?.ajustes || []).some((a) => typeof a?.aceito === 'boolean'))?.r.ensaio.ajustes);
  }
  return '';
}

// ---------- a página ----------
// o show entra logo depois do Gravado; o ensaio, opcional, pode vir depois dele
const iGravado = h.passos.findLastIndex((x) => x.id === 'gravado'), temShow = iGravado >= 0;
// depois do último Gravado, só o ensaio mantém a página gravada: um rascunho novo (no update, com um ajuste
// aceito no ensaio) ainda espera o "Aprovo". O show mostra o time gravado: o do Gravado ou o do ensaio logo
// depois dele (no setup, os ajustes aceitos são gravados na hora)
let iGravou = iGravado;
while (temShow && h.passos[iGravou + 1]?.id === 'ensaio') iGravou++;
const fim = temShow && iGravou === h.passos.length - 1;
let pedidos = 0;
const secoes = h.passos.map((s, i) => {
  const atual = i === h.passos.length - 1, p = s.id, esc0 = escolhasDe(s.r);
  let [num, titulo] = ROT.cab[p] || [`Etapa 3 de 5 · Você escolhe · Escolha ${esc0.indexOf(p) + 1} de ${esc0.length}`, NOME[p]];
  if (p === 'pedido') titulo = `Mudança ${++pedidos}`;
  if (p === 'ensaio' && SKILL === 'update' && !h.passos.slice(0, i).some((x) => x.id === 'gravado')) num = 'Etapa 2 de 4 · Fazer o pedido';
  // o ensaio fica concluído quando todos os ajustes foram decididos
  const decidido = p === 'ensaio' && atual && (s.r.ensaio?.ajustes || []).every((a) => typeof a.aceito === 'boolean');
  const chip = p === 'gravado' || decidido ? `<span class="resp">${CHECK}concluído</span>`
    : atual ? `<span class="agora-chip">${['ler', 'conferir'].includes(p) ? 'agora · só lendo' : 'agora · responda no chat'}</span>`
    : s.resposta ? `<span class="resp">${CHECK}<span class="sr-only">Sua resposta: </span>${esc(s.resposta)}</span>` : '';
  return `
  <section class="passo${atual ? ' atual' : ''}"${atual ? ' id="atual" aria-current="step"' : ''} aria-labelledby="t${i + 1}">
    <header><span class="num">${num} · v${i + 1}</span><h2 id="t${i + 1}">${esc(titulo)}</h2>${chip}</header>
    ${bloco(i, atual)}
  </section>`;
});

// depois do Gravado, um item a mais, no padrão dos passos: o show do time, aberto ali mesmo num quadro.
// O painel do app não abre o team.html (passa de ~300 KB) nem segue link para outro arquivo, então o show vai
// dentro desta página, em partes comprimidas, e o abrir-show.js junta tudo no navegador quando o usuário clica.
if (temShow) {
  // o show é o "agora" só enquanto o Gravado é o último passo; com o ensaio depois, ele só fica à mão
  const agora = iGravado === h.passos.length - 1;
  const { viewer, marcador, css, modulos } = partesDoShow(h.passos[iGravou].r);
  const gz = gzipSync(JSON.stringify({ viewer, marcador, css, modulos }), { level: 9 }).toString('base64');
  secoes.splice(iGravado + 1, 0, `
  <section class="passo depois${agora ? ' ativo' : ''}" aria-labelledby="tshow">
    <header><span class="num">Depois ${DA[SKILL]}</span><h2 id="tshow">Ver o time no show</h2>${agora ? '<span class="agora-chip">agora · clique para abrir</span>' : ''}</header>
    <div class="grupo um"><div class="bvl${agora ? ' agora' : ''}"><h4>O seu time no show</h4>${agora ? '<span class="selo">agora</span>' : ''}
      <p>O fluxo de ponta a ponta, tudo de cada agent num clique e a simulação de uma feature.</p>
      <button class="pilula escura abrir-show" type="button" aria-expanded="false" aria-controls="quadro-show">Abrir o show</button></div></div>
    <div class="quadro-show" id="quadro-show" hidden><iframe title="O show do time"></iframe></div>
    <script type="text/plain" id="show-dados">${gz}</script>
  </section>`);
}

const CSS = readFileSync(join(pasta, 'setup.css'), 'utf8');
const SETAS = readFileSync(join(pasta, 'setas.js'), 'utf8');
const etiqueta = fim ? `${SKILL} · gravado em .agents/team/` : `${SKILL} · rascunho, nada gravado`;
const pagina = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
<title>${{ setup: 'Setup', update: 'Update', retro: 'Retro' }[SKILL]} · ${esc(r.projeto)}</title><style>${CSS}</style></head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><marker id="seta" viewBox="-10 -10 20 20" markerWidth="11" markerHeight="11" orient="auto-start-reverse" refX="0" refY="0"><polyline points="-5,-4 0,0 -5,4" style="stroke: var(--faint); fill: none; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round"/></marker></defs></svg>
<header class="topo"><div class="projeto">
  <span class="ic-projeto" aria-hidden="true"><svg class="marca-svg" viewBox="0 0 24 24"><path class="m-ligas" d="M12 5 5.5 12M12 5v7M12 5l6.5 7M5.5 12 12 19M12 12v7M18.5 12 12 19"/><circle class="m-ponta" cx="12" cy="5" r="2.4"/><circle class="m-produz" cx="5.5" cy="12" r="2.2"/><circle class="m-revisa" cx="12" cy="12" r="2.2"/><circle class="m-lente" cx="18.5" cy="12" r="2.2"/><circle class="m-builder" cx="12" cy="19" r="2.4"/></svg></span>
  <h1><span class="skill">Build with team</span><i class="sep" aria-hidden="true"></i><span class="proj">${esc(r.projeto)}</span></h1><span class="etiqueta${fim ? ' gravado' : ''}" title="${etiqueta}">${etiqueta}</span>
</div></header>
<main>${secoes.join('')}</main>
<script>${SETAS}</script>${temShow ? `\n<script>${readFileSync(join(pasta, 'abrir-show.js'), 'utf8')}</script>` : ''}
</body></html>`;
mkdirSync(SAIDA, { recursive: true });
const ARQ = join(SAIDA, `${SKILL}.html`);
semLink(ARQ);
try {
  if (guardar) gravar(...guardar); // antes de tudo: se falhar, nada mudou
  gravar(ARQ, pagina);
  gravar(HIST, JSON.stringify(h)); // o histórico só é gravado depois que a página saiu
} catch (e) { erro(e.message); }
rmSync(RESP, { force: true }); // a resposta já está no histórico: não pode ir também para o passo seguinte
const kb = Math.round(Buffer.byteLength(pagina) / 1024);
console.log(`${ARQ}: passo ${h.passos.length} (${h.passos.at(-1).id}), ${kb} KB`);
// o painel do Claude desktop não abre página muito maior que isso
if (kb > 290) console.error(`aviso: a página tem ${kb} KB, e o painel do app pode não abri-la acima de ~300 KB. Se não abrir, abra-a com open (macOS) ou xdg-open (Linux).`);
