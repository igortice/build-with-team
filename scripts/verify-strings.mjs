#!/usr/bin/env node
// Dev: confere os nomes do dicionário das frases das páginas (skills/build-with-team/scripts/locales/), sem modelo.
// Todo nome que o código pede (T.a.b no node; TEXTOS.a.b nas páginas e VISUAL.a.b no visual do time, no navegador)
// existe no dicionário, e toda frase do dicionário
// é pedida em algum lugar. Um nome errado não quebra nada à vista: a página mostra "undefined" no lugar da frase, e a
// maioria das mensagens de erro não é disparada por conferência nenhuma.
// Com mais de uma língua, todas têm os mesmos nomes, cada um do mesmo tipo (frase, função com o mesmo número de
// parâmetros, lista) e, nas frases, com as mesmas lacunas {nome}. Um grupo pode valer null numa língua que não o tem
// (a conjugação, que só o português tem): os nomes dele não são cobrados nela.
// O textos/index.mjs não é dicionário: é quem escolhe a língua.
// Uso: node scripts/verify-strings.mjs. SKILL=<pasta da skill> troca a skill lida. Node 18+, sem dependências.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKILL = process.env.SKILL ?? fileURLToPath(new URL('../skills/build-with-team', import.meta.url));
const falhas = [];
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); };

// onde o código pede frases: os scripts da skill e o visual; T é o dicionário inteiro, e cada nome do navegador é um
// grupo dele: TEXTOS é o "navegador" (as páginas) e VISUAL é o "visual" (o viewer.html)
const RAIZ = { T: [], TEXTOS: ['navegador'], VISUAL: ['visual'] };
const FONTES = [
  ...readdirSync(join(SKILL, 'scripts')).filter((n) => /\.(mjs|js)$/.test(n)).map((n) => join('scripts', n)),
  ...['viewer.html'].map((n) => join('references', n)).filter((n) => existsSync(join(SKILL, n))),
];
// uma lista é uma folha: dados da língua (como os verbos da conjugação), pedidos inteiros
const folha = (v) => typeof v === 'string' || typeof v === 'function' || Array.isArray(v);
const folhasDe = (v, pre = '') => (v === null ? [] : folha(v) ? [pre] : Object.entries(v).flatMap(([k, x]) => folhasDe(x, pre ? `${pre}.${k}` : k)));
const nulosDe = (v, pre = '') => (v === null ? [pre] : folha(v) ? [] : Object.entries(v).flatMap(([k, x]) => nulosDe(x, pre ? `${pre}.${k}` : k)));
const lacunas = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const tipo = (v) => (typeof v === 'function' ? `função de ${v.length}` : Array.isArray(v) ? 'lista' : `frase{${lacunas(v)}}`);
const LINGUAS = {};

for (const lingua of readdirSync(join(SKILL, 'scripts', 'locales')).filter((n) => n.endsWith('.mjs') && n !== 'index.mjs').sort()) {
  const D = (await import(pathToFileURL(join(SKILL, 'scripts', 'locales', lingua)).href)).default;
  const folhas = folhasDe(D), usadas = new Set(), pedidos = [];
  LINGUAS[lingua] = D;
  // os grupos que vão para o navegador viajam como JSON, que joga fora uma função sem avisar: lá, só frases e listas
  const funcoesNoNavegador = ['navegador', 'visual'].flatMap((g) => folhasDe(D[g] ?? {}, g).filter((f) => typeof f.split('.').reduce((o, k) => o[k], D) === 'function'));
  ok(funcoesNoNavegador.length === 0, `${lingua}: os grupos navegador e visual só têm frases e listas${funcoesNoNavegador.length ? `; funções: ${funcoesNoNavegador.join(', ')}` : ''}`);
  ok(folhas.length > 0 && folhas.every((f) => { const v = f.split('.').reduce((o, k) => o[k], D); return typeof v === 'function' || (Array.isArray(v) ? v.length > 0 : v.trim() !== ''); }), `${lingua}: ${folhas.length} frases, nenhuma vazia`);
  for (const fonte of FONTES) {
    const codigo = readFileSync(join(SKILL, fonte), 'utf8');
    for (const m of codigo.matchAll(/(?<![\w.$])(T|TEXTOS|VISUAL)((?:\.[A-Za-z_$][\w$]*)+)/g)) {
      const partes = [...RAIZ[m[1]], ...m[2].slice(1).split('.')];
      let v = D, i = 0;
      while (i < partes.length && !folha(v) && v && Object.hasOwn(v, partes[i])) v = v[partes[i++]];
      const caminho = partes.slice(0, i).join('.');
      if (v === null) continue; // um grupo que esta língua não tem: o código só o usa quando ele existe
      // parou numa folha (o resto é método da frase, como .replace) ou num grupo inteiro passado adiante (o
      // T.navegador, que vai à página como TEXTOS): o grupo não conta como uso, cada frase dele conta quando é pedida
      if (folha(v)) usadas.add(caminho);
      else if (i < partes.length) pedidos.push(`${fonte}: ${m[0]} (não há "${partes[i]}" em ${caminho || 'o dicionário'})`);
    }
  }
  ok(pedidos.length === 0, `${lingua}: todo nome pedido no código existe${pedidos.length ? `; faltam: ${pedidos.join('; ')}` : ''}`);
  const sobram = folhas.filter((f) => !usadas.has(f));
  ok(sobram.length === 0, `${lingua}: toda frase é pedida em algum lugar${sobram.length ? `; sobram: ${sobram.join(', ')}` : ''}`);
}

// as línguas entre si: os mesmos nomes, do mesmo tipo, fora os grupos que uma delas não tem
const base = 'pt.mjs', outras = Object.keys(LINGUAS).filter((l) => l !== base);
for (const outra of outras) {
  const semGrupo = [...nulosDe(LINGUAS[base]), ...nulosDe(LINGUAS[outra])];
  const cobrada = (f) => !semGrupo.some((g) => f === g || f.startsWith(`${g}.`));
  const valor = (D, f) => f.split('.').reduce((o, k) => o?.[k], D);
  const a = folhasDe(LINGUAS[base]).filter(cobrada), b = folhasDe(LINGUAS[outra]).filter(cobrada);
  const faltam = a.filter((f) => !b.includes(f)), sobram = b.filter((f) => !a.includes(f));
  ok(faltam.length === 0 && sobram.length === 0, `${outra} tem os mesmos nomes de ${base} (${a.length})${faltam.length ? `; faltam: ${faltam.slice(0, 12).join(', ')}` : ''}${sobram.length ? `; sobram: ${sobram.slice(0, 12).join(', ')}` : ''}`);
  const outroTipo = a.filter((f) => b.includes(f) && tipo(valor(LINGUAS[base], f)) !== tipo(valor(LINGUAS[outra], f)));
  ok(outroTipo.length === 0, `${outra}: cada nome é do mesmo tipo e tem as mesmas lacunas que em ${base}${outroTipo.length ? `; diferem: ${outroTipo.slice(0, 12).map((f) => `${f} (${tipo(valor(LINGUAS[base], f))} e ${tipo(valor(LINGUAS[outra], f))})`).join('; ')}` : ''}`);
}

console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\ntudo ok');
process.exit(falhas.length ? 1 : 0);
