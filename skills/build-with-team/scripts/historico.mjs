#!/usr/bin/env node
// Gera uma única entrada a partir do corpo recebido pela entrada padrão.
// Claude e Codex usam o relógio local. A hora da gravação independe do período da retro.
import { exigirSemSegredos } from './segredos.mjs';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dois = n => String(n).padStart(2, '0');
function minuto(d) {
  return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate())
    + ' ' + dois(d.getHours()) + ':' + dois(d.getMinutes());
}

// Uma correção precisa preservar o cabeçalho original, mesmo após troca de fuso.
export function validarEstrutura(texto) {
  exigirSemSegredos(texto);
  const [titulo, ...corpo] = texto.trim().split(/\r?\n/);
  if (!/^## (?:Retro )?\d{4}-\d\d-\d\d \d\d:\d\d\b/.test(titulo) ||
      !corpo.length || corpo.some(l => /^\s*##(?:\s|$)/.test(l))) {
    throw new Error('Expected a single history entry with a heading and a body.');
  }
  return titulo;
}

export function validarEntrada(texto, agora = new Date()) {
  const titulo = validarEstrutura(texto);
  const m = /^## (Retro )?(\d{4}-\d\d-\d\d \d\d:\d\d)( · .+)?$/.exec(titulo);
  if (!m || (m[1] ? m[3] : !m[3])) throw new Error('Invalid history heading.');
  const [ano, mes, dia, hora, min] = m[2].split(/\D/).map(Number);
  if (minuto(new Date(ano, mes - 1, dia, hora, min)) !== m[2]) {
    throw new Error('Invalid local history date or time.');
  }
  if (m[2] > minuto(agora)) throw new Error('History timestamp is in the future. Check the local clock.');
}

export function gerarEntrada(modo, spec, corpo, agora = new Date()) {
  const retro = modo === 'retro' && spec === undefined;
  if (!retro && (modo !== 'build' || !spec?.trim() || /[\r\n]/.test(spec))) {
    throw new Error('Usage: historico.mjs retro | build <spec>');
  }
  const titulo = retro ? '## Retro ' + minuto(agora) : '## ' + minuto(agora) + ' · ' + spec;
  const entrada = titulo + '\n' + corpo.trim();
  validarEntrada(entrada, agora);
  return entrada;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 4) throw new Error('Unexpected arguments.');
    console.log(gerarEntrada(process.argv[2], process.argv[3], readFileSync(0, 'utf8')));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
