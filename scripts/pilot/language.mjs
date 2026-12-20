#!/usr/bin/env node
// Em que língua está um texto: a fala do assistente num registro do piloto (--log) ou um arquivo (--arquivo).
// Uso: node language.mjs <pt|en> --log <log.md> [--desde N] [--desde-fala] [--min 0.7] [--mensagens]
//      node language.mjs <pt|en> --arquivo <arquivo> [--min 0.7]
// Conta as palavras que só existem numa das duas línguas, fora de bloco de código, de crases e de aspas duplas (um
// rótulo ou um nome citado não conta), e sai com 1 se a parte da língua pedida ficar abaixo do mínimo. No registro,
// cada turno do assistente com 12 palavras contadas ou mais é julgado sozinho, a partir do turno --desde; quando nenhum
// chega a 12 (respostas curtas), julga a soma dos turnos a partir do --desde, com mínimo de 8. Um registro cuja soma
// não chega a 8 reprova, e um arquivo com menos de 12 palavras contadas também: não dá para provar a língua.
// Com --desde-fala, o registro é julgado a partir do primeiro turno em que o usuário escreveu texto na língua pedida
// (uma resposta só com números ou com o comando não tem língua); sem nenhum turno assim, reprova.
// Código de saída: 0 está na língua, 1 não está ou não deu para provar, 2 uso errado.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SO = {
  pt: new Set(('que não você para com uma um das dos pela pelo isso esse essa está são foi também já só mais como quando ou se por ao na nas nos em seu sua este esta aqui depois antes sem tem vai pode quer qual'
    + ' eu nós eles meu minha nosso mas então cada sobre ainda apenas muito onde porque pelos pelas num numa aos há ser foram deve fazer faz').split(' ')),
  en: new Set(('the and of to is in that it you for with on this be are or not was will can your from have by an if which what when there here then after before without has should would these those its'
    + ' i we they want how through into but at does did my our their them about each only also been were had so').split(' ')),
};
const MINIMO_DE_PALAVRAS = 12;
// no registro, quando nenhum turno chega ao mínimo, a soma dos turnos é julgada com este mínimo
export const MINIMO_DA_SOMA = 8;

export const limpar = (t) => t.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ').replace(/"[^"\n]*"|“[^”\n]*”/g, ' ').replace(/https?:\S+/g, ' ');

export function medir(t) {
  const c = { pt: 0, en: 0 };
  for (const p of limpar(t).toLowerCase().match(/\p{L}+/gu) || []) { if (SO.pt.has(p)) c.pt++; else if (SO.en.has(p)) c.en++; }
  return c;
}

// No acompanhamento do Build, preserve o texto do link e descarte o destino e
// os blocos citados. O vocabulário extra só vale para a checagem por mensagem.
const prosa = texto => limpar(texto).replace(/^\s*>.*$/gm, ' ').replace(/\]\([^)\n]*\)/g, ']');
export function medirMensagem(texto) {
  const fala = prosa(texto);
  const c = medir(fala);
  c.pt += (fala.match(/\b(?:vou|abrir|navegador|conferir|página|agora|testes|passaram|corrigindo)\b/giu) ?? []).length;
  c.en += (fala.match(/\b(?:now|running|passed|ready|opening|checking|browser|page|fixing)\b/giu) ?? []).length;
  return c;
}

// os turnos do assistente no registro do piloto: [{ n, texto }]
export function turnos(log) {
  const r = []; let at = null;
  for (const l of log.split('\n')) {
    const m = l.match(/^## Turno (\d+) · (.*)$/);
    if (m) { at = /^usuário(\s|$)/.test(m[2]) ? null : { n: Number(m[1]), texto: '' }; if (at) r.push(at); continue; }
    if (/^## Fim:/.test(l)) { at = null; continue; }
    if (at) at.texto += `${l}\n`;
  }
  return r;
}

// o número do primeiro turno em que o usuário escreveu texto na língua pedida, ou null. As aspas contam aqui: é fala dele.
export function primeiraFala(log, lingua) {
  const outra = lingua === 'pt' ? 'en' : 'pt'; let at = null; const falas = [];
  for (const l of log.split('\n')) {
    const m = l.match(/^## Turno (\d+) · (.*)$/);
    if (m) { at = /^usuário(\s|$)/.test(m[2]) ? { n: Number(m[1]), texto: '' } : null; if (at) falas.push(at); continue; }
    if (/^## Fim:/.test(l)) { at = null; continue; }
    if (at) at.texto += `${l}\n`;
  }
  for (const f of falas) {
    const c = { pt: 0, en: 0 };
    for (const p of f.texto.toLowerCase().match(/\p{L}+/gu) || []) { if (SO.pt.has(p)) c.pt++; else if (SO.en.has(p)) c.en++; }
    if (c[lingua] >= 2 && c[lingua] > c[outra]) return f.n;
  }
  return null;
}

// { julgado, ok, parte, palavras }
export function julgar(texto, lingua, min, minimoDePalavras = MINIMO_DE_PALAVRAS) {
  const c = medir(texto), palavras = c.pt + c.en;
  if (palavras < minimoDePalavras) return { julgado: false, ok: false, parte: null, palavras };
  const parte = c[lingua] / palavras;
  return { julgado: true, ok: parte >= min, parte, palavras };
}

function principal() {
  const [lingua, ...a] = process.argv.slice(2);
  const opcao = (n) => { const i = a.indexOf(n); return i < 0 ? undefined : a[i + 1]; };
  const log = opcao('--log'), arquivo = opcao('--arquivo'), min = Number(opcao('--min') ?? 0.7), desdeFala = a.includes('--desde-fala');
  let desde = Number(opcao('--desde') ?? 1);
  if (!SO[lingua] || (log === undefined) === (arquivo === undefined) || !(min > 0 && min <= 1) || !(desde >= 1)) {
    console.error('Uso: node language.mjs <pt|en> --log <log.md> [--desde N] [--desde-fala] [--min 0.7] | --arquivo <arquivo> [--min 0.7]');
    process.exitCode = 2; return;
  }
  const pct = (p) => `${Math.round(p * 100)}%`;
  if (arquivo !== undefined) {
    const j = julgar(readFileSync(arquivo, 'utf8'), lingua, min);
    if (!j.julgado) { console.log(`${arquivo}: só ${j.palavras} palavra(s) contada(s), não dá para provar a língua`); process.exitCode = 1; return; }
    console.log(`${arquivo}: ${pct(j.parte)} em ${lingua} (${j.palavras} palavras contadas; mínimo ${pct(min)})`);
    if (!j.ok) process.exitCode = 1;
    return;
  }
  let julgados = 0;
  const registro = readFileSync(log, 'utf8');
  if (desdeFala) {
    const n = primeiraFala(registro, lingua);
    if (n === null) { console.log(`o usuário não escreveu texto em ${lingua} em nenhum turno: não dá para provar a língua`); process.exitCode = 1; return; }
    desde = Math.max(desde, n);
    console.log(`o usuário escreveu em ${lingua} pela primeira vez no turno ${n}; julgo a partir do turno ${desde}`);
  }
  const lidos = turnos(registro).filter((t) => t.n >= desde);
  if (a.includes('--mensagens')) {
    // Uma atualização breve ou o resumo podem mudar de língua dentro do mesmo
    // turno. Exija quatro sinais e pelo menos 80% na outra língua para não
    // penalizar um rótulo isolado nem ocultar a troca por uma palavra local.
    const outra = lingua === 'pt' ? 'en' : 'pt';
    const conferir = (turno, c) => {
      if (turno >= desde && c[outra] >= 4 && c[outra] >= 4 * c[lingua]) {
        console.log('turno ' + turno + ': mensagem em ' + outra + ', esperado ' + lingua);
        process.exitCode = 1;
      }
    };
    const arquivo = log + '.idioma.jsonl';
    if (existsSync(arquivo)) {
      for (const linha of readFileSync(arquivo, 'utf8').split('\n').filter(Boolean)) {
        const c = JSON.parse(linha);
        conferir(c.turno, c);
      }
    }
    for (const t of lidos) {
      conferir(t.n, medirMensagem(t.texto));
      t.texto = prosa(t.texto);
    }
  }
  for (const t of lidos) {
    const j = julgar(t.texto, lingua, min);
    if (!j.julgado) { console.log(`turno ${t.n}: só ${j.palavras} palavra(s) contada(s), não julgo`); continue; }
    julgados++;
    console.log(`turno ${t.n}: ${pct(j.parte)} em ${lingua} (${j.palavras} palavras contadas)${j.ok ? '' : ` · ABAIXO do mínimo de ${pct(min)}`}`);
    if (!j.ok) process.exitCode = 1;
  }
  if (julgados) return;
  // respostas curtas: nenhum turno chega ao mínimo sozinho, e a soma deles, com um mínimo menor, decide
  const soma = julgar(lidos.map((t) => t.texto).join('\n'), lingua, min, MINIMO_DA_SOMA);
  if (!soma.julgado) {
    console.log(`nenhum turno do assistente julgado a partir do turno ${desde}, e a soma deles tem só ${soma.palavras} palavra(s) contada(s) (mínimo ${MINIMO_DA_SOMA}): não dá para provar a língua`);
    process.exitCode = 1; return;
  }
  console.log(`nenhum turno chega a ${MINIMO_DE_PALAVRAS} palavras contadas; julguei a soma dos turnos a partir do turno ${desde}: ${pct(soma.parte)} em ${lingua} (${soma.palavras} palavras contadas)${soma.ok ? '' : ` · ABAIXO do mínimo de ${pct(min)}`}`);
  if (!soma.ok) process.exitCode = 1;
}

const souOPrincipal = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (souOPrincipal) principal();
