// Optional project-local permissions require separate approval. Complex commands keep their normal prompts.
import { assertNoSecrets } from './secrets.mjs';

const git = new Set([
  'git status', 'git status --porcelain', 'git status --porcelain -uall',
  'git branch --show-current', 'git rev-parse HEAD', 'git rev-parse --show-toplevel',
  'git diff', 'git diff --stat', 'git diff --check', 'git diff --cached --raw',
  'git ls-files', 'git log -1 --oneline',
]);
const isObject = x => x && typeof x === 'object' && !Array.isArray(x);
const abortWithMessage = () => { throw new Error('Invalid optional Claude permissions. Leave them out and use normal prompts.'); };

function commands(dataObject) {
  const possible = new Set([...dataObject.builder.validar, ...(dataObject.builder.validar_final ?? [])]);
  const acceptanceReview = dataObject.agents.find(a => a.tipo === 'aceite');
  for (const item of acceptanceReview?.como ?? []) {
    if (!/^(?:-\s*)?(?:Ligar|Onde|Desligar|Start|Where|Stop):/i.test(item.trim())) continue;
    for (const m of item.matchAll(/\x60([^\x60\r\n]+)\x60/g)) possible.add(m[1]);
  }
  return possible;
}

export function proposePermissions(dataObject, requestText, config) {
  if (!dataObject.ferramentas.includes('claude') || dataObject.builder.allowlist !== true ||
      !Array.isArray(requestText) || !requestText.length || !isObject(config)) abortWithMessage();
  const permissions = config.permissions === undefined ? {} : config.permissions;
  if (!isObject(permissions)) abortWithMessage();
  const currentItems = permissions.allow === undefined ? [] : permissions.allow;
  if (!Array.isArray(currentItems) || currentItems.some(x => typeof x !== 'string')) abortWithMessage();
  const allowed = commands(dataObject);
  const additions = [];
  for (const cmd of new Set(requestText)) {
    if (typeof cmd !== 'string') abortWithMessage();
    assertNoSecrets(cmd);
    // Exclude wildcards, expansions, redirects, general interpreters and free text.
    const literal = /^(?:(?:npm|pnpm|yarn) (?:test|run [\w][\w:-]*)|make [\w][\w-]*|node (?:--check (?:\.\/)?\w[\w./-]*\.[cm]?js|(?:--test|(?:\.\/)?\w[\w./-]*\.[cm]?js)(?: \w[\w./:-]*)*))$/.test(cmd);
    if (!git.has(cmd) && !(allowed.has(cmd) && literal && !cmd.includes('..') && !/[\r\n]/.test(cmd))) abortWithMessage();
    const rule = 'Bash(' + cmd + ')';
    if (!currentItems.includes(rule)) additions.push(rule);
  }
  return {
    adicionar: additions,
    config: { ...config, permissions: { ...permissions, allow: [...currentItems, ...additions] } },
  };
}

// Keep existing imports working for callers of the original API.
export { proposePermissions as proporPermissoes };
