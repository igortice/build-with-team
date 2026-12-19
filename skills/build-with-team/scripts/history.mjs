#!/usr/bin/env node
// Build one entry from stdin using the local clock, independently of the retrospective period.
import { assertNoSecrets } from './secrets.mjs';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const twoDigits = n => String(n).padStart(2, '0');
function minute(d) {
  return d.getFullYear() + '-' + twoDigits(d.getMonth() + 1) + '-' + twoDigits(d.getDate())
    + ' ' + twoDigits(d.getHours()) + ':' + twoDigits(d.getMinutes());
}

// Preserve the original heading on correction, even after a time zone change.
export function validateStructure(isText) {
  assertNoSecrets(isText);
  const [title, ...bodyText] = isText.trim().split(/\r?\n/);
  if (!/^## (?:Retro )?\d{4}-\d\d-\d\d \d\d:\d\d\b/.test(title) ||
      !bodyText.length || bodyText.some(l => /^\s*##(?:\s|$)/.test(l))) {
    throw new Error('Expected a single history entry with a heading and a body.');
  }
  return title;
}

export function validateEntry(isText, now = new Date()) {
  const title = validateStructure(isText);
  const m = /^## (Retro )?(\d{4}-\d\d-\d\d \d\d:\d\d)( · .+)?$/.exec(title);
  if (!m || (m[1] ? m[3] : !m[3])) throw new Error('Invalid history heading.');
  const [year, month, day, hour, min] = m[2].split(/\D/).map(Number);
  if (minute(new Date(year, month - 1, day, hour, min)) !== m[2]) {
    throw new Error('Invalid local history date or time.');
  }
  if (m[2] > minute(now)) throw new Error('History timestamp is in the future. Check the local clock.');
}

export function makeEntry(mode, spec, bodyText, now = new Date()) {
  const retro = mode === 'retro' && spec === undefined;
  if (!retro && (mode !== 'build' || !spec?.trim() || /[\r\n]/.test(spec))) {
    throw new Error('Usage: history.mjs retro | build <spec>');
  }
  const title = retro ? '## Retro ' + minute(now) : '## ' + minute(now) + ' · ' + spec;
  const inputFile = title + '\n' + bodyText.trim();
  validateEntry(inputFile, now);
  return inputFile;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 4) throw new Error('Unexpected arguments.');
    console.log(makeEntry(process.argv[2], process.argv[3], readFileSync(0, 'utf8')));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}

// Keep existing imports working for callers of the original API.
export { validateStructure as validarEstrutura, validateEntry as validarEntrada, makeEntry as gerarEntrada };
