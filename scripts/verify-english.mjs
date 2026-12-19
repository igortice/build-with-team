#!/usr/bin/env node
// Dev: confere que as páginas e o visual de um time em inglês saem em inglês. Monta um time de exemplo com
// "idioma": "en", todo o conteúdo dele em inglês ASCII e a "fala" em todo agent (lentes e aceite também), gera pelo
// step.mjs as páginas do setup, do update e da retro até o fim, e pelo assemble.mjs o team.html avulso, e confere em cada
// uma:
//  - o lang="en" (na página e no visual que ela leva);
//  - o bloco TEXTOS da página e o bloco #textos do visual (no #show-dados das páginas, e direto no team.html) são os
//    grupos navegador e visual do en.mjs;
//  - nenhuma frase do pt.mjs sobra no que a pessoa lê: o texto da página sem <script> e <style>, os atributos title,
//    aria-label, alt e placeholder, e o que roda no navegador (as frases do TEXTOS e, no visual, as do #textos e os
//    textos do modelo em #dados). Os pedaços fixos de cada frase (cortados nas lacunas {x} e nas marcas HTML) com 2
//    palavras ou mais não podem aparecer. Uma frase igual nas duas línguas conta como não traduzida, a não ser que
//    esteja em IGUAIS_NAS_DUAS; as funções são chamadas com argumentos-sentinela (texto, número, lista e booleano) e
//    cortadas neles, e cobrem só os ramos que as sentinelas escolhem; as que não devolvem texto ficam sem cobertura;
//  - nenhuma letra acentuada do português no que a pessoa lê, fora as EXCECOES (cada uma com o motivo, e cada uma tem
//    de cobrir alguma coisa), já que o time de exemplo é todo ASCII;
//  - o mesmo time sem "idioma" (e sem a "fala" das lentes, que o time em português recusa) sai com lang="pt-BR" e os
//    grupos do pt.mjs.
// Uso: node scripts/verify-english.mjs. SKILL=<pasta da skill> troca a skill lida. Node 18+, sem dependências.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const SKILL = process.env.SKILL ?? fileURLToPath(new URL('../skills/build-with-team', import.meta.url));
const PASSO = join(SKILL, 'scripts', 'step.mjs'), MONTAR = join(SKILL, 'scripts', 'assemble.mjs');
const dic = async (n) => (await import(pathToFileURL(join(SKILL, 'scripts', 'locales', n)).href)).default;
const PT = await dic('pt.mjs'), EN = await dic('en.mjs');
const falhas = [];
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); return cond; };
const temporarias = [];
process.on('exit', () => { for (const t of temporarias) try { rmSync(t, { recursive: true, force: true }); } catch {} });

// frases do pt.mjs que são iguais em inglês de propósito (o nome, e por quê)
const IGUAIS_NAS_DUAS = [
  { nome: 'passo.pagina.marca', motivo: 'o nome do produto, "Build with team", que não se traduz' },
  { nome: 'visual.topo.marca', motivo: 'o nome do produto, "Build with team", que não se traduz' },
  { nome: 'passo.grupo.baseValor', motivo: 'só a chave "base" do team.md, nome fixo, e o valor dela' },
];
// o que fica com acento em toda língua (o texto, e por quê); cada uma tem de aparecer em alguma página
const EXCECOES = [];

// ---------- o time de exemplo, em inglês ----------
const agente = (id, tipo, titulo, extra = {}) => ({ id, tipo, titulo, proposta: `Why the ${titulo} is in the design.`, fala: `I am the ${titulo}, and I do my part.`, ...extra });
const proposta = () => ({
  projeto: 'shop-example', idioma: 'en',
  entendi: { stack: 'Node 20 with `pnpm`; Fastify API and Postgres.', valida: '`pnpm lint` and `pnpm test`, offline.', critico: 'checkout and stock.' },
  fora: ['The data lens: the schema only changes through migrations, and the always-stop list covers it.'],
  negocio: { produto: 'The online shop of a clothing brand, for the end customer and finance.', regras: ['Refunds are always manual.', 'Discounts only with an approved coupon.'], fora_do_escopo: ['shipping'] },
  agents: [agente('spec-writer', 'produz', 'Spec writer'), agente('revisor-codigo', 'revisa', 'Code reviewer'), agente('revisor-testes', 'revisa', 'Test reviewer'),
    agente('lente-seguranca', 'lente', 'Security lens'), agente('lente-ux', 'lente', 'UX lens'), agente('aceite', 'aceite', 'Acceptance')],
});
const comModelos = (r, fs) => ({ ...r, ferramentas: fs, agents: r.agents.map((a) => ({ ...a, modelos: Object.fromEntries(fs.map((f) => [f, f === 'claude' ? 'sonnet / xhigh' : 'gpt-6 / high'])) })) });
const builder = (fs) => ({ modelos: Object.fromEntries(fs.map((f) => [f, f === 'claude' ? 'opus / high' : 'gpt-6 / xhigh'])), exigido: false, base: 'main', validar: ['pnpm lint', 'pnpm test'], sempre_parar: ['credentials', 'migrations'], allowlist: fs.includes('claude') });
const completo = (r) => ({
  ...r, agents: r.agents.map((a) => ({
    ...a, sub: a.tipo === 'lente' ? 'comes in when touched' : 'runs on every feature', faz: `The ${a.titulo} does its part.`, cuida: ['the checkout'], skills: [], regras: ['Follow `AGENTS.md`.'], responde: 'PASS or CHANGES',
    ...(a.tipo === 'lente' && { quando: 'the change touches it', checa: ['one item'] }),
    ...(a.tipo === 'aceite' && { como: ['Start the app with `pnpm dev`.', 'Open the checkout page.', 'Use the test account.', 'Stop the app.'] }),
  })),
});
const REGRA = 'Follow `AGENTS.md`.';
const ensaio = () => ({
  agents: [
    // "PASS", "falso positivo" e "não rodou" são chaves do rascunho, não texto: a página mostra a frase do dicionário
    { id: 'revisor-codigo', regras: [{ texto: REGRA, plantado: '`src/a.js:3`: a new helper instead of the existing one', pegou: true }], limpa: 'PASS' },
    { id: 'revisor-testes', regras: [{ texto: REGRA, plantado: '`test/a.test.js:9`: a skipped test', pegou: false }], limpa: 'falso positivo' },
    { id: 'lente-seguranca', regras: [{ texto: REGRA, plantado: '`src/route.js:4`: route without authGuard' }], nao_rodou: 'blocked by auto mode' },
  ],
  ajustes: [
    { agent: 'revisor-testes', plantado: 'Planted: `test/a.test.js:9`', disse: 'PASS, saw the `it.skip` only in Notes', antes: REGRA, depois: 'A skipped test (`it.skip`) is CHANGES.' },
    { agent: 'revisor-testes', plantado: 'Clean change: the health route returns the version', disse: 'CHANGES, asked for a test that already exists', depois: 'A test that already covers the case counts as a test.' },
  ],
});

// cada roteiro é a lista [rascunho a gravar antes (ou null), passo, resposta ao passo anterior (ou null), argumentos extras]
function roteiros(mudar) {
  const p = mudar(proposta());
  const s1 = { ...p, ferramentas: ['claude'] };
  const s2 = comModelos({ ...s1, agents: s1.agents.filter((a) => a.id !== 'lente-ux') }, ['claude']);
  const s3 = { ...s2, builder: { ...builder(['claude']), allowlist: undefined } };
  const s4 = completo({ ...s3, builder: { ...s3.builder, allowlist: true } });
  const s5 = structuredClone(s4); s5.agents[2].skills = [{ nome: 'diagnosing-bugs' }];
  const setup = [
    [mudar({ projeto: 'shop-example', idioma: 'en' }), 'abertura'], [null, 'ler', 'Yes, start'], [p, 'entendi'], [null, 'negocio', 'the checkout'], [null, 'proposta', 'checkout'],
    [null, 'ferramentas', 'Yes, next'], [s1, 'lentes', 'Claude'], [s2, 'modelos', 'Security only, keep acceptance'],
    [s3, 'builder', 'ok'], [null, 'validar', 'ok'], [null, 'parar', 'ok'], [null, 'allowlist', 'ok'],
    [s4, 'rascunho', 'Yes'], [s5, 'rascunho', 'The test reviewer uses diagnosing-bugs'], [null, 'gravado', 'Approve'],
    [{ ...s5, ensaio: ensaio() }, 'ensaio', 'Rehearse the 3 agents'],
  ];
  const hoje = { ...completo(comModelos(p, ['claude'])), builder: builder(['claude']) };
  const ped = structuredClone(hoje); ped.agents[2].skills = [{ nome: 'diagnosing-bugs' }]; ped.agents = ped.agents.filter((a) => a.id !== 'lente-ux');
  const ras = structuredClone(ped); ras.builder.validar = [...ras.builder.validar, 'pnpm typecheck'];
  const update = [
    [hoje, 'abertura', null, ['--skill', 'update']], [null, 'conferir', 'Yes, start'],
    [{ ...hoje, conferir: [{ titulo: 'Role base', texto: '6 roles on v2; the template is v3.' }, { titulo: 'Adapters', texto: 'the UX lens without the `mcp` of team.md.' }] }, 'fora'],
    [hoje, 'hoje', 'ok'], [ped, 'pedido', 'The test reviewer uses diagnosing-bugs, and the UX lens leaves'], [ras, 'rascunho', 'Validation also runs typecheck'], [null, 'gravado', 'Approve'],
  ];
  const fatos = { ...hoje, periodo: 'since 2026-10-01 14:00, the last retro', aconteceu: { laco: '3 features; 1 finding only in round 2.', git: '1 commit fixes the webhook after the summary.', sessao: '2 corrections from you.' } };
  const decisao = (entra, extra = {}) => ({ historia: ['feature "refund"', 'tests: PASS', 'summary', '2 days later: commit a1b2 fixes it'], muda: { entra }, melhora: 'caught in round 1, before the summary', aceitar: 'the rule goes into the agent', ...extra });
  const props = { ...fatos, propostas: [
    { agent: 'revisor-testes', texto: 'The webhook has a repeated-event test.', evidencia: 'commit a1b2 (fix: duplicate order)', recomendada: true, tipo: 'new rule', ...decisao('The webhook has a repeated-event test.') },
    { agent: 'lente-seguranca', texto: 'Check the webhook signature.', evidencia: 'finding from feature X', coberto: REGRA },
    { agent: 'revisor-codigo', texto: 'Add the float rule to the linter.', evidencia: '2 equal findings', fora: true, ...decisao('lint without float for money') },
    { agent: 'spec-writer', texto: 'Cite the migration in the spec.', evidencia: 'spec fixed twice', tipo: 'new rule', ...decisao('Cite the migration in the spec.', { recusar: 'the spec still does not cite the migration' }) },
  ] };
  const rascR = structuredClone(props); rascR.escolhidas = [1, 3];
  rascR.agents.find((a) => a.id === 'revisor-testes').regras.push('The webhook has a repeated-event test (commit a1b2).');
  rascR.agents.find((a) => a.id === 'revisor-codigo').regras = [];
  const retro = [
    [hoje, 'abertura', null, ['--skill', 'retro']], [fatos, 'ler', 'Yes, start'], [null, 'aconteceu'], [props, 'propostas'], [null, 'escolher', 'No, just that'],
    [rascR, 'rascunho', '1 and 3'], [null, 'gravado', 'Approve'],
  ];
  // o team.json do time gravado: o rascunho final sem os campos do setup
  const { entendi, fora, negocio, ...time } = s5;
  return { setup, update, retro, time: { ...time, agents: time.agents.map(({ proposta: _, ...a }) => a) } };
}

// ---------- gerar ----------
function gerar(skill, roteiro, nome) {
  const SAIDA = mkdtempSync(join(tmpdir(), `verify-english-${skill}-`)); temporarias.push(SAIDA);
  for (const [rascunho, p, resposta, extra = []] of roteiro) {
    if (rascunho) writeFileSync(join(SAIDA, 'rascunho.json'), JSON.stringify(rascunho));
    if (resposta != null) writeFileSync(join(SAIDA, 'resposta.txt'), resposta);
    const r = spawnSync(process.execPath, [PASSO, p, ...extra], { env: { ...process.env, SAIDA }, encoding: 'utf8' });
    if (r.status !== 0) { ok(false, `${nome}, ${skill}: o passo "${p}" falhou: ${(r.stderr || r.stdout).trim().split('\n')[0]}`); return null; }
  }
  return readFileSync(join(SAIDA, `${skill}.html`), 'utf8');
}
function montar(time, nome) {
  const pasta = mkdtempSync(join(tmpdir(), 'verify-english-team-')); temporarias.push(pasta);
  writeFileSync(join(pasta, 'team.json'), JSON.stringify(time));
  const r = spawnSync(process.execPath, [MONTAR, pasta], { encoding: 'utf8' });
  if (r.status !== 0) { ok(false, `${nome}, team.html: o assemble.mjs falhou: ${(r.stderr || r.stdout).trim().split('\n')[0]}`); return null; }
  return readFileSync(join(pasta, 'team.html'), 'utf8');
}

// ---------- ler o que a pessoa lê ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decod = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));
const norm = (s) => decod(s).replace(/\s+/g, ' ').trim();
const MARCA = /<[^>]*>/g;
// o texto de um HTML: os nós de texto e os atributos lidos, sem <script>, <style> e comentários; cada pedaço à parte
function lidoNoHtml(html) {
  const semCodigo = html.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const attrs = [...semCodigo.matchAll(MARCA)].flatMap((m) => [...m[0].matchAll(/\s(?:title|aria-label|alt|placeholder)="([^"]*)"/g)].map((a) => a[1]));
  return [...semCodigo.split(MARCA), ...attrs].map(norm).filter(Boolean);
}
// os textos de um JSON (que o navegador mostra), cortados nas marcas HTML que algumas frases trazem
const textosDoJson = (v) => (typeof v === 'string' ? v.split(MARCA).map(norm).filter(Boolean) : Array.isArray(v) ? v.flatMap(textosDoJson) : v && typeof v === 'object' ? Object.values(v).flatMap(textosDoJson) : []);
const bloco = (html, id) => { const m = html.match(new RegExp(`<script type="application/json" id="${id}">([^<]*)</script>`)); return m ? JSON.parse(m[1]) : undefined; };
// o visual: o HTML dele, as frases do #textos e os textos do modelo em #dados
const lidoNoVisual = (v) => [...lidoNoHtml(v), ...textosDoJson(bloco(v, 'textos')), ...textosDoJson(bloco(v, 'dados'))];
const showDe = (pg) => { const m = pg.match(/id="show-dados">([^<]+)</); return m ? JSON.parse(gunzipSync(Buffer.from(m[1], 'base64')).toString()).viewer : null; };
const textosDaPagina = (pg) => { const m = pg.match(/<script>const TEXTOS = (.*?);<\/script>/s); return m ? JSON.parse(m[1]) : undefined; };
const langDe = (html) => html.match(/<html lang="([^"]*)"/)?.[1];
// a página: o que ela mostra, as frases do TEXTOS (desenhadas pelo arrows.js e pelo open-show.js) e o visual que leva
function lidoNaPagina(pg) {
  const v = showDe(pg);
  return [...lidoNoHtml(pg), ...textosDoJson(textosDaPagina(pg)), ...(v ? lidoNoVisual(v) : [])];
}

// ---------- os pedaços fixos das frases do português ----------
const palavras = (s) => (s.match(/\p{L}+/gu) ?? []).length;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// corta um texto nos separadores (lacunas, sentinelas, marcas); a borda que encosta numa palavra de fora (o começo e o
// fim da frase, ou um espaço) pede limite de palavra; a que encosta num separador, não (o valor pode colar ali)
function pedacos(s, sep) {
  // o que vai em código (<code>…</code> ou entre crases) é nome de comando ou de arquivo, igual em toda língua
  const partes = s.replace(/<code>[\s\S]*?<\/code>|`[^`]*`/g, '\u0001c\u0001').split(sep), saida = [];
  partes.forEach((cru, i) => {
    if (i % 2) return;
    const t = norm(cru);
    if (palavras(t) < 2) return;
    const lim = (lado) => (lado ? '(?<![\\p{L}\\p{N}])' : '(?![\\p{L}\\p{N}])');
    const esq = i === 0 || /^\s/.test(cru), dir = i === partes.length - 1 || /\s$/.test(cru);
    saida.push({ t, re: new RegExp(`${esq && /^[\p{L}\p{N}]/u.test(t) ? lim(true) : ''}${escRe(t)}${dir && /[\p{L}\p{N}]$/u.test(t) ? lim(false) : ''}`, 'u') });
  });
  return saida;
}
const LACUNA = /(\{\w+\}|<[^>]*>|\u0001c\u0001)/;
const SENT = /(\u0001(?:\d+|c)\u0001|9753\d|undefined|NaN|\[object Object\]|<[^>]*>)/;
const folhas = (v, pre = '') => (v === null || v === undefined ? [] : typeof v === 'string' || typeof v === 'function' ? [[pre, v]]
  : Array.isArray(v) ? v.flatMap((x, i) => folhas(x, `${pre}[${i}]`)) : Object.entries(v).flatMap(([k, x]) => folhas(x, pre ? `${pre}.${k}` : k)));
const valor = (D, nome) => nome.split(/\.|\[(\d+)\]/).filter((k) => k !== undefined && k !== '').reduce((o, k) => o?.[k], D);
// uma função, com sentinelas de texto, de número, de lista e de booleano: os pedaços de todas as formas que devolvem texto
function pedacosDaFuncao(f) {
  const n = Math.max(f.length, 4), s = (i) => `\u0001${i}\u0001`;
  const formas = [
    Array.from({ length: n }, (_, i) => s(i)),
    Array.from({ length: n }, (_, i) => 97530 + i),
    Array.from({ length: n }, (_, i) => [s(i)]),
    [true, ...Array.from({ length: n - 1 }, (_, i) => s(i + 1))],
    [false, ...Array.from({ length: n - 1 }, (_, i) => s(i + 1))],
  ];
  const vistos = new Map();
  let deuTexto = false;
  for (const args of formas) {
    let r; try { r = f(...args); } catch { continue; }
    if (typeof r !== 'string') continue;
    deuTexto = true;
    for (const p of pedacos(r, SENT)) vistos.set(p.t, p);
  }
  return deuTexto ? [...vistos.values()] : null;
}
const FRASES = [], SEM_COBERTURA = [];
let diferentes = 0, iguais = 0, funcoes = 0;
for (const [nome, v] of folhas(PT)) {
  if (nome === 'lang') continue;
  const igual = typeof v === 'string' ? valor(EN, nome) === v : String(valor(EN, nome)) === String(v);
  if (igual && IGUAIS_NAS_DUAS.some((x) => x.nome === nome)) continue;
  let ps;
  if (typeof v === 'function') { funcoes++; ps = pedacosDaFuncao(v); if (!ps) { SEM_COBERTURA.push(nome); continue; } }
  else ps = pedacos(v, LACUNA);
  if (!ps.length) continue;
  if (igual) iguais++; else diferentes++;
  FRASES.push({ nome, ps });
}
const igualNasDuas = (x) => valor(PT, x.nome) !== undefined && String(valor(EN, x.nome)) === String(valor(PT, x.nome));
const nIgnoradas = IGUAIS_NAS_DUAS.filter(igualNasDuas).length;
console.log(`frases do pt.mjs com pedaço fixo de 2 palavras ou mais: ${FRASES.length} (${diferentes} com outro texto no en.mjs, ${iguais} iguais nele, contadas como não traduzidas; ${nIgnoradas} iguais de propósito, em IGUAIS_NAS_DUAS)`);
console.log(`funções: ${funcoes}, ${funcoes - SEM_COBERTURA.length} cobertas pelas sentinelas (só nos ramos que elas escolhem), ${SEM_COBERTURA.length} sem cobertura${SEM_COBERTURA.length ? `: ${SEM_COBERTURA.join(', ')}` : ''}`);
ok(PT.passo.grupo.allowValor('sim') === 'permissões de comandos: sim' &&
   EN.passo.grupo.allowValor('yes') === 'allowlist: yes', 'Localize command permission labels in both languages.');
ok(IGUAIS_NAS_DUAS.every(igualNasDuas), 'IGUAIS_NAS_DUAS: cada nome existe e é igual nas duas línguas');

const ACENTO = /[ãõáéíóúâêôàçÃÕÁÉÍÓÚÂÊÔÀÇ]/;
const usoDaExcecao = new Map(EXCECOES.map((e) => [e.texto, 0]));
function conferirLido(nome, lido) {
  const texto = lido.join('\n');
  const achados = FRASES.flatMap((f) => f.ps.filter((p) => p.re.test(texto)).map((p) => `${f.nome}: "${p.t}"`));
  ok(achados.length === 0, `${nome}: nenhuma frase do português no que a pessoa lê${achados.length ? `; ${achados.length} pedaço(s), como ${achados.slice(0, 4).join('; ')}` : ''}`);
  let semExcecao = texto;
  for (const e of EXCECOES) {
    const partes = semExcecao.split(e.texto);
    usoDaExcecao.set(e.texto, usoDaExcecao.get(e.texto) + partes.length - 1);
    semExcecao = partes.join(' ');
  }
  const comAcento = [...new Set(semExcecao.split('\n').filter((l) => ACENTO.test(l)))];
  ok(comAcento.length === 0, `${nome}: nenhuma letra acentuada do português no que a pessoa lê${comAcento.length ? `; ${comAcento.length} texto(s), como ${comAcento.slice(0, 3).map((l) => `"${l.slice(0, 60)}"`).join('; ')}` : ''}`);
}
const mesmoGrupo = (achado, esperado) => achado !== undefined && JSON.stringify(achado) === JSON.stringify(esperado);

// ---------- o time em inglês ----------
console.log(`skill: ${SKILL}`);
const R = roteiros((x) => x);
for (const skill of ['setup', 'update', 'retro']) {
  const pg = gerar(skill, R[skill], 'inglês');
  if (!pg) continue;
  const v = showDe(pg);
  ok(langDe(pg) === 'en' && v && langDe(v) === 'en', `${skill}: lang="en" na página e no visual que ela leva`);
  ok(mesmoGrupo(textosDaPagina(pg), EN.navegador), `${skill}: o TEXTOS da página é o grupo navegador do en.mjs`);
  ok(v && mesmoGrupo(bloco(v, 'textos'), EN.visual), `${skill}: o #textos do visual é o grupo visual do en.mjs`);
  conferirLido(skill, lidoNaPagina(pg));
}
const team = montar(R.time, 'inglês');
if (team) {
  ok(langDe(team) === 'en', 'team.html: lang="en"');
  ok(mesmoGrupo(bloco(team, 'textos'), EN.visual), 'team.html: o #textos é o grupo visual do en.mjs');
  conferirLido('team.html', lidoNoVisual(team));
}
for (const e of EXCECOES) ok(usoDaExcecao.get(e.texto) > 0, `exceção "${e.texto}" cobre alguma coisa (${e.motivo})`);

// ---------- o mesmo time sem "idioma": português ----------
const semIdioma = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'idioma' ? undefined : v)));
const RP = roteiros((x) => ({ ...semIdioma(x), ...(x.agents && { agents: x.agents.map((a) => (a.tipo === 'lente' ? { ...a, fala: undefined } : a)) }) }));
const tiraIdioma = (rot) => rot.map(([r, ...resto]) => [r && semIdioma(r), ...resto]);
for (const skill of ['setup', 'update', 'retro']) {
  const pg = gerar(skill, tiraIdioma(RP[skill]), 'português');
  if (!pg) continue;
  const v = showDe(pg);
  ok(langDe(pg) === 'pt-BR' && v && langDe(v) === 'pt-BR' && mesmoGrupo(textosDaPagina(pg), PT.navegador) && mesmoGrupo(bloco(v, 'textos'), PT.visual),
    `${skill}, sem "idioma": lang="pt-BR" e os grupos navegador e visual do pt.mjs`);
}
const teamPt = montar(semIdioma(RP.time), 'português');
if (teamPt) ok(langDe(teamPt) === 'pt-BR' && mesmoGrupo(bloco(teamPt, 'textos'), PT.visual), 'team.html, sem "idioma": lang="pt-BR" e o grupo visual do pt.mjs');

console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\ntudo ok');
process.exit(falhas.length ? 1 : 0);
