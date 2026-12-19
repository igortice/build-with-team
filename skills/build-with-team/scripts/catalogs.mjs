// Only public catalog requests. No credentials, disk writes or project data.
// List categories by default. Use --summary with public names for excerpts.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { containsSecret } from './secrets.mjs';

const sources = [
  { client: 'claude', repo: 'awesome-claude-code-subagents', ext: 'md' },
  { client: 'codex', repo: 'awesome-codex-subagents', ext: 'toml' },
];

// Return literal excerpts with complete review items whenever possible.
// The caller can request the full definition by its public name.
function excerpt(bodyText) {
  const limit = 900;
  if (bodyText.length <= limit) return bodyText;
  const lines = bodyText.split(/\r?\n/);
  const blocks = [];
  let fence;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const marker = line.match(/^(\x60{3,}|~{3,})/)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker === fence) fence = undefined;
      continue;
    }
    if (fence || !/\b(checklist|checks|focus on|audit elements|quality standards):?$/i.test(line)) continue;
    const items = [];
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    while (j < lines.length && /^[-*] /.test(lines[j])) items.push(lines[j++]);
    if (items.length) blocks.push([line, ...items]);
  }
  let isText = '';
  for (const [title, ...items] of blocks) {
    let block = '';
    for (const item of items) {
      const nextItem = (block || title) + '\n' + item;
      if (isText.length + nextItem.length + (isText ? 1 : 0) > limit) break;
      block = nextItem;
    }
    if (block) isText += (isText ? '\n' : '') + block;
  }
  if (isText) return isText;
  const start = bodyText.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '');
  const end = start.lastIndexOf('\n');
  return end > 0 ? start.slice(0, end) : start;
}

async function readText(url, limit, requestFn, signal) {
  const res = await requestFn(url, { signal, redirect: 'error', credentials: 'omit' });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error('HTTP ' + res.status);
  }
  const blocks = [];
  let tamanho = 0;
  for await (const block of res.body) {
    tamanho += block.length;
    if (tamanho > limit) throw new Error('size');
    blocks.push(block);
  }
  return JSON.parse(Buffer.concat(blocks).toString('utf8'));
}

// Extract text only. Never execute TOML or use it as local configuration.
function codexInstructions(isText) {
  const field = isText.match(/^[ \t]*developer_instructions[ \t]*=[ \t]*/m);
  if (!field) return;
  const fieldValue = isText.slice(field.index + field[0].length);
  const block = fieldValue.match(/^("""|''')([\s\S]*?)\1[ \t]*(?:#.*)?$/m);
  if (block?.index === 0) return block[2];
  const line = fieldValue.split(/\r?\n/, 1)[0];
  const simple = line.match(/^(?:"((?:[^"\\]|\\.)*)"|'([^']*)')[ \t]*(?:#.*)?$/);
  if (simple) return simple[2] ?? JSON.parse('"' + simple[1] + '"');
}

async function lookupSource({ client: clientKey, repo, ext }, names, requestFn, signal, summary) {
  const api = 'https://api.github.com/repos/VoltAgent/' + repo + '/git/';
  const sourceText = 'https://github.com/VoltAgent/' + repo;
  try {
    const tree = await readText(api + 'trees/main?recursive=1', 1024 * 1024, requestFn, signal);
    if (tree.truncated || !Array.isArray(tree.tree)) throw new Error('tree');
    const index = new Map(), selected = [];
    for (const item of tree.tree) {
      if (item.type !== 'blob' || !['100644', '100755'].includes(item.mode) || !/^[0-9a-f]{40}$/.test(item.sha)) continue;
      const m = /^categories\/([\w-]+)\/([\w-][\w.-]*)\.(md|toml)$/.exec(item.path);
      if (!m || m[3] !== ext || m[2].toLowerCase() === 'readme') continue;
      const [, area, displayName] = m;
      if (!index.has(area)) index.set(area, []);
      index.get(area).push(displayName);
      if (names.has(displayName)) selected.push({ name: displayName, path: item.path, sha: item.sha });
    }
    if (!index.size) throw new Error('index');
    if (!names.size) return { client: clientKey, source: sourceText, status: 'ok', index: Object.fromEntries(index) };

    const definitions = [], failures = [];
    for (const { name: displayName, path: safePath, sha } of selected) {
      try {
        // Use only the blob ID from the same repository listing.
        const blob = await readText(api + 'blobs/' + sha, 128 * 1024, requestFn, signal);
        if (blob.sha !== sha || blob.encoding !== 'base64') throw new Error('blob');
        const isText = Buffer.from(blob.content, 'base64').toString('utf8');
        const bodyText = ext === 'md'
          ? isText.match(/^---\r?\n[\s\S]+?\r?\n---\r?\n([\s\S]+)/)?.[1]
          : codexInstructions(isText);
        if (!bodyText?.trim() || containsSecret(bodyText)) throw new Error('definition');
        const integral = bodyText.trim();
        const externalReference = summary ? excerpt(integral) : integral;
        definitions.push({ name: displayName, link: sourceText + '/blob/main/' + safePath, sha, reference: externalReference,
          ...(summary && { excerpt: externalReference !== integral }) });
      } catch {
        failures.push(displayName);
      }
    }
    return { client: clientKey, source: sourceText, status: failures.length ? 'partial' : 'ok', definitions, failures,
      missing: [...names].filter(n => !selected.some(s => s.name === n)) };
  } catch (e) {
    return { client: clientKey, source: sourceText, status: 'unavailable', reason: signal.aborted ? 'timeout' :
      /^HTTP \d{3}$/.test(e.message) ? e.message : 'network-or-invalid-index' };
  }
}

export async function lookup(names = [], requestFn = fetch, { summary = false } = {}) {
  const limit = AbortSignal.timeout(20000);
  const unique = new Set(names);
  return Promise.all(sources.map(f => lookupSource(f, unique, requestFn, limit, summary)));
}

// The legacy API keeps its original result shape. Only translate known fields.
export async function consultar(names = [], requestFn = fetch, {resumo = false} = {}) {
  const results = await lookup(names,requestFn,{summary:resumo});
  return results.map(({client,source,status,index,definitions,failures,missing,reason}) => ({
    cliente:client, fonte:source, estado:({unavailable:'indisponivel',partial:'parcial'})[status] ?? status,
    ...(index && {indice:index}), ...(reason && {motivo:reason}),
    ...(definitions && {falhas:failures,ausentes:missing,definicoes:definitions.map(({name,link,sha,reference,excerpt})=>({
      nome:name, link, sha, referenciaExterna:reference, ...(excerpt !== undefined && {recorte:excerpt}),
    }))}),
  }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const args = process.argv.slice(2);
  const summary = args[0] === '--summary';
  const result = args[0] === '--resumo' ? await consultar(args.slice(1),fetch,{resumo:true})
    : await lookup(summary ? args.slice(1) : args, fetch, {summary});
  console.log(JSON.stringify(result));
}
