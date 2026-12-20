#!/usr/bin/env node
// Shared installer and Codex panel. Keep sessions and packages private outside the checkout until approved.
import { renderTeam, verifyFiles } from './team-files.mjs';
import { panelData, teamFile, v2, version, approved, readPanelHistory } from './schema.mjs';
import { validate, useLanguage } from './assemble.mjs';
import { makeBusiness } from './package.mjs';
import { proposePermissions } from './permissions.mjs';
import { assertNoSecrets } from './secrets.mjs';
import { checkAccess, safeJson } from './check-access.mjs';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { accessSync, linkSync, chmodSync, utimesSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { startPanel } from './panel.mjs';
import { validateEntry, validateStructure } from './history.mjs';

const assembler = fileURLToPath(new URL('./assemble.mjs', import.meta.url));
const TEAM_PATH = '.agents/team';
let HIST, LOCAL, BUSINESS, modern;
const folders = [
  [TEAM_PATH,teamFile],
  ['.codex/agents', /^team_[\w-]+\.toml$/],
  ['.claude/agents', /^team-[\w-]+\.md$/],
];
const failWith = message => { throw new Error(message); };
const hash = b => createHash('sha256').update(b).digest('hex');
const git = (projectRoot, ...args) => execFileSync('git', ['-C', projectRoot, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const readText = path => readFileSync(path, 'utf8');
const json = path => safeJson(readText(path));
const entryAt = path => lstatSync(path, { throwIfNoEntry: false });
const safePath = (base, displayName) => {
  let destination = base;
  for (const part of displayName.split('/')) {
    if (!part || part === '..' || part === '.' || part.includes('\\')) failWith('Invalid path.');
    destination = join(destination, part);
    if (entryAt(destination)?.isSymbolicLink()) failWith('Refusing symbolic link: ' + destination);
  }
  return destination;
};

// Resolve the storage version from the manifest, never the UI language.
function selectFormat(root, create) {
  const file = safePath(root, TEAM_PATH+'/team.md');
  if (entryAt(file) && !lstatSync(file).isFile()) failWith('Expected a regular manifest.');
  const text = entryAt(file) ? readText(file) : '';
  const header = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] || '';
  const markers = header.match(/^schema_version:.*$/gm) ?? [];
  if (markers.length && (markers.length !== 1 || markers[0].trim() !== 'schema_version: 2'))
    failWith('Unsupported schema_version.');
  modern = create || markers.length === 1;
  HIST = TEAM_PATH + (modern ? '/history.md' : '/historico.md');
  LOCAL = modern ? '.build-with-team/history.md' : '.build-with-team/historico.md';
  BUSINESS = TEAM_PATH + (modern ? '/business.md' : '/negocio.md');
  const opposite = modern ? 'historico.md' : 'history.md';
  for (const folder of [TEAM_PATH,'.build-with-team']) {
    if (entryAt(safePath(root,folder+'/'+opposite))) failWith('Mixed history formats: '+folder+'/'+opposite);
  }
}

function projectInfo() {
  const checkout = realpathSync(git(process.cwd(), 'rev-parse', '--show-toplevel'));
  const commonPath = realpathSync(git(checkout, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  const primaryText = dirname(commonPath);
  const projectRoot = !existsSync(safePath(checkout, TEAM_PATH + '/team.md')) && basename(commonPath) === '.git'
    && existsSync(join(primaryText, '.git', 'HEAD')) ? primaryText : checkout;
  const exclude = safePath(commonPath, 'info/exclude');
  return { checkout, raiz: projectRoot, exclude };
}

function accessStatus(destination) {
  while (!entryAt(destination)) destination = dirname(destination);
  try { accessSync(destination, constants.W_OK); return 'unconfirmed'; }
  catch { return 'restricted'; }
}

// Copy only managed files. The folder can also contain user settings and instructions.
function filesAt(projectRoot) {
  const listItems = new Map();
  for (const [directory, pattern] of folders) {
    const dir = safePath(projectRoot, directory);
    if (!existsSync(dir)) continue;
    for (const displayName of readdirSync(dir).sort().filter(n => pattern.test(n))) {
      const rel = directory + '/' + displayName, path = safePath(projectRoot, rel);
      if (!lstatSync(path).isFile()) failWith('Not a regular file: ' + path);
      listItems.set(rel, readFileSync(path));
    }
  }
  return listItems;
}
const signatures = listItems => Object.fromEntries([...listItems].map(([p, b]) => [p, hash(b)]).sort());
const readIfPresent = path => entryAt(path) ? readFileSync(path) : null;
const sameBytes = (a, b) => a == null ? b == null : b != null && a.equals(b);

function checkTeam(projectRoot, generate = false, requireTemplate = true) {
  const directory = safePath(projectRoot, TEAM_PATH);
  if (!existsSync(join(directory, 'team.md'))) failWith('Missing team.md');
  const runCommand = (...settings) => execFileSync(process.execPath, [assembler, directory, ...settings], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  runCommand('--conferir', ...(requireTemplate ? ['--molde'] : []));
  const dataObject = json(join(directory, 'team.json'));
  if (v2(dataObject) !== modern) failWith('Team and package formats differ.');
  for (const a of dataObject.agents) {
    if (!/^[\w-]+$/.test(a.id)) failWith('Invalid role id.');
    if ((modern ? dataObject.tools : dataObject.ferramentas).includes('claude') && !existsSync(safePath(projectRoot, '.claude/agents/team-' + a.id + '.md'))) {
      failWith('Missing Claude adapter for ' + a.id);
    }
  }
  if (generate) runCommand();
  return dataObject;
}

const title = item => item.split(/\r?\n/,1)[0].trim();
const normalizeEntry = item => item.replaceAll('\r\n','\n');
const timestampOf = item => item.match(/^## (?:Retro )?(\d{4}-\d\d-\d\d \d\d:\d\d)/)?.[1] ?? '';
function loadHistory(projectRoot) {
  const primary = safePath(projectRoot, HIST), local = safePath(projectRoot, LOCAL);
  const records = new Map(), sources = [];
  for (const path of [primary, local]) {
    const priorBytes = readIfPresent(path);
    if (!priorBytes) continue;
    const bodyText = priorBytes.toString('utf8');
    assertNoSecrets(bodyText);
    const parts = bodyText.split(/(?=^## (?:Retro )?\d{4}-\d\d-\d\d )/m);
    sources.push({path, priorBytes, parts});
    for (const item of parts) {
      const isText = item.trim(), key = title(isText);
      if (isText && records.has(key) && normalizeEntry(records.get(key)) !== normalizeEntry(isText))
        failWith('History conflict: '+primary+' / '+local);
      if (isText && !records.has(key)) records.set(key, isText);
    }
  }
  return { records, sources };
}

function readHistory(projectRoot) {
  const { records, sources } = loadHistory(projectRoot);
  return { arquivos: sources.map(s => s.path), texto: [...records.values()].sort((a,b) => timestampOf(a).localeCompare(timestampOf(b))).join('\n\n') };
}

function storeNew(path, dataObject) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, dataObject, { flag: 'wx', mode: 0o600 });
}

function prepareSession(proj, mode) {
  if (!['setup', 'update', 'retro', 'show'].includes(mode)) failWith('Expected setup, update, retro or show.');
  const { raiz: projectRoot, checkout, exclude } = proj;
  checkAccess(join(projectRoot, TEAM_PATH));
  const priorBytes = filesAt(projectRoot);
  if (mode === 'setup' && priorBytes.has(TEAM_PATH + '/team.md')) failWith('Team exists. Use update.');
  if (mode !== 'setup' && !priorBytes.has(TEAM_PATH + '/team.md')) failWith('No team. Use setup.');
  if (modern && mode === 'setup' && (priorBytes.size || entryAt(safePath(projectRoot,LOCAL))))
    failWith('Existing team files. Review occupied paths before setup.');
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'build-with-team-'));
  const stagedPackage = join(dir, modern ? 'package' : 'pacote');
  mkdirSync(stagedPackage, { mode: 0o700 });
  const info = { raiz: projectRoot, checkout, modo: mode, format:modern ? 2 : 1, anterior: signatures(priorBytes), local: hash(readIfPresent(safePath(projectRoot, LOCAL)) ?? '') };
  // Write the JSON last so its copy stays newer than the sources.
  for (const [rel, bytes] of priorBytes) {
    if (rel !== TEAM_PATH + '/team.json' && rel !== TEAM_PATH + '/team.html') storeNew(join(stagedPackage, rel), bytes);
  }
  if (priorBytes.has(TEAM_PATH + '/team.json')) storeNew(join(stagedPackage, TEAM_PATH + '/team.json'), priorBytes.get(TEAM_PATH + '/team.json'));
  const copyPath = join(stagedPackage, TEAM_PATH, 'team.json');
  if (entryAt(copyPath)) info.copiaInicial = fileVersion(copyPath);
  storeNew(join(dir, 'codex.json'), JSON.stringify(info));
  const page = join(dir, (mode === 'show' ? 'team' : mode) + '.html');
  return { dir, pacote: stagedPackage, pagina: page, raiz: projectRoot, modo: mode, acesso: Object.fromEntries(
    [TEAM_PATH, '.codex/agents', '.claude/agents'].map(p => [p, accessStatus(safePath(projectRoot, p))]).concat([['info/exclude', accessStatus(exclude)]])),
    format:info.format, historico: [HIST,LOCAL].map(rel => safePath(projectRoot,rel)).filter(existsSync) };
}

// Bind a session to one project. Never take an installation path from an editable field.
function readSession(proj, directory) {
  const dir = realpathSync(directory);
  if (dirname(dir) !== realpathSync(tmpdir()) || !/^build-with-team-[\w-]+$/.test(basename(dir))) failWith('Invalid session directory.');
  const info = json(safePath(dir, 'codex.json'));
  if (info.raiz !== proj.raiz || info.checkout !== proj.checkout || !['setup','update','retro','show'].includes(info.modo)) {
    failWith('Session does not belong to this checkout.');
  }
  if (info.format !== (modern ? 2 : 1)) failWith('Session format changed. Prepare a new draft.');
  return { dir, info, pacote: safePath(dir, modern ? 'package' : 'pacote') };
}

function fileVersion(path) {
  const st = lstatSync(path, { bigint: true });
  return [st.ino, st.mtimeNs, st.ctimeNs].join('/');
}

// Show renders a copy. While using the initial copy, check freshness against the original files.
function previewTeam(proj, s) {
  if (s.info.modo !== 'show') failWith('Expected a show session.');
  const currentItems = filesAt(proj.raiz);
  if (!isDeepStrictEqual(signatures(currentItems), s.info.anterior)) failWith('Team changed. Prepare show again.');
  const rel = TEAM_PATH + '/team.json';
  const copyPath = safePath(s.pacote, rel);
  filesAt(s.pacote); // Reject links before rendering the copy.
  if (entryAt(copyPath) && fileVersion(copyPath) === s.info.copiaInicial) checkTeam(proj.raiz, false, false);
  checkTeam(s.pacote, true, false);
  const page = safePath(s.dir, 'team.html');
  replaceFile(page, readIfPresent(page), readFileSync(safePath(s.pacote, TEAM_PATH + '/team.html')));
  return { estado: 'preview', pagina: page };
}

function checkDraft(dir, dataObject, mode, isText) {
  const raw = safeJson(isText);
  if (v2(raw) !== modern) failWith('Mismatched draft version.');
  const r = panelData(raw);
  const h = safePath(dir, modern ? 'history.json' : 'historico.json');
  if (existsSync(h)) {
    const page = readPanelHistory(json(h),modern);
    const last = page.passos.at(-1);
    if (page.skill !== mode || !['rascunho','gravado'].includes(last?.id) || !isDeepStrictEqual(last.r, r)) {
      failWith('Present the current final draft again before saving.');
    }
  }
  if (modern) {
    if (!isDeepStrictEqual(approved(raw), dataObject)) failWith('The approved draft differs from team.json.');
    return r.negocio;
  }
  const businessData = r.negocio;
  for (const k of ['consulta','negocio','entendi','fora','perguntar_base','atalho','conferir','periodo','aconteceu','propostas','escolhidas','ensaio']) delete r[k];
  for (const a of r.agents) delete a.proposta;
  if (!isDeepStrictEqual(r, dataObject)) failWith('The approved draft differs from team.json.');
  return businessData;
}

// The business document lives outside team.json. Validate its three sections separately.
function checkBusiness(dataObject, businessData, priorBytes, nextBytes) {
  if (!businessData || !nextBytes || !businessData.produto?.trim() || !Array.isArray(businessData.regras) || !Array.isArray(businessData.fora_do_escopo)) {
    failWith('Expected negocio.md and the approved business draft.');
  }
  // Compare section contents. Changing the team language leaves existing headings intact.
  const lines = isText => isText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const [marker, title, ...bodyText] = lines(nextBytes.toString('utf8'));
  const sections = [];
  for (const line of bodyText) {
    if (/^## .+/.test(line)) sections.push([]);
    else if (sections.length) sections.at(-1).push(line);
    else failWith('Unexpected text before the first section of negocio.md.');
  }
  const listItems = (items, expectedItems) => expectedItems.length
    ? isDeepStrictEqual(items, expectedItems)
    : items.length === 1 && ['Nenhuma ainda.', 'None yet.'].includes(items[0]);
  if (marker !== (modern ? '<!-- build-with-team · business · template v2 -->' : '<!-- build-with-team · negocio · molde v1 -->') || !/^# .+/.test(title) ||
      (!sameBytes(priorBytes, nextBytes) && !title.endsWith(dataObject.projeto)) || sections.length !== 3 ||
      !isDeepStrictEqual(sections[0], lines(businessData.produto)) ||
      !listItems(sections[1], businessData.regras.map((x,i) => (i + 1) + '. ' + x.trim())) ||
      !listItems(sections[2], businessData.fora_do_escopo.map(x => '- ' + x.trim()))) {
    failWith('negocio.md differs from the approved draft. Check the business template.');
  }
}

// Generate only in the private session. Report any existing package edit before replacing it.
function stageBusiness(s) {
  const r = panelData(json(safePath(s.dir, modern ? 'draft.json' : 'rascunho.json')));
  const rel = BUSINESS, destination = safePath(s.pacote, rel);
  const currentValue = readIfPresent(destination), nextValue = Buffer.from(makeBusiness(r));
  checkBusiness(r, r.negocio, currentValue, nextValue);
  if (!sameBytes(currentValue, nextValue)) {
    if ((currentValue ? hash(currentValue) : undefined) !== s.info.anterior[rel]) {
      failWith('Business file changed in the package. Review it before regenerating.');
    }
    if (currentValue) replaceFile(destination, currentValue, nextValue);
    else storeNew(destination, nextValue);
  }
  return { estado: 'staged', arquivo: rel };
}

// Keep tracked areas visible in Git, including new files.
function exclusions(projectRoot) {
  return ['.agents/team/', '.codex/agents/team_*.toml', '.claude/agents/team-*.md', '/.build-with-team/']
    .filter(l => !git(projectRoot, 'ls-files', '--', l.replace(/^\//, '')));
}

// Read Claude settings only for an explicit optional permission proposal.
const SETTINGS = '.claude/settings.local.json';
function permissions(projectRoot, s, dataObject, changes) {
  const requestText = readIfPresent(safePath(s.dir, modern ? 'permissions.json' : 'permissoes.json'));
  if (!requestText) return null;
  const path = safePath(projectRoot, SETTINGS);
  if (git(projectRoot, 'ls-files', '--', SETTINGS)) failWith('Refusing tracked Claude settings.');
  const priorBytes = readIfPresent(path);
  const config = priorBytes ? safeJson(priorBytes.toString('utf8')) : {};
  const plan = proposePermissions(panelData(dataObject), safeJson(requestText.toString('utf8')), config);
  if (plan.adicionar.length) {
    const nextBytes = Buffer.from(JSON.stringify(plan.config, null, 2) + '\n');
    changes.push({ rel: SETTINGS, path, antes: priorBytes, depois: nextBytes });
  }
  return { adicionar: plan.adicionar, assinatura: [hash(requestText), priorBytes && hash(priorBytes)] };
}

// Sign exactly what produced the displayed plan. Reopening files here could sign unseen changes.
function installationSignature(s, listItems, draftText, adjustments) {
  return hash(JSON.stringify([s.info, signatures(listItems), hash(draftText), adjustments?.assinatura]));
}

function verifyInstallation(proj, s, installing = false) {
  const { raiz: projectRoot } = proj;
  const installedFiles = filesAt(projectRoot);
  if (!isDeepStrictEqual(signatures(installedFiles), signatures(filesAt(s.pacote)))) failWith('Installation incomplete or changed.');
  const proofFile = safePath(s.dir, modern ? 'installed.json' : 'instalado.json');
  const dataObject = checkTeam(projectRoot);
  const draftText = readText(safePath(s.dir, modern ? 'draft.json' : 'rascunho.json'));
  checkDraft(s.dir, dataObject, s.info.modo, draftText);
  const pending = permissions(projectRoot, s, dataObject, []);
  const signature = installationSignature(s, installedFiles, draftText, pending);
  if (!installing && (!existsSync(proofFile) || json(proofFile).assinatura !== signature)) failWith('No verified installation for this draft.');
  if (pending && (pending.adicionar.length || !git(projectRoot, 'check-ignore', '--', SETTINGS))) {
    failWith('Claude permissions missing or settings visible to Git.');
  }
  const rules = readText(proj.exclude).split(/\r?\n/);
  for (const line of exclusions(projectRoot)) {
    if (!rules.includes(line)) failWith('Missing Git exclude: ' + line);
    const untracked = git(projectRoot, 'ls-files', '--others', '--exclude-standard', '--', line.replace(/^\//, ''));
    if (untracked) failWith('Team files outside the local Git exclude: ' + untracked);
  }
  if (installing) storeNew(proofFile, JSON.stringify({ assinatura: signature }));
  return { estado: 'installed', raiz: projectRoot, agentes: dataObject.agents.length, arquivos: installedFiles.size, carregamento: 'unverified' };
}

function planInstall(proj, s, generate) {
  const { raiz: projectRoot, exclude } = proj;
  checkAccess(join(projectRoot, TEAM_PATH));
  const previousValue = filesAt(projectRoot);
  if (!isDeepStrictEqual(signatures(previousValue), s.info.anterior) ||
      hash(readIfPresent(safePath(projectRoot, LOCAL)) ?? '') !== s.info.local) failWith('Team changed since preparation. Review a new draft.');
  const stagedPackage = filesAt(s.pacote);
  if (modern && !previousValue.size && s.info.modo !== 'setup') failWith('Missing existing team.');
  if (modern && previousValue.size) {
    const prior = previousValue.get(TEAM_PATH+'/team.json');
    if (!prior) failWith('Missing team.json. Reconcile the team before writing.');
    verifyFiles(join(projectRoot,TEAM_PATH), safeJson(prior.toString()));
  }
  checkAccess(join(s.pacote, TEAM_PATH));
  const dataObject = checkTeam(s.pacote, generate);
  const draftText = readText(safePath(s.dir, modern ? 'draft.json' : 'rascunho.json'));
  const businessData = checkDraft(s.dir, dataObject, s.info.modo, draftText);
  const hist = readHistory(projectRoot).texto;
  const updatedHistory = stagedPackage.get(HIST)?.toString('utf8') ?? '';
  if (s.info.modo === 'retro') {
    const extra = updatedHistory.slice(hist.length);
    if (!updatedHistory.startsWith(hist) || (hist && !/^\r?\n/.test(extra)) || !extra.trimStart().startsWith('## Retro ')) {
      failWith('Keep the previous history and append the new Retro entry.');
    }
    validateEntry(extra);
    if (hist.split(/\r?\n/).includes(title(extra.trim()))) failWith('This Retro heading already exists.');
  } else if (!sameBytes(previousValue.get(HIST), stagedPackage.get(HIST))) failWith('Only retro can change history during installation.');
  const businessPath = BUSINESS;
  if (businessData || s.info.modo === 'setup' || !sameBytes(previousValue.get(businessPath), stagedPackage.get(businessPath))) {
    checkBusiness(panelData(dataObject), businessData, previousValue.get(businessPath), stagedPackage.get(businessPath));
  }
  stagedPackage.set(TEAM_PATH + '/team.html', readFileSync(join(s.pacote, TEAM_PATH, 'team.html')));
  const expectedItems = new Set();
  for (const a of dataObject.agents) {
    expectedItems.add(TEAM_PATH + '/' + a.id + '.md');
    if ((modern ? dataObject.tools : dataObject.ferramentas).includes('codex')) expectedItems.add('.codex/agents/team_' + a.id.replaceAll('-', '_') + '.toml');
    if ((modern ? dataObject.tools : dataObject.ferramentas).includes('claude')) expectedItems.add('.claude/agents/team-' + a.id + '.md');
  }
  const changes = [];
  for (const rel of new Set([...previousValue.keys(), ...stagedPackage.keys()])) {
    const priorBytes = previousValue.get(rel), nextBytes = stagedPackage.get(rel);
    if (sameBytes(priorBytes, nextBytes)) continue;
    if (!/^[.]agents\/team\/(team\.(md|json|html)|negocio\.md|historico\.md|business\.md|history\.md)$/.test(rel)) {
      if (nextBytes && !expectedItems.has(rel)) failWith('Unexpected role or adapter: ' + rel);
      if (!nextBytes && expectedItems.has(rel)) failWith('Missing file: ' + rel);
    }
    changes.push({ rel, path: safePath(projectRoot, rel), antes: priorBytes, depois: nextBytes });
  }
  // Even unchanged JSON must be written after an updated role.
  const dataPath = TEAM_PATH + '/team.json';
  if (!changes.some(x => x.rel === dataPath) && changes.some(x => x.rel.startsWith(TEAM_PATH + '/') && x.rel.endsWith('.md'))) {
    changes.push({ rel: dataPath, path: safePath(projectRoot, dataPath), antes: previousValue.get(dataPath), depois: stagedPackage.get(dataPath) });
  }
  const adjustments = permissions(projectRoot, s, dataObject, changes);
  const priorBytes = readIfPresent(exclude);
  const currentValue = priorBytes?.toString('utf8') ?? '';
  const missingExclusions = exclusions(projectRoot).filter(l => !currentValue.split(/\r?\n/).includes(l));
  if (adjustments) {
    // Protect temporary files too in case installation is interrupted.
    for (const suffix of ['', '.*.tmp', '.*.tmp.original']) {
      const rule = '/' + SETTINGS + suffix;
      if (!currentValue.split(/\r?\n/).includes(rule)) missingExclusions.push(rule);
    }
  }
  if (missingExclusions.length) {
    const nextBytes = Buffer.from(currentValue + (currentValue && !currentValue.endsWith('\n') ? '\n' : '') + missingExclusions.join('\n') + '\n');
    changes.unshift({ rel: 'info/exclude', path: exclude, antes: priorBytes, depois: nextBytes });
  }
  changes.sort((a,b) => Number(a.rel === dataPath) - Number(b.rel === dataPath));
  const signature = hash(JSON.stringify([installationSignature(s, stagedPackage, draftText, adjustments), hash(priorBytes ?? ''),
    changes.map(x => [x.rel, x.depois && hash(x.depois)]).sort()]));
  return { assinatura: signature, alteracoes: changes, resumo: { estado: 'prepared', raiz: projectRoot, adicionaAoExclude: missingExclusions,
    ...(adjustments && { permissoes: adjustments.adicionar }),
    gravar: changes.filter(x => x.depois).map(x => x.rel), remover: changes.filter(x => !x.depois).map(x => x.rel) } };
}

function replaceFile(path, priorBytes, nextBytes, onApply) {
  const check = destination => {
    if (entryAt(destination)?.isSymbolicLink() || !sameBytes(readIfPresent(destination), priorBytes)) failWith('File changed: ' + path);
  };
  check(path);
  const temp = path + '.' + randomUUID() + '.tmp';
  const previousValue = temp + '.original';
  if (nextBytes) writeFileSync(temp, nextBytes, { flag: 'wx', mode: entryAt(path)?.mode ?? 0o600 });
  let moved = false;
  try {
    if (priorBytes) {
      // Check the bytes actually removed to catch edits during the write.
      renameSync(path, previousValue);
      moved = true;
      check(previousValue);
    }
    // Do not overwrite another file created between removal and replacement.
    if (nextBytes) linkSync(temp, path);
    // The replacement has happened even if temporary-file cleanup fails.
    onApply?.();
  } catch (e) {
    if (moved) {
      try { linkSync(previousValue, path); }
      catch { failWith(e.message + '\nRecover original: ' + previousValue); }
      unlinkSync(previousValue);
    }
    throw e;
  } finally {
    if (nextBytes) {
      try { unlinkSync(temp); }
      catch (e) { throw Object.assign(new Error(e.message+'\nCheck temporary file: '+temp), {pendingPath:path}); }
    }
  }
  if (moved) unlinkSync(previousValue);
}

function install(proj, s, plan) {
  const backup = mkdtempSync(join(s.dir, 'backup-'));
  const applied = [], createdDirs = [];
  for (const x of plan.alteracoes) if (x.antes) storeNew(join(backup, x.rel), x.antes);
  storeNew(join(backup, modern ? 'plan.json' : 'plano.json'), JSON.stringify(plan.resumo));
  try {
    for (const x of plan.alteracoes) {
      const folders = [];
      for (let p = dirname(x.path); !entryAt(p); p = dirname(p)) folders.unshift(p);
      for (const p of folders) { mkdirSync(p, { mode: 0o700 }); createdDirs.push(p); }
      if (x.rel === SETTINGS) {
        for (const suffix of ['', '.check.tmp', '.check.tmp.original']) {
          if (!git(proj.raiz, 'check-ignore', '--', SETTINGS + suffix)) failWith('Claude settings must stay private.');
        }
      }
      x.original = entryAt(x.path);
      replaceFile(x.path, x.antes, x.depois, () => applied.push(x));
    }
    return { ...verifyInstallation(proj, s, true), backup };
  } catch (e) {
    const failures = [];
    for (const x of applied.reverse()) {
      // An incomplete rollback must never expose private files to git.
      if (x.rel === 'info/exclude' && (failures.length || (e.pendingPath && e.pendingPath !== proj.exclude) ||
          e.message.includes('Recover original:'))) { failures.push(x.rel); continue; }
      try {
        replaceFile(x.path, x.depois, x.antes);
        if (x.original) {
          chmodSync(x.path, x.original.mode & 0o777);
          utimesSync(x.path, x.original.atimeMs / 1000, x.original.mtimeMs / 1000);
        }
      } catch { failures.push(x.rel); }
    }
    for (const p of createdDirs.reverse()) try { rmdirSync(p); } catch { failures.push(p); }
    failWith(e.message + '\nBackup: ' + backup + (failures.length ? '\nCheck rollback: ' + failures.join(', ') : ''));
  }
}

function recordEntry(projectRoot, inputFile, correctEntry) {
  if (!existsSync(safePath(projectRoot, TEAM_PATH + '/team.md'))) failWith('No team. Use setup.');
  const item = readText(inputFile).trim();
  validateStructure(item);
  const key = title(item);
  const { records, sources } = loadHistory(projectRoot);
  if (records.has(key)) {
    const replacement = normalizeEntry(item);
    if (normalizeEntry(records.get(key)) === replacement) return { estado: 'unchanged', arquivos: sources.map(s => s.path) };
    if (!correctEntry) failWith('Entry exists. Review it before using '+(modern ? '--correct.' : '--corrigir.'));
    // Reuse the bytes checked for conflicts. Replace every copy, keeping separators intact.
    const edits = [];
    for (const {path, priorBytes, parts} of sources) {
      let changed = false;
      for (const [index, part] of parts.entries()) {
        if (title(part.trim()) !== key) continue;
        const text = part.includes('\r\n') ? replacement.replaceAll('\n','\r\n') : replacement;
        parts[index] = part.replace(part.trim(), () => text);
        changed = true;
      }
      if (changed) edits.push({path, antes:priorBytes, after:Buffer.from(parts.join(''))});
    }
    const done = [];
    try {
      for (const edit of edits) replaceFile(edit.path,edit.antes,edit.after,() => done.push(edit));
    } catch (error) {
      const pending = [];
      for (const edit of done.reverse()) {
        try { replaceFile(edit.path,edit.after,edit.antes); }
        catch (rollbackError) { pending.push(edit.path + ' (' + rollbackError.message + ')'); }
      }
      if (pending.length) failWith(error.message + '\nCheck history rollback: ' + pending.join(', '));
      throw error;
    }
    return { estado:'corrected',path:edits[0].path };
  }
  if (correctEntry) failWith('No matching entry to correct.');
  validateEntry(item);
  for (const rel of [HIST, LOCAL]) {
    const path = safePath(projectRoot, rel);
    if (rel === LOCAL && !git(projectRoot, 'check-ignore', '--', rel)) failWith('Local history must be ignored by Git.');
    const priorBytes = readIfPresent(path);
    try {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const end = Buffer.from((priorBytes?.length ? '\n\n' : '') + item + '\n');
      replaceFile(path, priorBytes, Buffer.concat([priorBytes ?? Buffer.alloc(0), end]));
      return { estado: 'recorded', path };
    } catch (e) {
      if (rel !== HIST || !['EACCES','EPERM','EROFS'].includes(e.code)) throw e;
    }
  }
}

// On resume, skip opening. It would reset previous choices and consume the pending reply.
async function servePanel(proj, s) {
  const { modo: mode } = s.info;
  let page;
  if (mode === 'show') {
    page = previewTeam(proj, s).pagina;
  } else {
    page = safePath(s.dir, mode + '.html');
    const hist = safePath(s.dir, modern ? 'history.json' : 'historico.json');
    if (!entryAt(hist)) {
      if (entryAt(page) || entryAt(safePath(s.dir, modern ? 'answer.txt' : 'resposta.txt'))) failWith('Incomplete session. Check the draft before opening.');
      execFileSync(process.execPath, [join(dirname(assembler), 'step.mjs'), 'abertura', '--skill', mode], {
        cwd: proj.checkout, env: { ...process.env, SAIDA: s.dir }, encoding: 'utf8', stdio: 'pipe',
      });
    } else {
      const h = readPanelHistory(json(hist),modern);
      if (!h.codex || h.skill !== mode || !h.passos?.length) failWith('Invalid panel history.');
    }
  }
  return { estado: 'listening', modo: mode, url: await startPanel(page) };
}

// Rebuild the private package only. The original is never regenerated in place.
function stage(proj,s) {
  if (!modern || s.info.modo === 'show') failWith('Expected an editable version 2 session.');
  const draft = json(safePath(s.dir,'draft.json'));
  const view = panelData(draft);
  useLanguage(view.idioma, true);
  const issues = validate(view);
  if (issues.length) failWith(issues.join('\n'));
  const files = renderTeam(draft);
  const existing = filesAt(s.pacote);
  const previous = filesAt(proj.raiz);
  if (!isDeepStrictEqual(signatures(previous),s.info.anterior)) failWith('Team changed. Prepare a new session.');
  const prior = previous.get(TEAM_PATH+'/team.json');
  if (prior) {
    const old = safeJson(prior.toString());
    if (old.language !== draft.language && !draft.template_language &&
        (old.template_language ?? old.language) !== draft.language && draft.rewrite !== true)
      failWith('Retain the previous template_language or approve a rewrite.');
    verifyFiles(join(proj.raiz,TEAM_PATH),old);
    for (const file of renderTeam(old).keys()) {
      if (!files.has(file)) files.set(file,null);
    }
  }
  for (const [file,content] of files) {
    const current = existing.get(file);
    if (current && !previous.has(file) && current.toString() !== content) failWith('Occupied path: '+file);
    if (current && previous.has(file) && !sameBytes(current,previous.get(file)) && current.toString() !== content)
      failWith('Review changed file: '+file);
  }
  if (draft.business) {
    const current = existing.get(BUSINESS);
    let changed = !current;
    if (current) {
      try { checkBusiness(view,view.negocio,current,current); }
      catch { changed = true; }
    }
    if (changed) stageBusiness(s);
  }
  for (const [file,content] of files) {
    const path = safePath(s.pacote,file), current = existing.get(file);
    if (content === null) { if (current) replaceFile(path,current,null); continue; }
    if (current?.toString() === content) continue;
    if (current) replaceFile(path,current,Buffer.from(content));
    else storeNew(path,content);
  }
  return {status:'staged',files:[...files.keys()]};
}

function main() {
  const [command,arg,...options] = process.argv.slice(2);
  const aliases = {prepare:'preparar',panel:'painel',preview:'mostrar',business:'negocio',check:'conferir',
    ready:'pronto',install:'instalar',verify:'verificar',history:'historico',record:'anotar'};
  const action = aliases[command] ?? command;
  const flags = options.map(x => ({'--approved':'--aprovado','--remove':'--remover',
    '--permissions':'--permissoes','--correct':'--corrigir'})[x] ?? x);
  const proj = projectInfo();
  if (action === 'preparar') selectFormat(proj.raiz, command === 'prepare' && arg === 'setup');
  else if (['historico','anotar'].includes(action)) selectFormat(proj.raiz,false);
  else if (arg) {
    const dir = realpathSync(arg);
    if (dirname(dir) !== realpathSync(tmpdir()) || !/^build-with-team-[\w-]+$/.test(basename(dir))) failWith('Invalid session directory.');
    const info = json(safePath(dir,'codex.json'));
    selectFormat(proj.raiz,info.modo === 'setup' && info.format === 2);
  }
  if (action === 'preparar') return prepareSession(proj, arg);
  if (action === 'historico') return readHistory(proj.raiz);
  if (action === 'anotar') return recordEntry(proj.raiz, arg, flags.includes('--corrigir'));
  if (!['stage','negocio','conferir','pronto','instalar','verificar','mostrar','painel'].includes(action)) failWith('Expected prepare, panel, preview, business, stage, check, ready, install, verify, history or record.');
  const s = readSession(proj, arg);
  if (action === 'stage') return stage(proj,s);
  if (action === 'painel') return servePanel(proj, s);
  if (action === 'mostrar') return previewTeam(proj, s);
  if (s.info.modo === 'show') failWith('Show only allows a preview.');
  if (action === 'verificar') return verifyInstallation(proj, s);
  if (action === 'instalar' && !flags.includes('--aprovado')) failWith('Approval required.');
  if (existsSync(safePath(s.dir, modern ? 'installed.json' : 'instalado.json'))) {
    if (action === 'instalar') return verifyInstallation(proj, s);
    failWith('Session already installed. Prepare a new draft.');
  }
  if (action === 'negocio') return stageBusiness(s);
  const plan = planInstall(proj, s, action === 'conferir');
  const receipt = safePath(s.dir, modern ? 'prepared.json' : 'preparado.json');
  if (action === 'conferir') {
    const parseRecord = { assinatura: plan.assinatura };
    replaceFile(receipt, readIfPresent(receipt), Buffer.from(JSON.stringify(parseRecord)));
    return plan.resumo;
  }
  if (!existsSync(receipt) || json(receipt).assinatura !== plan.assinatura) failWith('Run '+(modern ? 'check' : 'conferir')+' and review the current package first.');
  if (action === 'pronto') return plan.resumo;
  if (plan.resumo.remover.length && !flags.includes('--remover')) failWith('Review removals and explicitly approve them first.');
  if (plan.resumo.permissoes?.length && !flags.includes('--permissoes')) {
    failWith('Review exact permissions and approve them separately before installation.');
  }
  return install(proj, s, plan);
}
// Expose the new vocabulary without translating a path, an entry or a user's text.
function cliResult(result) {
  if (!modern) return result;
  const names = {pacote:'package',pagina:'page',raiz:'root',modo:'mode',acesso:'access',
    historico:'history',estado:'status',adicionaAoExclude:'exclude',permissoes:'permissions',
    gravar:'write',remover:'remove',arquivos:'files',agentes:'agents',carregamento:'loading',
    arquivo:'file',texto:'text'};
  return Object.fromEntries(Object.entries(result).map(([key,value])=>[names[key] ?? key,value]));
}
try { console.log(JSON.stringify(cliResult(await main()))); }
catch (e) { console.error(e.stderr?.trim() || e.message); process.exitCode = 1; }
