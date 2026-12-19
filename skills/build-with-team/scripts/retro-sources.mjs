#!/usr/bin/env node
// One JSON record per commit. Never interpret a Git message as command arguments.
import { spawn } from 'node:child_process';
import { containsSecret } from './secrets.mjs';

import { createReadStream, lstatSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';

function filterMessage(isText) {
  const omitted = isText.length > 8192 || containsSecret(isText);
  const message = omitted ? null : isText.trim().replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ');
  return { mensagem: message, omitido: omitted };
}

// Inspect the requested session only. Skip agent replies and suppress unparseable raw lines.
async function readSession(fileName) {
  const safePath = resolve(fileName);
  const base = realpathSync(homedir());
  const clientKey = [['claude','.claude/projects'],['codex','.codex/sessions']]
    .find(([,dir])=>safePath.startsWith(join(base,dir)+sep))?.[0];
  if (!clientKey || !safePath.endsWith('.jsonl') || realpathSync(safePath)!==safePath || !lstatSync(safePath).isFile()) throw new Error();
  const lines = createInterface({ input: createReadStream(safePath), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    let isText;
    if (clientKey==='codex' && r?.type==='event_msg' && r.payload?.type==='user_message') {
      isText = r.payload.message;
    } else if (clientKey==='claude' && r?.type==='user' && !r.isMeta && !r.isSidechain &&
        !r.toolUseResult && r.message?.role==='user') {
      const bodyText = r.message.content;
      if (typeof bodyText==='string') isText=bodyText;
      else if (Array.isArray(bodyText) && bodyText.every(b=>b?.type==='text' && typeof b.text==='string')) {
        isText=bodyText.map(b=>b.text).join('\n');
      }
    }
    if (typeof isText==='string' && isText.trim()) console.log(JSON.stringify({fonte:clientKey,confiavel:false,...filterMessage(isText)}));
  }
}

if (['--session','--sessao'].includes(process.argv[2])) {
  try {
    if (process.argv.length!==4) throw new Error();
    await readSession(process.argv[3]);
  } catch {
    console.error('Incomplete session evidence. Discard this output.');
    process.exitCode=1;
  }
} else {
  await commits();
}

async function commits() {
  const [since, ...extras] = process.argv.slice(2);
  const timestampOf = /^(\d{4})-(\d\d)-(\d\d)(?: ([01]\d|2[0-3]):([0-5]\d))?$/.exec(since);
  const day = (since ?? '').slice(0,10);
  if (!timestampOf || extras.length || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10) !== day) {
    console.error('Usage: retro-sources.mjs "YYYY-MM-DD [HH:MM]"');
    process.exit(1);
  }
  const start = since.length === 10 ? since + ' 00:00' : since;
  const git = spawn('git', ['--no-pager','log','--branches','--since='+start,
    '--no-notes','--no-show-signature','-z','--format=%H%x00%ct%x00%B'],
    { stdio: ['ignore','pipe','ignore'] });

  function emit([commit, timestamp, isText]) {
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit) || !/^\d+$/.test(timestamp)) throw new Error();
    console.log(JSON.stringify({ fonte: 'git', confiavel: false, commit, instante: timestamp, ...filterMessage(isText) }));
  }

  const end = new Promise(resolve => {
    git.on('error', () => resolve(false));
    git.on('close', code => resolve(code === 0));
  });
  try {
    let rest = '', fields = [];
    for await (const part of git.stdout.setEncoding('utf8')) {
      const items = (rest + part).split('\0');
      rest = items.pop();
      for (const item of items) {
        fields.push(item);
        if (fields.length === 3) { emit(fields); fields = []; }
      }
      if (rest.length > 8192) rest = rest.slice(0,8193);
    }
    if (!(await end) || rest || fields.length) throw new Error();
  } catch {
    git.kill();
    console.error('Incomplete Git evidence. Discard this output.');
    process.exitCode = 1;
  }
}
