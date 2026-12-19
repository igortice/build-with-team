#!/usr/bin/env node
// Check generated Setup, Update and Retro pages in a disposable Chrome profile.
// Node 20+. CHROME may specify another local Chrome executable.
// --language pt-BR|en creates an isolated v2 team and exercises keyboard navigation.
// --skills DIR generates the original examples with a fixed clock. --save DIR keeps their HTML.
// --pages DIR reads existing pages. --any-team permits custom role counts.
// --team FILE also opens a standalone view. --photos DIR writes PNGs by step at 1280px.
// --compare DIR DIR reports pixel differences. A mismatch returns 1 and unreadable data returns 2.
// Original Portuguese CLI flags remain accepted.
import { generateExample } from './panel-fixture.mjs';
import { stringsFor } from '../skills/build-with-team/scripts/locales/index.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';

// English options are canonical. Keep older automation scripts working.
const aliases = {'--photos':'--fotos','--save':'--guardar','--pages':'--paginas','--compare':'--comparar','--any-team':'--qualquer-time'};
const args = process.argv.slice(2).map(arg=>aliases[arg] ?? arg);
const usage = () => {
  console.error('Usage: node scripts/verify-pages.mjs (--language pt-BR|en | --skills DIR [--save DIR] | --pages DIR [--any-team]) [--photos DIR] [--team FILE] or --compare DIR DIR');
  process.exit(2);
};
const option = (name) => { const k = args.indexOf(name); if (k < 0) return undefined; const v = args[k + 1]; if (!v || v.startsWith('--')) usage(); return v; };
const SKILLS = option('--skills'), FOTOS = option('--fotos'), GUARDAR = option('--guardar'), LIVRE = args.includes('--qualquer-time');
let PAGINAS = option('--paginas'), TEAM = option('--team');
const expectedLanguage = option('--language');
if (expectedLanguage && !['pt-BR','en'].includes(expectedLanguage)) usage();
const SKILLS_PAGINAS = ['setup', 'update', 'retro'];

// ---------- comparar fotos ----------
// lê um PNG de 8 bits por canal, sem entrelaçamento (o que o Chrome grava), e devolve os pixels em RGBA
function lerPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('não é PNG');
  let p = 8, w, h, prof, tipo, entrel; const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); prof = d[8]; tipo = d[9]; entrel = d[12]; }
    if (t === 'IDAT') idat.push(d);
    if (t === 'IEND') break;
    p += 12 + n;
  }
  const canais = { 0: 1, 2: 3, 4: 2, 6: 4 }[tipo];
  if (prof !== 8 || !canais || entrel) throw new Error(`PNG que este leitor não cobre (profundidade ${prof}, tipo ${tipo}, entrelaçado ${entrel})`);
  const cru = inflateSync(Buffer.concat(idat)), linha = w * canais, px = Buffer.alloc(w * h * canais);
  // sem esta conta, as linhas que faltam num PNG cortado seriam lidas como pixels pretos
  if (cru.length !== h * (linha + 1)) throw new Error(`os dados têm ${cru.length} bytes, e ${w}x${h} pede ${h * (linha + 1)}`);
  for (let y = 0; y < h; y++) {
    const f = cru[y * (linha + 1)], o = y * (linha + 1) + 1, a = y * linha;
    for (let x = 0; x < linha; x++) {
      const esq = x >= canais ? px[a + x - canais] : 0, cima = y ? px[a - linha + x] : 0, diag = y && x >= canais ? px[a - linha + x - canais] : 0;
      let v = cru[o + x];
      if (f === 1) v += esq; else if (f === 2) v += cima; else if (f === 3) v += (esq + cima) >> 1;
      else if (f === 4) { const q = esq + cima - diag, pa = Math.abs(q - esq), pb = Math.abs(q - cima), pc = Math.abs(q - diag); v += pa <= pb && pa <= pc ? esq : pb <= pc ? cima : diag; }
      px[a + x] = v & 255;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const s = i * canais;
    const [r, g, b, al] = canais === 4 ? [px[s], px[s + 1], px[s + 2], px[s + 3]] : canais === 3 ? [px[s], px[s + 1], px[s + 2], 255] : canais === 2 ? [px[s], px[s], px[s], px[s + 1]] : [px[s], px[s], px[s], 255];
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = al;
  }
  return { w, h, rgba };
}

function comparar(antes, depois) {
  const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
  const nomes = [...new Set([...pngs(antes), ...pngs(depois)])].sort();
  if (!nomes.length) { console.error(`Nenhuma foto em ${antes} nem em ${depois}.`); process.exit(2); }
  const mudaram = [];
  for (const nome of nomes) {
    const [a, b] = [join(antes, nome), join(depois, nome)];
    if (!existsSync(a) || !existsSync(b)) { mudaram.push(`${nome}: só existe ${existsSync(a) ? 'antes' : 'depois'}`); continue; }
    const [ba, bb] = [readFileSync(a), readFileSync(b)];
    if (ba.equals(bb)) continue;
    // foto que não dá para ler sai com 2, e não com o 1 de "fotos mudaram"
    let A, B;
    try { [A, B] = [lerPng(ba), lerPng(bb)]; } catch (e) { console.error(`Não consegui ler ${nome}: ${e.message}`); process.exit(2); }
    // a área de fora da sobreposição, quando o tamanho muda, conta como pixels diferentes
    const W = Math.max(A.w, B.w), H = Math.max(A.h, B.h);
    let dif = W * H - Math.min(A.w, B.w) * Math.min(A.h, B.h);
    for (let y = 0; y < Math.min(A.h, B.h); y++) for (let x = 0; x < Math.min(A.w, B.w); x++) {
      const i = (y * A.w + x) * 4, j = (y * B.w + x) * 4;
      if (A.rgba[i] !== B.rgba[j] || A.rgba[i + 1] !== B.rgba[j + 1] || A.rgba[i + 2] !== B.rgba[j + 2] || A.rgba[i + 3] !== B.rgba[j + 3]) dif++;
    }
    const tam = A.w === B.w && A.h === B.h ? '' : ` (tamanho ${A.w}x${A.h} → ${B.w}x${B.h})`;
    if (dif) mudaram.push(`${nome}: ${(100 * dif / (W * H)).toFixed(3)}% dos pixels mudaram${tam}`);
  }
  for (const m of mudaram) console.log('MUDOU ' + m);
  console.log(mudaram.length ? `\n${mudaram.length} de ${nomes.length} fotos mudaram.` : `\nnenhuma diferença: ${nomes.length} fotos iguais pixel a pixel.`);
  process.exit(mudaram.length ? 1 : 0);
}

const kc = args.indexOf('--comparar');
if (kc >= 0) { if (!args[kc + 1] || !args[kc + 2]) usage(); comparar(resolve(args[kc + 1]), resolve(args[kc + 2])); }
// --language en or --language pt-BR generates a complete version 2 example.
const example = expectedLanguage && !SKILLS && !PAGINAS;
if (!example && !SKILLS === !PAGINAS) usage();

const falhas = [];
let nChecagens = 0;
const ok = (cond, msg) => { nChecagens++; console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); return cond; };
const temporarias = [];
process.on('exit', () => { for (const t of temporarias) try { rmSync(t, { recursive: true, force: true }); } catch {} });

if (example) {
  PAGINAS = mkdtempSync(join(tmpdir(),'localized-panels-'));
  temporarias.push(PAGINAS);
  generateExample(expectedLanguage,PAGINAS);
  TEAM ??= join(PAGINAS,'team.html');
}

// ---------- os dados fixos: o caminho feliz de cada skill, como no verify-setup.mjs ----------
const agente = (id, tipo, titulo, extra = {}) => ({ id, tipo, titulo, proposta: `Por que ${titulo} está no desenho.`, ...extra });
const proposta = () => ({
  projeto: 'loja-exemplo',
  entendi: { stack: 'Node 20 com `pnpm`; API Fastify e Postgres.', valida: '`pnpm lint` e `pnpm test`, sem rede.', critico: 'o checkout e o estoque.' },
  fora: ['A lente de dados: o schema só muda por migration, e o "sempre parar" já cobre.'],
  negocio: { produto: 'A loja online de uma marca de roupas, para o cliente final e o financeiro.', regras: ['Estorno é sempre manual.', 'Desconto só por cupom aprovado.'], fora_do_escopo: ['frete'] },
  agents: [agente('spec-writer', 'produz', 'Spec-writer'), agente('revisor-codigo', 'revisa', 'Revisor de código'), agente('revisor-testes', 'revisa', 'Revisor de testes'),
    agente('lente-seguranca', 'lente', 'Lente segurança'), agente('lente-ux', 'lente', 'Lente UX')],
});
const comModelos = (r, fs) => ({ ...r, ferramentas: fs, agents: r.agents.map((a) => ({ ...a, modelos: Object.fromEntries(fs.map((f) => [f, f === 'claude' ? 'sonnet · xhigh' : 'gpt-6 · high'])) })) });
const builder = (fs) => ({ modelos: Object.fromEntries(fs.map((f) => [f, f === 'claude' ? 'opus · high' : 'gpt-6 · xhigh'])), exigido: false, base: 'main', validar: ['pnpm lint', 'pnpm test'], sempre_parar: ['credenciais', 'migrations'], allowlist: fs.includes('claude') });
const completo = (r) => ({
  ...r, agents: r.agents.map((a) => ({
    ...a, sub: a.tipo === 'lente' ? 'entra se tocar nela' : 'roda em toda feature', faz: `O ${a.titulo} faz a sua parte.`, cuida: ['o checkout'], skills: [], regras: ['Seguir o `AGENTS.md`.'], responde: 'PASS ou CHANGES',
    ...(a.tipo === 'lente' && { quando: 'a mudança mexe nisso', checa: ['um item'] }),
  })),
});
const REGRA = 'Seguir o `AGENTS.md`.';
const ensaio = () => ({
  agents: [
    { id: 'revisor-codigo', regras: [{ texto: REGRA, plantado: '`src/a.js:3`: um helper novo no lugar do de hoje', pegou: true }], limpa: 'PASS' },
    { id: 'revisor-testes', regras: [{ texto: REGRA, plantado: '`test/a.test.js:9`: um teste pulado', pegou: false }], limpa: 'falso positivo' },
    { id: 'lente-seguranca', regras: [{ texto: REGRA, plantado: '`src/rota.js:4`: rota sem o authGuard' }], nao_rodou: 'barrado pelo modo automático' },
  ],
  ajustes: [
    { agent: 'revisor-testes', plantado: 'Plantei: `test/a.test.js:9`', disse: 'PASS, viu o `it.skip` só em Notas', antes: REGRA, depois: 'Um teste pulado (`it.skip`) é CHANGES.' },
    { agent: 'revisor-testes', plantado: 'Mudança limpa: a rota de saúde devolve a versão', disse: 'CHANGES, pediu um teste que já existe', depois: 'Um teste que já cobre o caso conta como teste.' },
  ],
});

// cada roteiro é a lista [rascunho a gravar antes (ou null), passo, resposta ao passo anterior (ou null), argumentos extras]
function roteiros() {
  // setup inteiro, só Claude: a lente UX é recusada, o 2º rascunho ganha uma skill, e o ensaio vem depois de gravar
  const p = proposta();
  const s1 = { ...p, ferramentas: ['claude'] };
  const s2 = comModelos({ ...s1, agents: s1.agents.filter((a) => a.id !== 'lente-ux') }, ['claude']);
  const s3 = { ...s2, builder: { ...builder(['claude']), orientacoes: ['Preserve o pedido em caso de falha no pagamento.'], allowlist: undefined } };
  const s4 = completo({ ...s3, builder: { ...s3.builder, allowlist: true } });
  const s5 = structuredClone(s4); s5.agents[2].skills = [{ nome: 'diagnosing-bugs' }];
  const setup = [
    [{ projeto: 'loja-exemplo' }, 'abertura'], [null, 'ler', 'Sim, começar'], [p, 'entendi'], [{ ...p, consulta: { estado: 'concluida', resumo: 'Claude Code e Codex. Os filtros da loja exigem verificar URLs duplicadas.' } }, 'negocio', 'o checkout'], [p, 'proposta', 'checkout'],
    [null, 'ferramentas', 'Sim, próximo'], [s1, 'lentes', 'Claude'], [s2, 'modelos', 'Só segurança'],
    [s3, 'builder', 'ok'], [null, 'validar', 'ok'], [null, 'parar', 'ok'], [null, 'allowlist', 'ok'],
    [s4, 'rascunho', 'Sim'], [s5, 'rascunho', 'O revisor de testes usa a diagnosing-bugs'], [null, 'gravado', 'Aprovo'],
    [{ ...s5, ensaio: ensaio() }, 'ensaio', 'Ensaiar os 3 agents'],
  ];
  // update: o time de hoje; a lente UX sai, o revisor de testes ganha uma skill e o validar, o typecheck
  const hoje = { ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']) };
  const ped = structuredClone(hoje); ped.agents[2].skills = [{ nome: 'diagnosing-bugs' }]; ped.agents = ped.agents.filter((a) => a.id !== 'lente-ux');
  const ras = structuredClone(ped); ras.builder.validar = [...ras.builder.validar, 'pnpm typecheck'];
  const update = [
    [hoje, 'abertura', null, ['--skill', 'update']], [null, 'conferir', 'Sim, começar'],
    [{ ...hoje, conferir: [{ titulo: 'Base dos papéis', texto: '6 papéis na v2; o molde é a v3.' }, { titulo: 'Adaptadores', texto: 'a lente UX sem o `mcp` do team.md.' }] }, 'fora'],
    [{ ...hoje, consulta: { estado: 'dispensada', resumo: 'Ajuste das ferramentas do time.' } }, 'hoje', 'ok'], [ped, 'pedido', 'O revisor de testes usa a diagnosing-bugs, e a lente UX sai'], [ras, 'rascunho', 'O validar roda também o typecheck'], [null, 'gravado', 'Aprovo'],
  ];
  // retro: quatro propostas (uma já coberta, uma fora do time); entram a 1 e a 3
  const timeR = { ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']) };
  const fatos = { ...timeR, periodo: 'desde 2026-10-01 14:00, a última retro', aconteceu: { laco: '3 features; 1 achado só na 2ª rodada.', git: '1 commit corrige o webhook depois do resumo.', sessao: '2 correções suas.' } };
  const decisao = (entra, extra = {}) => ({ historia: ['feature "reembolso"', 'testes: PASS', 'resumo', '2 dias depois: commit a1b2 corrige'], muda: { entra }, melhora: 'pega na 1ª rodada, antes do resumo', aceitar: 'a regra entra no agent', ...extra });
  const props = { ...fatos, propostas: [
    { agent: 'revisor-testes', texto: 'O webhook tem teste de evento repetido.', evidencia: 'commit a1b2 (fix: pedido duplicado)', recomendada: true, tipo: 'regra nova', ...decisao('O webhook tem teste de evento repetido.') },
    { agent: 'lente-seguranca', texto: 'Conferir a assinatura do webhook.', evidencia: 'achado da feature X', coberto: 'Seguir o `AGENTS.md`.' },
    { agent: 'revisor-codigo', texto: 'Acrescentar ao lint a regra de float.', evidencia: '2 achados iguais', fora: true, ...decisao('lint sem float em dinheiro') },
    { agent: 'spec-writer', texto: 'Citar a migration na spec.', evidencia: 'spec corrigida 2 vezes', tipo: 'regra nova', ...decisao('Citar a migration na spec.', { recusar: 'a spec segue sem citar a migration' }) },
  ] };
  const rascR = structuredClone(props); rascR.escolhidas = [1, 3];
  rascR.agents.find((a) => a.id === 'revisor-testes').regras.push('O webhook tem teste de evento repetido (commit a1b2).');
  rascR.agents.find((a) => a.id === 'revisor-codigo').regras = [];
  const retro = [
    [timeR, 'abertura', null, ['--skill', 'retro']], [fatos, 'ler', 'Sim, começar'], [{ ...fatos, consulta: { estado: 'parcial', resumo: 'Codex indisponível. O catálogo do Claude Code sugere rever reenvios do webhook.' } }, 'aconteceu'], [props, 'propostas'], [null, 'escolher', 'Não, só isso'],
    [rascR, 'rascunho', '1 e 3'], [null, 'gravado', 'Aprovo'],
  ];
  // O que cada página final deve mostrar, contado a partir destes dados (e nunca lido da página):
  //  - cartões: só os passos com cartões, na ordem. No setup, um por agent proposto e um por agent do rascunho mais
  //    novo (a versão anterior fica só com o fluxo); no update, um por agent no rascunho, com o que sai apagado; na
  //    retro, um por proposta nas propostas e na escolha, e um por agent no rascunho.
  //  - revisores no último fluxo: os agents que não escrevem a spec (no update, também o que sai, apagado).
  //  - nós do show aberto pelo botão: os agents do time gravado mais os 5 do laço (você, aprova, builder, PASS, resumo).
  const ids = (...ts) => [...new Set(ts.flatMap((t) => t.agents.map((a) => a.id)))];
  const revs = (...ts) => ids(...ts).filter((id) => id !== 'spec-writer').length;
  const LACO = 5;
  const esperado = {
    setup: { cartoes: [p.agents.length, s5.agents.length], revsFinal: revs(s5), show: s5.agents.length + LACO },
    update: { cartoes: [ids(hoje, ras).length], revsFinal: revs(hoje, ras), show: ras.agents.length + LACO },
    retro: { cartoes: [props.propostas.length, props.propostas.length, rascR.agents.length], revsFinal: revs(rascR), show: rascR.agents.length + LACO },
  };
  return { setup, update, retro, esperado };
}
const R = roteiros(), ESPERADO = R.esperado;

// ---------- gerar as páginas pelo step.mjs ----------
// o relógio do step.mjs (e do assemble.mjs que ele importa) fica parado num dia fixo: a data entra nos dados do show
const RELOGIO = 'data:text/javascript,' + encodeURIComponent('const D=Date,T=D.UTC(2026,11,4,12);globalThis.Date=class extends D{constructor(...a){super(...(a.length?a:[T]))}static now(){return T}};');
function achaPasso(raiz) {
  const novo = join(raiz, 'build-with-team', 'scripts', 'step.mjs'), hoje = join(raiz, 'build-with-team-setup', 'scripts', 'step.mjs');
  if (existsSync(novo)) return { passo: novo, layout: 'a skill única (build-with-team/scripts/step.mjs)' };
  if (existsSync(hoje)) return { passo: hoje, layout: 'as cinco skills (build-with-team-setup/scripts/step.mjs)' };
  console.error(`Não achei o step.mjs em ${novo} nem em ${hoje}.`); process.exit(2);
}
function gerar(passo, skill, roteiro) {
  const SAIDA = mkdtempSync(join(tmpdir(), `verify-pages-${skill}-`)); temporarias.push(SAIDA);
  for (const [rascunho, p, resposta, extra = []] of roteiro) {
    if (rascunho) writeFileSync(join(SAIDA, 'rascunho.json'), JSON.stringify(rascunho));
    if (resposta != null) writeFileSync(join(SAIDA, 'resposta.txt'), resposta);
    const r = spawnSync(process.execPath, ['--import', RELOGIO, passo, p, ...extra], { env: { ...process.env, SAIDA }, encoding: 'utf8' });
    if (r.status !== 0) { ok(false, `${skill}: o passo "${p}" falhou: ${(r.stderr || r.stdout).trim().split('\n')[0]}`); return null; }
  }
  return join(SAIDA, `${skill}.html`);
}

const paginas = {};
if (SKILLS) {
  const raiz = resolve(SKILLS), { passo, layout } = achaPasso(raiz);
  console.log(`skills: ${raiz}\nlayout: ${layout}`);
  for (const s of SKILLS_PAGINAS) {
    const pg = gerar(passo, s, R[s]);
    if (ok(!!pg && existsSync(pg), `${s}: ${R[s].length} passos gerados pelo step.mjs`)) paginas[s] = pg;
  }
  if (GUARDAR) { mkdirSync(GUARDAR, { recursive: true }); for (const [s, pg] of Object.entries(paginas)) copyFileSync(pg, join(GUARDAR, `${s}.html`)); console.log(`páginas guardadas em ${resolve(GUARDAR)}`); }
} else {
  for (const s of SKILLS_PAGINAS) { const pg = join(resolve(PAGINAS), `${s}.html`); if (ok(existsSync(pg), `${s}: a página existe em ${PAGINAS}`)) paginas[s] = pg; }
}

// ---------- o Chrome headless ----------
const tmp = mkdtempSync(join(tmpdir(), 'verify-pages-chrome-')); temporarias.push(tmp);
const perfil = join(tmp, 'perfil');
// a pintura sem GPU e sem atalhos de rasterização: com eles, duas execuções iguais diferem em alguns pixels soltos
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check',
  '--window-size=1280,900', '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none',
  '--disable-gpu', '--disable-gpu-rasterization', '--disable-partial-raster', '--disable-skia-runtime-opts', '--run-all-compositor-stages-before-draw',
  '--disable-threaded-animation', '--disable-threaded-scrolling', '--disable-checker-imaging', '--disable-lcd-text', 'about:blank',
], { stdio: 'ignore' });
process.prependListener('exit', () => chrome.kill('SIGKILL'));
chrome.on('error', (e) => { console.error(`Não consegui abrir o Chrome headless (${e.message}). Defina CHROME=<caminho do executável>.`); process.exit(2); });
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
// toda saída depois de abrir o Chrome passa por aqui: fecha o Chrome e espera ele sair, e só então o 'exit' apaga a
// pasta do perfil (apagada com ele ainda fechando, o Chrome regrava parte dela, e a pasta sobra na pasta temporária)
let saindo = false;
const sair = async (codigo) => {
  if (saindo) return; saindo = true;
  if (chrome.exitCode === null && chrome.signalCode === null) {
    const saiu = new Promise((r) => chrome.once('exit', () => r(true)));
    chrome.kill();
    if (!await Promise.race([saiu, dorme(5000)])) { chrome.kill('SIGKILL'); await saiu; }
  }
  process.exit(codigo);
};
process.on('uncaughtException', (e) => { console.error(e); sair(1); });
let alvo;
for (let i = 0; i < 75 && !alvo; i++) {
  await dorme(200);
  try { const porta = readFileSync(join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]; alvo = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).find((t) => t.type === 'page'); } catch {}
}
if (!alvo) { console.error('Não consegui falar com o Chrome headless.'); await sair(2); }
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
// o Chrome que cai, ou que para de responder, encerra com 2 em vez de deixar o script esperando para sempre
const caiu = (porque) => { if (saindo) return; console.error(`\nO Chrome headless ${porque}.`); sair(2); };
ws.addEventListener('close', () => caiu('fechou a conexão no meio da verificação'));
ws.addEventListener('error', () => caiu('deu erro na conexão'));
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const pend = new Map(); let erros = [];
ws.addEventListener('message', (m) => {
  m = JSON.parse(m.data);
  if (m.id && pend.has(m.id)) { const [r, relogio] = pend.get(m.id); clearTimeout(relogio); pend.delete(m.id); r(m); }
  if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(m.params.type)) erros.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) erros.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
});
const cdp = (method, params = {}) => new Promise((r) => { const id = ++seq; pend.set(id, [r, setTimeout(() => caiu(`não respondeu a ${method} em 15 s`), 15000)]); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const ate = async (expr, max = 10000) => { for (let t = 0; t < max; t += 100) { if (await ev(expr)) return true; await dorme(100); } return false; };
// espera a expressão devolver o mesmo valor em leituras seguidas (enquadramento do show, rolagem, setas redesenhadas)
const parado = async (expr, max = 8000) => { let antes; for (let t = 0; t < max; t += 250) { const v = JSON.stringify(await ev(expr)); if (v === antes) return true; antes = v; await dorme(250); } return false; };
const W = 1280, H = 900;
const tela = (w, h) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable');
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
// o tamanho vem antes de navegar: as setas se redesenham 60 ms depois de cada mudança de largura
await tela(W, H);

// para a foto: sem animação, transição nem cursor; as partículas do show (SVG animado, que o CSS não para) pausadas
// no início; e as duas medidas em vh (o quadro do show e o respiro do fim) fixas no que dariam em 900 px de altura,
// para a página não mudar quando a tela cresce até a altura inteira dela. O pontilhado do fundo da página (uma grade
// ancorada no topo dela) sai da foto, e a cor fica: senão um passo que muda de altura desalinha os pontos de todos os
// recortes abaixo dele, e a comparação deixa de apontar onde mudou. O pontilhado do show, dentro do quadro, fica.
const QUIETO = (pagina = true) => `(() => {
  const css = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';
  const aplica = (d) => { if (!d || d.getElementById('quieto-foto')) return; const s = d.createElement('style'); s.id = 'quieto-foto'; s.textContent = css; d.head.append(s);
    for (const g of d.querySelectorAll('svg')) { g.pauseAnimations?.(); g.setCurrentTime?.(0); } d.activeElement?.blur?.(); };
  aplica(document);
  if (!${pagina}) return true;
  document.body.style.setProperty('background-image', 'none', 'important');
  const f = document.querySelector('#quadro-show iframe'); if (f) { f.style.height = '${0.8 * H}px'; aplica(f.contentDocument); }
  const m = document.querySelector('main'); if (m) m.style.paddingBottom = '${0.45 * H}px';
  return true;
})()`;
const foto = async (arquivo, clip) => {
  const r = await cdp('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { ...clip, scale: 1 } }) });
  if (!r.result?.data) { ok(false, `foto ${arquivo}: ${JSON.stringify(r.error || r)}`); return; }
  writeFileSync(join(FOTOS, arquivo), Buffer.from(r.result.data, 'base64'));
};
// as fotos de uma execução anterior saem antes (só os nomes que este script grava): uma que sobrasse entraria na
// comparação como se fosse desta
if (FOTOS) { mkdirSync(FOTOS, { recursive: true }); for (const f of readdirSync(FOTOS)) if (/^((setup|update|retro)-(\d+|show)|team)\.png$/.test(f)) rmSync(join(FOTOS, f)); }
let nFotos = 0;

// ---------- cada página ----------
async function toggleShow() {
  if (expectedLanguage) {
    await ev(`document.querySelector('.abrir-show').focus()`);
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  } else await ev(`document.querySelector('.abrir-show')?.click()`);
}
const showNos = `(document.querySelector('#quadro-show iframe')?.contentDocument?.querySelectorAll('.react-flow__node').length || 0)`;
for (const [s, arquivo] of Object.entries(paginas)) {
  console.log(`\n${s}`);
  const E = example ? {cartoes: {setup:[5,5],update:[5],retro:[1,1,5]}[s], revsFinal:3,show:10} : ESPERADO[s];
  erros = [];
  await tela(W, H);
  await cdp('Page.navigate', { url: pathToFileURL(arquivo).href });
  ok(await ate(`document.readyState === 'complete' && document.querySelectorAll('.fluxo').length > 0 && [...document.querySelectorAll('.fluxo')].every((f) => f.querySelector(':scope > svg.ligas path'))`), `${s}: abre e desenha as setas de todos os fluxos`);
  await parado(`[scrollY, [...document.querySelectorAll('svg.ligas')].map((g) => g.innerHTML.length)]`);
  const language = await ev('document.documentElement.lang');
  if (expectedLanguage) ok(language === expectedLanguage, s+' uses '+expectedLanguage);
  const showLabels = stringsFor(expectedLanguage ?? language).navegador.show;
  if (expectedLanguage) {
    for (const width of [390,W]) {
      await tela(width,H);
      await dorme(180);
      ok(await ev(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('button')].every(b=>b.textContent.trim() || b.getAttribute('aria-label'))`), s+' fits '+width+'px with named buttons');
    }
    await cdp('Page.reload');
    ok(await ate(`performance.getEntriesByType('navigation')[0]?.type === 'reload' && document.readyState === 'complete' && document.querySelector('.abrir-show') && [...document.querySelectorAll('.fluxo')].every(f=>f.querySelector(':scope > svg.ligas path'))`),s+' restores flows on reload');
  }
  if (SKILLS && existsSync(join(resolve(SKILLS), 'build-with-team/scripts/catalogs.mjs'))) {
    const estado = `[...document.querySelectorAll('aside[role=status]')].filter(x => x.textContent.includes('VoltAgent'))`;
    for (const largura of [W, 390]) {
      await tela(largura, H);
      ok(await ev(`${estado}.length === 1 && ${estado}.every(x => x.offsetHeight > 0 && x.scrollWidth <= x.clientWidth && x.getBoundingClientRect().right <= innerWidth)`), `${s}: consulta legível uma vez em ${largura} px`);
    }
    await tela(W, H);
    await cdp('Page.reload');
    ok(await ate(`performance.getEntriesByType("navigation")[0]?.type === "reload" && document.readyState === "complete" && ${estado}.length === 1 && [...document.querySelectorAll('.fluxo')].every(f => f.querySelector('svg.ligas path'))`), `${s}: recarregar preserva a consulta e as setas`);
    if (s === 'setup') ok(await ev("document.body.innerText.includes('Preserve o pedido em caso de falha no pagamento.')"), 'setup: orientação do Builder aparece no painel');
  }
  // as setas: a regra do arrows.js aplicada ao que cada fluxo mostra (3 fixas até o builder; do builder a cada revisor
  // que roda e dele ao "Todos PASS?", ou ao leque inteiro se ele empilha; daí ao resumo, ou ao aceite e dele ao resumo;
  // a volta do "não"; e a do "faltou", com o aceite)
  const fluxos = await ev(`[...document.querySelectorAll('.fluxo')].map((f) => {
    const leque = f.querySelector('[data-no="revs"]'), ac = f.querySelector('[data-no="aceite"]'), comAceite = !!ac && !ac.classList.contains('sai');
    const rodam = f.querySelectorAll('[data-no="rev"]:not(.sai)').length, empilha = !leque || leque.classList.contains('empilha');
    return { setas: f.querySelectorAll(':scope > svg.ligas path').length, esperado: 3 + (empilha || !rodam ? 2 : 2 * rodam) + (comAceite ? 2 : 1) + 1 + (comAceite ? 1 : 0), revs: f.querySelectorAll('[data-no="rev"]').length };
  })`) || [];
  console.log(`      ${fluxos.length} fluxos; setas por fluxo: ${fluxos.map((f) => f.setas).join(' ')}`);
  ok(fluxos.length > 0 && fluxos.every((f) => f.setas === f.esperado), `${s}: as setas de cada fluxo batem com os nós dele${fluxos.some((f) => f.setas !== f.esperado) ? ' ' + JSON.stringify(fluxos.filter((f) => f.setas !== f.esperado)) : ''}`);
  if (LIVRE) ok(fluxos.at(-1)?.revs >= 2, `${s}: o último fluxo tem revisores (${fluxos.at(-1)?.revs})`);
  else ok(fluxos.at(-1)?.revs === E.revsFinal, `${s}: o último fluxo tem ${E.revsFinal} revisores (${fluxos.at(-1)?.revs})`);
  const cartoes = await ev(`[...document.querySelectorAll('section.passo')].map((x) => x.querySelectorAll('article.cartao').length)`) || [];
  const total = cartoes.reduce((a, b) => a + b, 0);
  console.log(`      cartões por passo: ${cartoes.join(' ')}`);
  // no modo livre o número de cartões depende do time, mas o de passos que os têm não: um passo sem os dele reprova.
  // A retro fica de fora dessa conta: sem propostas ela mostra "Nada a mudar no time", sem os cartões delas
  if (LIVRE && s === 'retro') ok(total > 0, `${s}: os cartões aparecem (${cartoes.filter(Boolean).join(' + ') || 'nenhum'}, ${total} no total)`);
  else if (LIVRE) ok(cartoes.filter(Boolean).length === E.cartoes.length, `${s}: os cartões aparecem em ${E.cartoes.length} passo${E.cartoes.length > 1 ? 's' : ''} (${cartoes.filter(Boolean).join(' + ') || 'nenhum'}, ${total} no total)`);
  else ok(JSON.stringify(cartoes.filter(Boolean)) === JSON.stringify(E.cartoes), `${s}: os cartões aparecem, ${E.cartoes.join(' + ')} nos passos que os têm (na página: ${cartoes.filter(Boolean).join(' + ') || 'nenhum'}, ${total} no total)`);
  ok(await ev(`[...document.querySelectorAll('article.cartao')].every((c) => { const r = c.getBoundingClientRect(); return r.width > 100 && r.height > 40 && getComputedStyle(c).visibility !== 'hidden' && getComputedStyle(c).display !== 'none'; })`), `${s}: todos os cartões estão visíveis, com tamanho`);
  ok(await ev(`document.documentElement.scrollWidth <= innerWidth`), `${s}: sem rolagem horizontal em ${W} px`);
  // o botão do show: abre o quadro com o time do rascunho final, e fecha
  ok(await ev(`!!document.querySelector('.abrir-show') && document.getElementById('quadro-show').hidden`), `${s}: the Show button starts collapsed`);
  await toggleShow();
  const abriu = await ate(`${showNos} > 0 && !!document.querySelector('#quadro-show iframe').contentDocument.querySelector('.react-flow.pronto')`);
  const show = await ev(`({ nos: ${showNos}, botao: document.querySelector('.abrir-show')?.textContent, quadro: !document.getElementById('quadro-show').hidden, erro: !!document.querySelector('.erro-show') })`);
  ok(abriu && (LIVRE ? show?.nos >= 8 : show?.nos === E.show) && show.botao === showLabels.fechar && show.quadro && !show.erro, `${s}: o botão abre o show, com ${LIVRE ? 'os' : E.show} nós (${JSON.stringify(show)})`);
  ok(erros.length === 0, `${s}: nenhum erro nem aviso no console${erros.length ? ': ' + [...new Set(erros)].slice(0, 5).join(' | ') : ''}`);

  if (expectedLanguage) ok(await ev(`document.querySelector('.abrir-show').getAttribute('aria-expanded')==='true' && document.querySelector('#quadro-show iframe').title.trim().length>0`), s+' exposes the open state and a named frame');
  if (FOTOS && abriu) {
    // a página inteira na tela, com o show aberto; um recorte por passo, em largura fixa, e um do quadro do show
    await ev(QUIETO());
    await parado(`document.querySelector('#quadro-show iframe').contentDocument.querySelector('.react-flow__viewport')?.style.transform`);
    const altura = await ev(`document.documentElement.scrollHeight`);
    await tela(W, altura);
    await ev(`scrollTo(0, 0)`);
    ok(await parado(`[document.documentElement.scrollHeight, scrollY, [...document.querySelectorAll('svg.ligas')].map((g) => g.innerHTML.length), document.querySelector('#quadro-show iframe').contentDocument.querySelector('.react-flow__viewport')?.style.transform]`), `${s}: a página parou de mexer antes das fotos`);
    await ev(QUIETO());
    const partes = await ev(`[...document.querySelectorAll('section.passo'), document.getElementById('quadro-show')].map((e) => { const r = e.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), h: Math.round(r.height) }; })`);
    for (const [i, p] of partes.entries()) {
      const nome = i === partes.length - 1 ? `${s}-show.png` : `${s}-${String(i + 1).padStart(2, '0')}.png`;
      if (p.h < 10) { ok(false, `foto ${nome}: o recorte saiu vazio (${p.h} px)`); continue; }
      await foto(nome, { x: 0, y: p.y, width: W, height: p.h }); nFotos++;
    }
  }
  // fechar o show também funciona
  await toggleShow();
  ok(await ev(`document.getElementById('quadro-show').hidden && document.querySelector('.abrir-show').getAttribute('aria-expanded')==='false' && document.querySelector('.abrir-show').textContent === ${JSON.stringify(showLabels.abrir)}`), `${s}: um segundo clique fecha o show`);
  ok(erros.length === 0, `${s}: nenhum erro no console depois das fotos e de fechar${erros.length ? ': ' + [...new Set(erros)].slice(0, 5).join(' | ') : ''}`);
}

// ---------- o show avulso, a partir de um team.html fixo ----------
if (TEAM) {
  console.log('\nteam.html');
  if (!existsSync(TEAM)) ok(false, `o team.html existe em ${TEAM}`);
  else {
    erros = [];
    await tela(W, H);
    await cdp('Page.navigate', { url: pathToFileURL(resolve(TEAM)).href });
    ok(await ate(`!!document.querySelector('.react-flow.pronto')`), 'team.html: abre e o layout fica pronto');
    await parado(`document.querySelector('.react-flow__viewport')?.style.transform`);
    ok(erros.length === 0, `team.html: nenhum erro nem aviso no console${erros.length ? ': ' + [...new Set(erros)].slice(0, 5).join(' | ') : ''}`);
    if (FOTOS) { await ev(QUIETO(false)); ok(await parado(`document.querySelector('.react-flow__viewport')?.style.transform`), 'team.html: o show parou de mexer antes da foto'); await foto('team.png'); nFotos++; }
  }
}

if (FOTOS) console.log(`\n${nFotos} fotos em ${resolve(FOTOS)}`);
console.log(falhas.length ? `\n${falhas.length} de ${nChecagens} checagens falharam.` : `\ntudo ok: ${nChecagens} checagens em ${Object.keys(paginas).length} páginas`);
await sair(falhas.length ? 1 : 0);
