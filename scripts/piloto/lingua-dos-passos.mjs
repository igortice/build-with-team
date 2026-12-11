#!/usr/bin/env node
// Confere a língua dos passos da página do setup num cenário em outra língua: os passos rodados a partir do turno em que
// o usuário digitou texto pela primeira vez têm o idioma no rascunho (a página deles sai nessa língua). Os de antes não
// contam: a língua do time é a do texto que o usuário digitou (references/comum.md, "The team's language"), e o comando
// e um número não são texto. Sem esse recorte, o usuário simulado que só responde "1" faz o começo do setup sair em
// português, pela regra, e o contrato acusava a skill.
//
// node lingua-dos-passos.mjs <log>.md <historico.json> <prefixo do idioma, como en>
//   Lê o <log>.md (os turnos do usuário) e o <log>.md.ferramentas.jsonl (em que turno cada passo.mjs <id> rodou).
//   Sai 0 e diz o que contou; sai 1 e lista os passos sem o idioma; sai 1 se o usuário não digitou texto em turno nenhum,
//   porque então o cenário não prova a língua da página.
import { readFileSync } from 'node:fs';

const [log, historico, prefixo] = process.argv.slice(2);
if (!log || !historico || !prefixo) { console.log('uso: lingua-dos-passos.mjs <log>.md <historico.json> <prefixo do idioma>'); process.exit(2); }
const sair = (codigo, frase) => { console.log(frase); process.exit(codigo); };

// o texto de cada turno do usuário; o primeiro é o comando que abre o cenário
const turnos = [];
let atual = null;
for (const l of readFileSync(log, 'utf8').split('\n')) {
  const m = l.match(/^## Turno (\d+) · (.*)$/);
  if (m) { atual = /^usuário/.test(m[2]) ? { n: Number(m[1]), texto: '' } : null; if (atual) turnos.push(atual); continue; }
  if (/^## /.test(l)) atual = null;
  else if (atual) atual.texto += `${l}\n`;
}
// texto digitado: uma palavra de três letras ou mais, fora do comando da skill e do nome do modo que vem com ele
// ("/build-with-team setup" não é texto; "/build-with-team charge a flat fee" é)
const digitou = turnos.find((t) => /\p{L}{3,}/u.test(t.texto.replace(/(^|\s)[/$][\w-]+(\s+(setup|update|retro|show)\b)?/g, ' ')));
if (!digitou) sair(1, 'o usuário não digitou texto em turno nenhum: o cenário não prova a língua da página');

// o turno da última vez que cada passo rodou, pelo log de ferramentas
const turnoDe = {};
for (const l of readFileSync(`${log}.ferramentas.jsonl`, 'utf8').split('\n')) {
  if (!l.trim()) continue;
  let c; try { c = JSON.parse(l); } catch { continue; }
  const entrada = typeof c.entrada === 'string' ? c.entrada : JSON.stringify(c.entrada ?? '');
  for (const m of entrada.matchAll(/passo\.mjs["']?\s+([a-z][\w-]*)/g)) turnoDe[m[1]] = c.turno;
}
const passos = JSON.parse(readFileSync(historico, 'utf8')).passos ?? [];
const re = new RegExp(`^${prefixo}`, 'i');
const depois = passos.filter((p) => (turnoDe[p.id] ?? Infinity) >= digitou.n);
const sem = depois.filter((p) => !re.test(p.r?.idioma || '')).map((p) => p.id);
const antes = passos.filter((p) => !depois.includes(p)).map((p) => p.id);
const resumo = `o usuário digitou texto no turno ${digitou.n}; ${depois.length} passo(s) dali em diante${antes.length ? `, ${antes.length} antes (${antes.join(', ')})` : ''}`;
if (sem.length) sair(1, `passos da página rodados depois de o usuário digitar texto e gravados sem o idioma ${prefixo} no rascunho: ${sem.join(', ')} (${resumo})`);
sair(0, `todos com o idioma ${prefixo}: ${resumo}`);
