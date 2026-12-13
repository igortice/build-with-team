#!/usr/bin/env node
// Dev: confere um team.html do /build-with-team show em Chrome headless, via CDP.
// Uso: node scripts/verificar-show.mjs <arquivo team.html> [--offline]
// --offline: o Chrome roda com a rede bloqueada (DNS desligado), para provar que a página abre sem internet.
// Os números esperados saem dos dados embutidos na própria página. Os prints ficam numa pasta temporária.
// Os textos de tela esperados saem do dicionário da skill (scripts/textos/), na língua do lang da página, e não do
// bloco #textos da própria página: a conferência compara a tela com o dicionário.
// CHROME=<caminho> troca o executável (padrão: o Google Chrome do macOS). SKILL=<pasta da skill> troca a skill lida.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKILL = process.env.SKILL ?? fileURLToPath(new URL('../skills/build-with-team', import.meta.url));
const { textosDe } = await import(pathToFileURL(join(SKILL, 'scripts', 'textos', 'index.mjs')).href);
// preenche as lacunas {nome} de uma frase do dicionário, como o frasear(...).join('') do viewer.html
const frasear = (s, v) => s.split(/\{(\w+)\}/).map((p, i) => (i % 2 ? v[p] : p)).filter((p) => p !== '').join('');
// o painel usa text-transform, e o innerText segue o CSS: os rótulos dele se comparam sem diferenciar maiúsculas
const tem = (txt, s) => txt.toLowerCase().includes(s.toLowerCase());

const args = process.argv.slice(2);
const offline = args.includes('--offline');
const arquivo = args.find((a) => !a.startsWith('--'));
if (!arquivo || !existsSync(arquivo)) {
  console.error('Uso: node scripts/verificar-show.mjs <arquivo team.html> [--offline]');
  process.exit(2);
}
const url = pathToFileURL(resolve(arquivo)).href;
const tmp = mkdtempSync(join(tmpdir(), 'verificar-show-'));
const shots = join(tmp, 'prints'); mkdirSync(shots);
const perfil = join(tmp, 'perfil');
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1440,900',
  ...(offline ? ['--host-resolver-rules=MAP * ~NOTFOUND'] : []),
  'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => chrome.kill());
chrome.on('error', (e) => { console.error(`Não consegui abrir o Chrome headless (${e.message}). Defina CHROME=<caminho do executável>.`); process.exit(2); });

const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const falhas = [];
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); };

let alvo;
for (let i = 0; i < 75 && !alvo; i++) {
  await dorme(200);
  try {
    const porta = readFileSync(join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    alvo = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).find((t) => t.type === 'page');
  } catch {}
}
if (!alvo) { console.error('Não consegui falar com o Chrome headless.'); process.exit(2); }
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const pend = new Map(); const erros = []; const pedidos = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) erros.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) erros.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  if (m.method === 'Network.requestWillBeSent' && /^(https?|wss?):/.test(m.params.request.url)) pedidos.push(m.params.request.url);
});
const cdp = (method, params = {}) => new Promise((r) => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const foto = async (nome) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, nome + '.png'), Buffer.from(r.result.data, 'base64')); };
const mouse = (type, x, y, extra = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
const clica = async (x, y) => { await mouse('mouseMoved', x, y, { button: 'none' }); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
const centro = (sel) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const clicaEm = async (sel) => { const [x, y] = await centro(sel); await clica(x, y); };
const no = (id) => `.react-flow__node[data-id="${id}"]`;
const esperaPronto = async () => { for (let i = 0; i < 75; i++) { if (await ev(`!!document.querySelector('.react-flow.pronto')`)) return true; await dorme(200); } return false; };
const tela = (w, h, celular = false) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: celular ? 2 : 1, mobile: celular });
// quantos nós estão inteiros dentro do palco
const nosVisiveis = () => ev(`(() => { const p = document.querySelector('.palco').getBoundingClientRect(); return [...document.querySelectorAll('.react-flow__node')].filter((n) => { const r = n.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1 && r.top >= p.top - 1 && r.bottom <= p.bottom + 1; }).length; })()`);

await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable'); await cdp('Network.enable');
await tela(1440, 900);
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
await cdp('Page.navigate', { url });
ok(await esperaPronto(), `abre${offline ? ' com a rede bloqueada' : ''} e o layout fica pronto`);
await dorme(800);

// ---------- o que a página deveria mostrar, a partir dos dados dela ----------
const D = await ev(`JSON.parse(document.getElementById('dados').textContent)`);
// o dicionário da língua da página: pt-BR (ou sem lang) é o português, outra língua é o inglês, como no textosDe
const T = textosDe(await ev(`document.documentElement.lang`));
const V = T.visual;
const AJUSTAR = `.rodape button[title=${JSON.stringify(V.rodape.ajustar)}]`;
const APROXIMAR = `.rodape button[title=${JSON.stringify(V.rodape.aproximar)}]`;
const PROXIMO = `.passo-bts button[aria-label=${JSON.stringify(V.simulacao.proximo)}]`;
const passoDe = (n) => frasear(V.simulacao.passo, { n, total: D.simulacao.length });
// a fala que o viewer mostra numa língua sem conjugação: o `fala` do nó ou, sem ele, as frases do papel como estão
// (falaDe do viewer.html); o cod() do viewer troca as crases por <code>, e o textContent vem sem elas
const falaComoNosDados = (n) => (n.fala || ((n.papel || '').match(/(?:[^.]|\.(?=\S))+\.?/g) || []).map((f) => f.trim()).filter(Boolean).join(' ')).split('`').join('');
const FIXOS = ['voce', 'aprova', 'builder', 'pass', 'resumo'];
const agents = D.nos.filter((n) => !FIXOS.includes(n.id));
// o aceite não revisa a mudança: fica numa linha só dele, entre o "Todos PASS?" e o resumo
const revisores = agents.filter((n) => n.tipo !== 'produz' && n.tipo !== 'aceite').map((n) => n.id);
const lentes = agents.filter((n) => n.tipo === 'lente');
const doBuilder = D.arestas.filter(([s, t]) => s === 'builder' || t === 'builder').length;
console.log(`dados: ${agents.length} agents + Builder + ${FIXOS.length - 1} fixos = ${D.nos.length} nós, ${D.arestas.length} arestas, ${D.simulacao.length} passos`);

ok(await ev(`document.querySelectorAll('.react-flow__node').length`) === D.nos.length, `renderiza ${D.nos.length} nós`);
ok(await ev(`document.querySelectorAll('.react-flow__edge').length`) === D.arestas.length, `renderiza ${D.arestas.length} arestas`);
// abertura: o fluxo inteiro, se couber legível; senão o topo dele, em zoom de leitura
const zoomAgora = () => ev(`Number(document.querySelector('.react-flow__viewport').style.transform.match(/scale\\(([\\d.]+)\\)/)[1])`);
const vista = () => ev(`(() => { const m = document.querySelector('.react-flow__viewport').style.transform.match(/translate\\(([-\\d.]+)px, ([-\\d.]+)px\\) scale\\(([\\d.]+)\\)/); return { x: +m[1], y: +m[2], z: +m[3] }; })()`);
const mesmaVista = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.z - b.z) < 0.002;
// nós cobertos pelos cartões do topo
const sobTopo = () => ev(`(() => { const t = [...document.querySelectorAll('.topo .flut, .rodape .flut')].map((e) => e.getBoundingClientRect()); return [...document.querySelectorAll('.react-flow__node, .rotulo')].filter((n) => { const r = n.getBoundingClientRect(); return t.some((c) => r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top); }).map((n) => n.dataset.id || n.textContent); })()`);
const ab = { z: await zoomAgora(), v: await nosVisiveis(), sob: await sobTopo() };
ok(ab.v === D.nos.length && ab.z <= 1 && ab.sob.length === 0, `abre com o fluxo inteiro na tela, sem cartão nem rótulo sob os cantos (${JSON.stringify(ab)})`);
const topo = await ev(`({ skill: document.querySelector('.topo h1 .skill')?.textContent, proj: document.querySelector('.topo h1 .proj')?.textContent, fatos: [...document.querySelectorAll('.topo .fatos li')].map((li) => !!li.querySelector('svg')), marca: document.querySelectorAll('.topo .ic-projeto svg circle').length })`);
ok(topo.skill === V.topo.marca &&topo.proj === D.projeto && topo.marca === 5 && topo.fatos.length === 2 && topo.fatos.every(Boolean),
  `o topo mostra a marca, "Build with team" e o projeto, e as etiquetas com ícone (${JSON.stringify(topo)})`);
const cores = [...new Set(D.nos.filter((n) => !['voce', 'decide'].includes(n.tipo)).map((n) => (n.id === 'builder' ? 'builder' : n.tipo === 'aceite' ? 'revisa' : n.tipo)))].length;
ok(await ev(`document.querySelectorAll('.rodape .chave li').length`) === cores, `o rodapé traz a legenda das ${cores} cores do time`);
await foto('0-abertura');
// os cartões mostram o que é cada agent
const cards = await ev(`[...document.querySelectorAll('.cartao:not(.passo-no)')].map((e) => ({ id: e.closest('.react-flow__node').dataset.id, rosto: !!e.querySelector('.rosto .olhos'), pisca: getComputedStyle(e.querySelector('.rosto .olhos') || e).animationName, fala: e.querySelector('.fala')?.textContent || '', ver: !!e.querySelector('.ver'), listas: e.querySelectorAll('.lista, .chips-c').length, txt: e.innerText }))`);
ok(cards.length === agents.length + 1 && cards.every((c) => c.rosto && c.fala && c.ver), `os ${agents.length + 1} cartões mostram o rosto do agent, a fala e o "Ver tudo"`);
// a primeira pessoa é do português (o grupo conjugacao do dicionário); numa língua sem ele, o cartão mostra a fala como está nos dados
const falaCerta = (c) => c.fala === falaComoNosDados(D.nos.find((n) => n.id === c.id));
ok(cards.every((c) => (V.conjugacao ? /^Eu /.test(c.fala) : falaCerta(c))), `cada agent se apresenta em primeira pessoa (${cards.map((c) => c.fala.split(' ').slice(0, 3).join(' ')).join(' | ')})`);
ok(cards.every((c) => /^pisca(-duplo)?$/.test(c.pisca)) && cards.some((c) => c.pisca === 'pisca-duplo'), `os rostos piscam, cada um no seu ritmo, alguns com piscada dupla (${[...new Set(cards.map((c) => c.pisca))].join(', ')})`);
ok(cards.every((c) => c.listas === 0), 'o cartão traz só o fundamental: listas e skills ficam no painel');
ok(cards.filter((c) => agents.find((a) => a.id === c.id)?.tipo === 'lente').every((c) => (V.conjugacao ? c.fala.startsWith('Eu entro quando') : falaCerta(c))), 'o cartão de cada lente diz quando ela entra');
await clicaEm(AJUSTAR); await dorme(900);
ok(await nosVisiveis() === D.nos.length, '"Ajustar à tela" mostra o fluxo inteiro');
ok(await ev(`document.querySelectorAll('.react-flow__background').length`) === 1 && await ev(`!document.querySelector('.react-flow__minimap, .react-flow__controls')`), 'fundo pontilhado, sem o MiniMap e sem os controles da biblioteca');
ok(await ev(`document.querySelectorAll('.rodape .zoom button').length`) === 3 && await ev(`(() => { const b = [...document.querySelectorAll('.rodape .zoom button')].map((e) => e.getBoundingClientRect()); const i = document.querySelector('.rodape .info').getBoundingClientRect(); return b.every((r, k) => k === 0 || r.top >= b[k - 1].bottom - 1) && b[0].left >= i.right; })()`), 'o zoom fica numa coluna no canto, separado da legenda');
ok(await ev(`document.querySelectorAll('.cartao.t-lente').length`) === lentes.length, `${lentes.length} lentes com o cartão de lente`);
if (lentes.length) ok(await ev(`getComputedStyle(document.querySelector('.cartao.t-lente')).borderTopStyle`) === 'dashed', 'lente com borda tracejada');
const fila = await ev(`(() => { const r = ${JSON.stringify(revisores)}.map(id => document.querySelector('.react-flow__node[data-id="' + id + '"]').getBoundingClientRect()); const b = document.querySelector('${no('builder')}').getBoundingClientRect(); return { mesmaLinha: r.every(x => Math.abs(x.top - r[0].top) < 1), mesmaAltura: r.every(x => Math.abs(x.height - r[0].height) < 1), centro: (r[0].left + r.at(-1).right) / 2, centroB: b.left + b.width / 2, semSobrepor: r.every((x, i) => i === 0 || x.left >= r[i-1].right) }; })()`);
ok(fila.mesmaLinha && fila.semSobrepor && Math.abs(fila.centro - fila.centroB) < 2, `revisores numa linha centrada sob o builder (${JSON.stringify(fila)})`);
ok(fila.mesmaAltura, 'cartões da linha dos revisores com a mesma altura');
const volta = await ev(`(() => { const p = document.querySelector('.react-flow__edge-volta .react-flow__edge-path').getBoundingClientRect(); return { pl: p.left, cl: Math.min(...${JSON.stringify(revisores)}.map(id => document.querySelector('.react-flow__node[data-id="' + id + '"]').getBoundingClientRect().left)) }; })()`);
ok(volta.pl < volta.cl - 10, `volta contorna os revisores pela esquerda (${JSON.stringify(volta)})`);
ok(await ev(`[...document.querySelectorAll('.rotulo')].map(e => e.textContent).join('|')`) === (agents.some((n) => n.tipo === 'aceite') ? [T.montar.modelo.setas.sim, T.montar.modelo.setas.resultadoAceite, T.montar.modelo.setas.nao, T.montar.modelo.setas.faltou] : [T.montar.modelo.setas.sim, T.montar.modelo.setas.nao]).join('|'),'rótulos "sim" e da volta, e os do aceite no time que o tem');
// a volta sai da pílula do "Todos PASS?" (e não da borda invisível do nó, de 340 px) e chega ao cartão do builder
const pontas = await ev(`(() => {
  const path = document.querySelector('.react-flow__edge-volta .react-flow__edge-path'), m = path.getScreenCTM(), L = path.getTotalLength();
  const tela = (d) => { const q = path.getPointAtLength(d); return { x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f }; };
  const pil = document.querySelector('.react-flow__node[data-id="pass"] .pilula').getBoundingClientRect();
  const bld = document.querySelector('.react-flow__node[data-id="builder"] .cartao').getBoundingClientRect();
  const perto = (p, r) => Math.abs(p.x - r.left) < 8 && p.y > r.top - 4 && p.y < r.bottom + 4;
  const [a, b] = [tela(0), tela(L)];
  return { pilula: perto(a, pil) || perto(b, pil), builder: perto(a, bld) || perto(b, bld), a, b, pil: { l: pil.left, t: pil.top, b: pil.bottom } };
})()`);
ok(pontas?.pilula && pontas.builder, `a volta sai da pílula do "Todos PASS?" e chega ao builder (${JSON.stringify(pontas)})`);
ok(await ev(`document.querySelectorAll('.particula animateMotion').length`) === D.arestas.length && await ev(`!document.querySelector('.react-flow__edge.e-sim')`), 'em repouso, partículas correm em todas as arestas');
// nenhuma seta passa por um selo de modelo, nem por baixo de um cartão que não é o dela
const cruzam = await ev(`(() => {
  const dentro = (q, r, m = 0) => q.x > r.left + m && q.x < r.right - m && q.y > r.top + m && q.y < r.bottom - m;
  const selos = [...document.querySelectorAll('.cartao .modelo')].map((e) => e.getBoundingClientRect());
  const cartoes = [...document.querySelectorAll('.react-flow__node')].map((e) => [e.dataset.id, e.getBoundingClientRect()]);
  const achados = new Set();
  for (const p of document.querySelectorAll('.react-flow__edge-path')) {
    const g = p.closest('.react-flow__edge'), id = g.getAttribute('data-id') || g.dataset.testid, [s, t] = id.split('->');
    const m = p.getScreenCTM(), L = p.getTotalLength();
    for (let i = 0; i <= 300; i++) {
      const q = p.getPointAtLength((L * i) / 300).matrixTransform(m);
      if (selos.some((r) => dentro(q, r))) achados.add(id + ' cruza um selo');
      for (const [cid, r] of cartoes) if (cid !== s && cid !== t && dentro(q, r, 2)) achados.add(id + ' passa sob ' + cid);
    }
  }
  return [...achados];
})()`);
ok(Array.isArray(cruzam) && cruzam.length === 0, `nenhuma seta cruza um selo de modelo ou passa sob outro cartão${cruzam?.length ? ': ' + cruzam.join('; ') : ''}`);
await foto('1-claro');

// hover no builder destaca as arestas dele
const [bx, by] = await centro(no('builder'));
await mouse('mouseMoved', bx, by, { button: 'none' }); await dorme(400);
ok(await ev(`document.querySelectorAll('.react-flow__edge.e-hl').length`) === doBuilder, `hover no builder destaca as ${doBuilder} arestas dele`);
ok(await ev(`getComputedStyle(document.querySelector('${no('builder')} .rosto .olhos')).animationName`) === 'pisca-um', 'o bot pisca quando o mouse entra no cartão');
const vivas = await ev(`(() => { const raiz = getComputedStyle(document.documentElement).getPropertyValue('--builder').trim(); const hl = [...document.querySelectorAll('.react-flow__edge.e-hl')]; const cor = (e) => getComputedStyle(e.querySelector('.particula')).fill; const amb = (c) => { const x = document.createElement('i'); x.style.color = c; document.body.append(x); const v = getComputedStyle(x).color; x.remove(); return v; }; return { comParticula: hl.every((e) => e.querySelector('.particula animateMotion')), naCor: hl.every((e) => cor(e) === amb(raiz)), dimSem: !document.querySelector('.react-flow__edge.e-dim .particula'), rapidas: hl.every((e) => e.querySelector('animateMotion').getAttribute('dur') === '1.6s') }; })()`);
ok(vivas.comParticula && vivas.naCor && vivas.dimSem && vivas.rapidas, `no foco, as setas do builder correm mais rápido na cor dele e as outras param (${JSON.stringify(vivas)})`);
await mouse('mouseMoved', 5, 300, { button: 'none' }); await dorme(300);
ok(await ev(`document.querySelectorAll('.react-flow__edge.e-hl, .react-flow__edge.e-dim').length`) === 0, 'sair do hover limpa o destaque');
await mouse('mouseMoved', 5, 5, { button: 'none' }); await dorme(300);
const olhar = await ev(`getComputedStyle(document.querySelector('.cartao .rosto .pup')).translate`);
ok(/^-[\d.]+px -[\d.]+px$/.test(olhar), `os olhos dos bots seguem o mouse (mouse no canto de cima à esquerda: ${olhar})`);

// clique abre o painel
const rev = agents.find((n) => n.tipo === 'revisa');
const vista0 = await vista();
await clicaEm(no(rev.id)); await dorme(800);
const foco = await ev(`(() => { const r = document.querySelector('${no(rev.id)}').getBoundingClientRect(); const p = document.querySelector('.painel').getBoundingClientRect(); const pa = document.querySelector('.palco').getBoundingClientRect(); return { cx: Math.round(r.left + r.width / 2), livre: Math.round((pa.left + p.left) / 2), dentro: r.left >= pa.left && r.right <= p.left && r.top >= pa.top && r.bottom <= pa.bottom, rodapeLivre: [...document.querySelectorAll('.rodape .flut')].map((e) => e.getBoundingClientRect()).every((c) => !(p.left < c.right && p.right > c.left && p.top < c.bottom && p.bottom > c.top)) }; })()`);
const v1 = await vista();
ok(foco.dentro && foco.rodapeLivre && Math.abs(foco.cx - foco.livre) < 40 && v1.z > vista0.z, `o cartão clicado vem para o centro da área livre, mais perto (${JSON.stringify({ ...foco, antes: vista0.z, depois: v1.z })})`);
ok(await ev(`!!document.querySelector('.painel.aberto')`), `clique em "${rev.titulo}" abre o painel`);
const txt = await ev(`document.querySelector('.painel').innerText`);
ok(tem(txt, V.painel.oQueFaz) && tem(txt, V.painel.cuidaDe) && (!rev.skills.length || txt.includes(rev.skills[0].n)) && tem(txt, V.painel.responde) && (!rev.regras.length || tem(txt, V.painel.regras)),'painel mostra o que faz, cuida de, skills, responde e regras');
if (rev.skills.some((s) => s.rede)) ok(await ev(`!!document.querySelector('.painel .sk.rede')`), 'skill de rede destacada');
if (rev.regras.length) {
  ok(await ev(`!document.querySelector('.painel .d-regras').open`), 'regras começam recolhidas');
  await ev(`document.querySelector('.painel .d-regras summary').scrollIntoView({ block: 'center' })`); await dorme(150);
  await clicaEm('.painel .d-regras summary'); await dorme(200);
  ok(await ev(`document.querySelector('.painel .d-regras').open`), 'regras abrem ao clicar');
}
await foto('2-painel');
await clicaEm('.painel .chip-no'); await dorme(300);
ok(await ev(`document.querySelector('.painel h2').textContent`) === T.montar.modelo.builder.titulo,'chip "recebe de" leva ao Builder');
ok(await ev(`[...document.querySelectorAll('.react-flow__node.selected')].map((n) => n.dataset.id).join()`) === 'builder', 'o anel de seleção acompanha o painel');
const b = D.nos.find((n) => n.id === 'builder');
const tb = await ev(`document.querySelector('.painel').innerText`);
ok(tb.includes(b.modelo) && tb.includes(b.exigido ? V.painel.eExigido : V.painel.naoExigido) && tem(tb, V.painel.validar) && b.validar.every((c) => tb.includes(c))
  && tem(tb, V.painel.sempreParar) && b.sempre_parar.every((c) => tb.includes(c.replace(/`/g, ''))) && tem(tb, V.painel.modeloSessao),
  'painel do Builder mostra o modelo, se é exigido, o validar e o sempre parar');
const vf = b.validar_final || [];
ok(vf.length ? tem(tb, V.painel.validarCadaRodada) && tem(tb, V.painel.validarFinal) && vf.every((c) => tb.includes(c)) : !tem(tb, V.painel.validarFinal),
  vf.length ? 'painel do Builder separa o validar de cada rodada e o do fim' : 'painel do Builder sem validar-final mostra só o Validar, como antes');
await foto('2b-builder');
if (lentes.length) {
  await ev(`[...document.querySelectorAll('.painel .chip-no')].find((b) => b.textContent.includes(${JSON.stringify(lentes[0].titulo)})).click()`); await dorme(700);
  const tl = await ev(`document.querySelector('.painel').innerText`);
  ok(tem(tl, V.painel.entraQuando) && tem(tl, V.painel.oQueCheca),'painel da lente mostra "Entra quando" e "O que checa"');
}
await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await dorme(800);
ok(await ev(`!document.querySelector('.painel.aberto')`), 'Esc fecha o painel');
const vFim = await vista();
ok(mesmaVista(vFim, vista0), `fechar o painel volta à vista de antes do clique (${JSON.stringify({ antes: vista0, depois: vFim })})`);

// arrastar move o nó e não abre o painel
const antes = await ev(`document.querySelector('${no('resumo')}').style.transform`);
const [rx, ry] = await centro(no('resumo'));
await mouse('mouseMoved', rx, ry, { button: 'none' }); await mouse('mousePressed', rx, ry);
for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', rx + i * 12, ry + i * 3, { buttons: 1 }); await dorme(16); }
await mouse('mouseReleased', rx + 120, ry + 30); await dorme(400);
ok(await ev(`document.querySelector('${no('resumo')}').style.transform`) !== antes, 'arrastar move o nó');
ok(await ev(`!document.querySelector('.painel.aberto')`), 'arrastar não abre o painel');
await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
await dorme(200);
ok(await ev(`document.querySelectorAll('.react-flow__node').length`) === D.nos.length, 'Backspace não apaga cartões');

// zoom pelos controles, reorganizar e ajustar ao redimensionar
const z0 = await ev(`document.querySelector('.react-flow__viewport').style.transform`);
await clicaEm(APROXIMAR); await dorme(400);
ok(await ev(`document.querySelector('.react-flow__viewport').style.transform`) !== z0, 'botão Aproximar muda o zoom');
await clicaEm(AJUSTAR); await dorme(900);
ok(await ev(`document.querySelector('${no('resumo')}').style.transform`) === antes, 'Ajustar à tela devolve o layout calculado');
for (let i = 0; i < 3; i++) { await clicaEm(APROXIMAR); await dorme(300); }
const antesResize = await zoomAgora();
await tela(1100, 720); await dorme(1000);
const re = { z: await zoomAgora(), v: await nosVisiveis() };
ok(re.v === D.nos.length && re.z !== antesResize, `redimensionar a janela volta a mostrar o fluxo inteiro (zoom ${antesResize} → ${JSON.stringify(re)})`);
await tela(1440, 900); await dorme(1000);

// simulação: os passos, um a um
await clicaEm('.bt-sim'); await dorme(900);
ok(await ev(`document.querySelector('.passo.on .passo-num')?.textContent`) === passoDe(1), 'simulação começa no passo 1');
ok(await ev(`(() => { const p = document.querySelector('.passo').getBoundingClientRect(); return [...document.querySelectorAll('.rodape .flut')].map((e) => e.getBoundingClientRect()).every((c) => !(p.left < c.right && p.right > c.left && p.top < c.bottom && p.bottom > c.top)); })()`), 'a caixa da simulação não cobre o rodapé');
ok(await ev(`document.querySelector('.cartao.aceso')?.closest('.react-flow__node').dataset.id`) === D.simulacao[0].nos[0], `passo 1 acende "${D.simulacao[0].nos[0]}"`);
await dorme(3000);
ok(await ev(`document.querySelector('.passo-num').textContent`) === passoDe(2), 'avança sozinha para o passo 2');
const v2 = D.simulacao[1].via[0].join('->');
ok(await ev(`document.querySelectorAll('.react-flow__edge.e-sim').length`) === 1 && await ev(`!!document.querySelector('.react-flow__edge.e-sim[data-id="${v2}"], [data-testid="rf__edge-${v2}"].e-sim')`), `passo 2 anima a aresta ${v2}`);
const passos = [];
// o passo em que os revisores trabalham, tirado dos dados: nele se conferem as lentes que dormem e os rostos
const iRev = D.simulacao.findIndex((p, k) => k > 0 && p.nos.includes('revisor-codigo'));
ok(iRev > 0, `a simulação tem o passo dos revisores (${iRev + 1})`);
for (let i = 1; i < D.simulacao.length; i++) {
  await dorme(500);
  const s = D.simulacao[i];
  const r = await ev(`({ num: document.querySelector('.passo-num').textContent, txt: document.querySelector('.passo p').textContent, acesos: [...document.querySelectorAll('.cartao.aceso')].map(c => c.closest('.react-flow__node').dataset.id).sort(), sim: document.querySelectorAll('.react-flow__edge.e-sim').length, feitos: document.querySelectorAll('.cartao.feito').length })`);
  const certo = r.num === passoDe(i + 1) && r.txt === s.txt && JSON.stringify(r.acesos) === JSON.stringify([...s.nos].sort()) && r.sim === (s.via || []).length;
  passos.push(certo ? 'ok' : `passo ${i + 1}: ${JSON.stringify(r)}`);
  if (i === iRev) {
    await foto('3-simulacao');
    const dormem = [...new Set(D.simulacao.slice(0, i + 1).flatMap((p) => p.dormem || []))]; // acumulado, como no visual
    const zz = await ev(`[...document.querySelectorAll('.cartao.dorme')].map((c) => ({ id: c.closest('.react-flow__node').dataset.id, z: getComputedStyle(c.querySelector('.zz')).display, olhos: getComputedStyle(c.querySelector('.rosto .olhos')).transform }))`);
    ok(zz.length === dormem.length && zz.every((c) => dormem.includes(c.id) && c.z === 'block' && c.olhos !== 'none'),
      `as lentes que a mudança não toca dormem, de olhos fechados e com o z (${zz.map((c) => c.id).join(', ') || 'nenhuma'})`);
    const rostos = await ev(`({ trabalha: [...document.querySelectorAll('.cartao.aceso .rosto .pup')].map((e) => getComputedStyle(e).animationName), fechados: [...document.querySelectorAll('.cartao.feito .rosto .olhos')].map((e) => getComputedStyle(e).transform) })`);
    ok(rostos.trabalha.length > 0 && rostos.trabalha.every((a) => a === 'trabalha') && rostos.fechados.length > 0 && rostos.fechados.every((t) => t !== 'none'),
      `na simulação, quem trabalha olha de um lado para o outro e quem terminou fecha os olhos (${JSON.stringify(rostos)})`);
  }
  if (i < D.simulacao.length - 1) await clicaEm(PROXIMO);
}
ok(passos.every((p) => p === 'ok'), `simulação percorre os ${D.simulacao.length} passos com o texto, os nós acesos e as arestas certas${passos.some((p) => p !== 'ok') ? ': ' + passos.filter((p) => p !== 'ok').join(' | ') : ''}`);
ok(await ev(`document.querySelector(${JSON.stringify(PROXIMO)}).disabled`), 'no último passo, "próximo" fica desligado');
await clicaEm('.passo-bts .fim'); await dorme(500);
ok(await ev(`!document.querySelector('.passo.on') && !document.querySelector('.cartao.aceso')`), 'Fechar encerra a simulação');

// mover um cartão pelo teclado: o aviso do leitor de tela sai em pt-BR
const tecla = async (key, vk) => {
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: vk });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: vk });
};
await ev(`document.querySelector('${no(agents[0].id)}').focus()`);
await tecla('Enter', 13); await dorme(700);
await tecla('ArrowRight', 39); await dorme(300);
const aviso = await ev(`document.querySelector('[id^="react-flow__aria-live"]')?.textContent || ''`);
// o começo do aviso do dicionário, até o lado (no português, "Cartão movido para a direita")
const movido = V.leitor.movido.slice(0, V.leitor.movido.indexOf('{lado}') + '{lado}'.length);
ok(aviso.startsWith(frasear(movido, { lado: V.leitor.direita })), `mover um cartão pelo teclado avisa em pt-BR (${aviso})`);
await tecla('Escape', 27); await dorme(800);

// textos em pt-BR, inclusive os de leitor de tela da biblioteca. Numa página em inglês, as frases do dicionário são
// inglês de propósito: ali se procuram as frases padrão da biblioteca (as do bundle da React Flow) e se confere que as
// descrições do leitor de tela são as do dicionário
const ingles = await ev(`(() => {
  const textos = [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title]')].flatMap((e) => [e.getAttribute('aria-label'), e.getAttribute('title')])].join('\\n');
  if (${JSON.stringify(!/^pt\b/.test(T.lang))}) {
    const desc = [...document.querySelectorAll('[id^="react-flow__node-desc"]')].map((e) => [e.textContent, ${JSON.stringify(V.leitor.no)}])
      .concat([...document.querySelectorAll('[id^="react-flow__edge-desc"]')].map((e) => [e.textContent, ${JSON.stringify(V.leitor.aresta)}]));
    return [...(textos.match(/Press enter or space to select|press delete to remove|Edge from|Moved selected node|React Flow/gi) || []),
      ...desc.filter(([t, d]) => t !== d).map(([t]) => 'descrição do leitor de tela fora do dicionário: ' + t)];
  }
  return textos.match(/\\b(Press|select|delete|attribution|controls|mini map|zoom in|zoom out|fit view|toggle|Loading|Close|Next|Previous|Moved|Edge from)\\b/gi) || [];
})()`);
ok(ingles.length === 0, `sem texto em inglês na página${ingles.length ? ': ' + [...new Set(ingles)].join(', ') : ''}`);
ok(await ev(`!document.querySelector('.react-flow__attribution')`), 'sem crédito da biblioteca no rodapé');

// tema escuro
await clicaEm('.bt-tema'); await dorme(500);
ok(await ev(`document.documentElement.dataset.theme === 'dark' && !!document.querySelector('.react-flow.dark')`), 'botão troca para o tema escuro (colorMode da React Flow)');
await clicaEm(no(agents[0].id)); await dorme(600);
await foto('4-escuro');

// o painel do app: estreito, com mouse, e muda de tamanho sem disparar o evento resize. Em cada largura, o fluxo
// inteiro fica na área visível ao abrir e depois de a área mudar de tamanho
const semResize = (await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('resize', (e) => e.stopImmediatePropagation(), true)` })).result.identifier;
for (const [w, outra] of [[420, 640], [640, 1280], [1280, 420]]) {
  await tela(w, 800); await cdp('Page.reload'); await esperaPronto(); await dorme(1200);
  const abre = { v: await nosVisiveis(), sob: await sobTopo() };
  await tela(outra, 800); await dorme(1200);
  const depois = { v: await nosVisiveis(), sob: await sobTopo() };
  ok([abre, depois].every((x) => x.v === D.nos.length && x.sob.length === 0),
    `painel do app, sem o evento resize: em ${w} px abre com o fluxo inteiro na tela, e também ao passar para ${outra} px (${JSON.stringify({ abre, depois })})`);
}
await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: semResize });

// celular: tela estreita e de toque
await tela(390, 844, true);
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await cdp('Page.reload'); await esperaPronto(); await dorme(1500);
ok(await ev(`document.documentElement.dataset.theme`) === 'dark', 'tema escolhido sobrevive ao recarregar');
ok(await ev(`document.documentElement.scrollWidth <= innerWidth`), 'celular: sem rolagem horizontal');
const inicio = await ev(`(() => { const p = document.querySelector('.palco').getBoundingClientRect(); const r = document.querySelector('.react-flow__node[data-id="${D.nos[0].id}"]').getBoundingClientRect(); const z = Number(document.querySelector('.react-flow__viewport').style.transform.match(/scale\\(([\\d.]+)\\)/)[1]); return { zoom: z, topo: Math.round(r.top - p.top), fimTopo: Math.round(document.querySelector('.topo').getBoundingClientRect().bottom - p.top), esq: Math.round(r.left), dir: Math.round(r.right) }; })()`);
const inteiros = await nosVisiveis();
ok(inicio.zoom >= 0.9 && inicio.topo >= inicio.fimTopo && inicio.topo < inicio.fimTopo + 40 && inicio.esq >= 0 && inicio.dir <= 390 && inteiros < D.nos.length,
  `celular: abre no começo do fluxo com zoom legível (${JSON.stringify(inicio)}, ${inteiros} de ${D.nos.length} nós na tela)`);
await foto('5-celular');
await clicaEm(no(D.nos[1].id)); await dorme(700);
const sheet = await ev(`(() => { const r = document.querySelector('.painel.aberto')?.getBoundingClientRect() || {}; return { l: r.left, r: r.right, b: r.bottom, t: r.top }; })()`);
ok(sheet.l >= 0 && sheet.r <= 390 && sheet.b <= 844 && sheet.t > 200, `celular: painel vira folha de baixo (${JSON.stringify(sheet)})`);
await foto('6-celular-painel');
await clicaEm('.painel .fechar'); await dorme(500);
await clicaEm('.bt-sim'); await dorme(1200);
await foto('7-celular-simulacao');

ok(erros.length === 0, 'console sem erros nem avisos' + (erros.length ? ': ' + erros.join(' || ') : ''));
ok(pedidos.length === 0, `nenhum pedido à rede${pedidos.length ? ': ' + [...new Set(pedidos)].join(', ') : ''}`);
if (offline) {
  const bloqueada = await ev(`fetch('https://esm.sh/', { mode: 'no-cors' }).then(() => false, () => true)`);
  ok(bloqueada, 'a rede está bloqueada de fato (fetch para esm.sh falha)');
}
ws.close();
console.log(`\nprints em ${shots}`);
console.log(falhas.length ? `${falhas.length} falha(s)` : 'tudo ok');
process.exit(falhas.length ? 1 : 0);
