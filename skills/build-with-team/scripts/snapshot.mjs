#!/usr/bin/env node
// Run from the checkout root. A snapshot never stages files or changes the index.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {containsSecret} from './secrets.mjs';

const git = (args, input) => execFileSync('git', ['--no-optional-locks', ...args], {
  input, encoding:'buffer', maxBuffer:64*1024*1024, stdio:['pipe','pipe','pipe'],
});
const text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const output = [];
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex');
const sensitivePath = /(?:^|\/)(?:\.env(?:$|[.-])|\.ssh(?:\/|$)|\.aws(?:\/|$)|\.gnupg(?:\/|$)|\.npmrc$|\.netrc$|\.pypirc$|\.docker\/config\.json$|\.git-credentials$|(?:private[-_]?key|secrets?|credentials?|id_(?:rsa|dsa|ecdsa|ed25519))(?:$|[./_-]))|\.(?:key|pem|p12|pfx|kdbx|jks|keystore)$/i;
const printable = path => /[\x00-\x1f\x7f]/.test(path) ? JSON.stringify(path) : path;

function capture(path) {
  const name = printable(path);
  const absolute = resolve(path);
  let fd;
  try {
    if (realpathSync(dirname(absolute)) !== dirname(absolute)) throw new Error('Linked ancestor');
    const stat = lstatSync(absolute,{bigint:true});
    const mode = (stat.mode & 0o777n).toString(8);
    output.push('mode '+mode+' '+name);
    // Never open a link, device, known private path or oversized file.
    if (sensitivePath.test(path) || !stat.isFile() || stat.nlink !== 1n || stat.size > 8n*1024n*1024n) {
      const stamp = [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
      output.push('protected '+fingerprint(stamp)+' '+name);
      return;
    }
    fd = openSync(absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const opened = fstatSync(fd,{bigint:true});
    if (stat.ino !== opened.ino || stat.dev !== opened.dev || stat.ctimeNs !== opened.ctimeNs)
      throw new Error('File changed');
    const bytes = readFileSync(fd);
    if (fstatSync(fd,{bigint:true}).ctimeNs !== opened.ctimeNs) throw new Error('File changed');
    let privateContent = true;
    try {
      const source = text.decode(bytes);
      privateContent = source.includes('\0') || containsSecret(source);
      if (!privateContent && /^\s*[\[{]/.test(source)) {
        try { privateContent = containsSecret(JSON.parse(source)); } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      }
    } catch { /* Do not store undecodable or unscannable data. */ }
    if (privateContent) {
      output.push('protected '+fingerprint(bytes)+' '+name);
      return;
    }
    // Pass the inspected buffer to git hash-object -w. Never reopen a path after screening.
    let hash;
    try { hash = git(['hash-object','-w','--no-filters','--stdin'],bytes); }
    catch { hash = git(['hash-object','--no-filters','--stdin'],bytes); }
    output.push(hash.toString().trim()+' '+name);
  } catch (error) {
    output.push((error.code === 'ENOENT' && fd === undefined ? 'deleted' : 'unreadable')+' '+name);
  } finally { if (fd !== undefined) closeSync(fd); }
}

try {
  if (git(['rev-parse','--show-prefix']).toString().trim()) throw new Error('Run at checkout root');
  output.push(git(['rev-parse','HEAD']).toString().trim());
  const index = git(['diff','--cached','--raw','--no-ext-diff','--no-abbrev']).toString().trimEnd();
  if (index) output.push(index);
  const paths = text.decode(git(['-c','core.fileMode=true','ls-files','-z','-m','-o','--exclude-standard']));
  for (const path of new Set(paths.split('\0').filter(Boolean))) capture(path);
  console.log(output.join('\n'));
} catch {
  console.error('Snapshot incomplete. Check the repository root, file names and Git access.');
  process.exitCode=1;
}
