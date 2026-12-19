#!/usr/bin/env node
// Check local access without logging file content or invalid JSON.
import { teamFile } from './schema.mjs';
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertNoSecrets } from './secrets.mjs';

export function safeJson(isText) {
  let dataObject;
  try { dataObject = JSON.parse(isText); }
  catch { throw new Error('JSON inválido / Invalid JSON.'); }
  assertNoSecrets(dataObject);
  return dataObject;
}

// Read only managed team configuration. Exclude environment files, seeds, client credentials and private settings.
export function checkAccess(folder) {
  const teamDir = resolve(folder);
  const projectRoot = resolve(teamDir, '../..');
  function check(dir, pattern) {
    const stat = lstatSync(dir, { throwIfNoEntry: false });
    if (!stat) return;
    if (!stat.isDirectory()) throw new Error('Expected a regular team directory.');
    for (const f of readdirSync(dir).filter(displayName => pattern.test(displayName))) {
      const path = join(dir, f);
      if (lstatSync(path).isSymbolicLink()) throw new Error('Recusado link simbólico. Refusing symbolic link. Expected a regular team file.');
      if (!lstatSync(path).isFile()) throw new Error('Expected a regular team file.');
      const isText = readFileSync(path, 'utf8');
      if (f === 'team.json') safeJson(isText);
      else assertNoSecrets(isText);
    }
  }
  const checkParent = p => {
    if (lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Refusing symbolic link: ' + p);
  };
  checkParent(dirname(teamDir));
  check(teamDir, teamFile);
  if (teamDir !== join(projectRoot, '.agents/team')) return;
  for (const dir of ['.codex', '.claude']) checkParent(join(projectRoot, dir));
  check(join(projectRoot, '.codex/agents'), /^team_[\w-]+\.toml$/);
  check(join(projectRoot, '.claude/agents'), /^team-[\w-]+\.md$/);
  check(join(projectRoot, '.build-with-team'), /^(?:historico|history)\.md$/);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: check-access.mjs <TIME>');
    checkAccess(process.argv[2]);
    console.log('OK');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}

// Keep existing imports working for callers of the original API.
export { safeJson as jsonSeguro, checkAccess as conferirAcesso };
