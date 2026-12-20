#!/usr/bin/env node
// Execute the command embedded in Build, in disposable Git repositories only.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { containsSecret } from '../skills/build-with-team/scripts/secrets.mjs';

const SKILL = process.env.SKILL_MD ?? fileURLToPath(new URL('../skills/build-with-team/modes/build.md', import.meta.url));
const scripts = join(dirname(SKILL),'../scripts');
const snapshotSource = readFileSync(join(scripts,'snapshot.mjs'),'utf8');
const failures = [];
const temporary = [];
process.on('exit', () => { for (const t of temporary) try { rmSync(t, { recursive: true, force: true }); } catch {} });
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL') + ' ' + msg); if (!cond) failures.push(msg); };
const finish = () => { console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall checks passed'); process.exit(failures.length ? 1 : 0); };

const source = readFileSync(SKILL, 'utf8');
const start = source.indexOf('Take the before snapshot');
const command = start < 0 ? null : source.slice(start).match(/```bash\n([\s\S]*?)```/)?.[1].trim();
ok(!!command, `Found the snapshot command in ${SKILL}`);
if (!command) finish();
ok(command.includes('$S/snapshot.mjs') && snapshotSource.includes("['hash-object','-w'"), 'Ordinary files support recovery');
if (failures.length) finish();

const git = (d, ...a) => spawnSync('git', ['-C', d, ...a], { encoding: 'utf8' });
const write = (d, f, c) => writeFileSync(join(d, f), c);
function repo() {
  const d = mkdtempSync(join(tmpdir(), 'verify-snapshot-'));
  temporary.push(d);
  git(d, 'init', '-q', '-b', 'main');
  git(d, 'config', 'user.name', 'teste'); git(d, 'config', 'user.email', 'teste@exemplo.invalid');
  write(d, 'a.txt', 'a do commit\n'); write(d, 'b.txt', 'b do commit\n'); write(d, 'some.txt', 'to delete\n');
  git(d, 'add', '.'); git(d, 'commit', '-qm', 'base');
  return d;
}
const hashOf = (snapshot, f) => snapshot.split('\n').find((l) => !l.startsWith('mode ') && l.endsWith(` ${f}`))?.slice(0, -f.length - 1);

function verify(shell) {
  const snapshot = (d) => spawnSync(shell, ['-c', command], { cwd: d, env:{...process.env,S:scripts}, encoding: 'utf8' });
  console.log(`\n== ${shell}`);

  const d = repo();
  write(d, 'a.txt', 'unstaged a\n');
  write(d, 'new file with spaces.txt', 'new text\n');
  write(d, 'relatório.md', 'accented name\n');
  write(d, 'com"aspas.txt', 'quoted file\n');
  rmSync(join(d, 'some.txt'));
  const r = snapshot(d), before = r.stdout;
  ok(r.status === 0, 'Snapshot runs');
  const a = hashOf(before, 'a.txt'), addedFile = hashOf(before, 'new file with spaces.txt');
  ok(/^[0-9a-f]{40}$/.test(a ?? ''), 'Captures uncommitted text');
  ok(/^[0-9a-f]{40}$/.test(addedFile ?? ''), 'Supports file names with spaces');
  ok(hashOf(before, 'some.txt') === 'deleted', 'Records deletions');
  ok(/^[0-9a-f]{40}$/.test(hashOf(before, 'relatório.md') ?? ''), 'Supports accented paths');
  ok(/^[0-9a-f]{40}$/.test(hashOf(before, 'com"aspas.txt') ?? ''), 'Supports double quotes in paths');

  write(d, 'a.txt', 'overwritten by reviewer\n');
  rmSync(join(d, 'new file with spaces.txt'));
  const blob = (h) => git(d, 'cat-file', 'blob', h).stdout;
  ok(blob(a) === 'unstaged a\n', 'Recovers modified text');
  ok(blob(addedFile) === 'new text\n', 'Recovers untracked text');
  write(d, 'a.txt', blob(a)); write(d, 'new file with spaces.txt', blob(addedFile));
  ok(snapshot(d).stdout === before, 'Restored content produces the same snapshot');

  if (process.platform !== 'win32') {
    const file = join(d, 'new file with spaces.txt'), mode = statSync(file).mode & 0o777;
    chmodSync(file, mode ^ 0o100);
    try {
      const after = snapshot(d);
      ok(after.status === 0 && after.stdout !== before, 'Detects an executable-bit change without a content change');
    } finally { chmodSync(file, mode); }
  }

  write(d, 'a.txt', 'edited again\n');
  const edited = snapshot(d).stdout;
  ok(edited !== before, 'Detects edits');
  git(d, 'add', 'a.txt');
  const staged = snapshot(d).stdout;
  ok(staged !== edited, 'Detects staging');
  git(d, 'commit', '-qm', 'mid-round commit');
  ok(snapshot(d).stdout !== staged, 'Detects commits');

  const marker = 'senha: ' + ['MARCADOR', 'FICTICIO', 'SEM', 'VALOR'].join('_');
  ok(containsSecret(marker), 'The secret filter recognizes the synthetic marker');
  for (const [name, content, ignored] of [
    ['.env.local', 'COR_DA_LOJA=azul\n', false],
    ['a.txt', marker, false],
    ['.env.ignored', 'COR_DA_LOJA=verde\n', true],
  ]) {
    const isolated = repo();
    writeFileSync(join(isolated, '.git/info/exclude'), '\n!.env.local\n.env.ignored\n', { flag: 'a' });
    write(isolated, name, content);
    const listing = git(isolated, 'ls-files', '-m', '-o', '--exclude-standard', '--', name);
    const id = git(isolated, 'hash-object', '--no-filters', '--', name);
    const hash = id.stdout.trim();
    const absent = () => git(isolated, 'cat-file', '-e', hash).status === 1;
    const ready = listing.status === 0 && listing.stdout.trim() === (ignored ? '' : name)
      && id.status === 0 && absent();
    ok(ready, name + ': private input is absent from the object store initially');
    if (!ready) continue;
    const result = snapshot(isolated);
    ok(result.status === 0 && readFileSync(join(isolated, name), 'utf8') === content,
      name + ': input stays intact');
    ok(absent(), name + ': private content stays out of the object store');
  }

  const extra = repo();
  const initial = snapshot(extra).stdout;
  const tracked = join(extra,'b.txt');
  const previousMode = statSync(tracked).mode & 0o777;
  git(extra,'config','core.filemode','false');
  chmodSync(tracked,previousMode ^ 0o100);
  const changed = snapshot(extra);
  ok(changed.status === 0 && changed.stdout !== initial && changed.stdout.includes(' b.txt'), 'Tracks mode changes even if core.filemode is false');
  chmodSync(tracked,previousMode);
  const target = join(extra,'.env.ignored');
  writeFileSync(join(extra,'.git/info/exclude'),'\n.env.ignored\n',{flag:'a'});
  writeFileSync(target,'synthetic link target\n');
  symlinkSync(target,join(extra,'alias.txt'));
  writeFileSync(join(extra,'bytes.dat'),Buffer.from([0,255,1,17]));
  writeFileSync(join(extra,'line\nbreak.txt'),'ordinary text');
  const protectedFiles = snapshot(extra);
  ok(protectedFiles.status === 0 && /^protected [a-f0-9]+ alias\.txt$/m.test(protectedFiles.stdout), 'Does not follow symlinks');
  ok(protectedFiles.stdout.includes('"line\\nbreak.txt"'), 'File names cannot introduce extra records');
  for (const path of ['.env.ignored','bytes.dat']) {
    const oid = git(extra,'hash-object','--no-filters','--',path).stdout.trim();
    ok(oid && git(extra,'cat-file','-e',oid).status === 1, 'No private blob for '+path);
  }

  const s = repo();
  write(s, 'a.txt', 'new untracked text\n');
  const expected = git(s, 'hash-object', 'a.txt').stdout.trim();
  const objects = join(s, '.git/objects');
  const lock = (mode) => spawnSync('chmod', ['-R', mode, objects]);
  lock('a-w');
  try {
    const t = snapshot(s);
    ok(git(s, 'cat-file', '-e', expected).status !== 0, 'Read-only Git does not store the file');
    ok(t.status === 0, 'Snapshot works with a read-only object store');
    ok(hashOf(t.stdout, 'a.txt') === expected, 'Fallback computes the same hash');
    ok(/git cat-file -e <hash>/.test(source), 'Build verifies all required blobs before restoring');
  } finally { lock('u+w'); chmodSync(objects, 0o755); }
}

for (const shell of ['bash', 'zsh']) if (spawnSync(shell, ['-c', 'true']).status === 0) verify(shell);
finish();
