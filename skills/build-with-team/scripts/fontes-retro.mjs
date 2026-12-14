#!/usr/bin/env node
// Somente dados: um registro JSON por commit. Nenhum argumento vem de mensagens do Git.
import { spawn } from 'node:child_process';
import { temSegredo } from './segredos.mjs';

import { createReadStream, lstatSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';

function filtrar(texto) {
  const omitido = texto.length > 8192 || temSegredo(texto);
  const mensagem = omitido ? null : texto.trim().replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ');
  return { mensagem, omitido };
}

// Só a sessão indicada. Sem procurar arquivos, ler respostas de agentes ou
// devolver a linha bruta quando um registro não puder ser interpretado.
async function sessao(arquivo) {
  const caminho = resolve(arquivo);
  const base = realpathSync(homedir());
  const cliente = [['claude','.claude/projects'],['codex','.codex/sessions']]
    .find(([,dir])=>caminho.startsWith(join(base,dir)+sep))?.[0];
  if (!cliente || !caminho.endsWith('.jsonl') || realpathSync(caminho)!==caminho || !lstatSync(caminho).isFile()) throw new Error();
  const linhas = createInterface({ input: createReadStream(caminho), crlfDelay: Infinity });
  for await (const linha of linhas) {
    if (!linha.trim()) continue;
    const r = JSON.parse(linha);
    let texto;
    if (cliente==='codex' && r?.type==='event_msg' && r.payload?.type==='user_message') {
      texto = r.payload.message;
    } else if (cliente==='claude' && r?.type==='user' && !r.isMeta && !r.isSidechain &&
        !r.toolUseResult && r.message?.role==='user') {
      const corpo = r.message.content;
      if (typeof corpo==='string') texto=corpo;
      else if (Array.isArray(corpo) && corpo.every(b=>b?.type==='text' && typeof b.text==='string')) {
        texto=corpo.map(b=>b.text).join('\n');
      }
    }
    if (typeof texto==='string' && texto.trim()) console.log(JSON.stringify({fonte:cliente,confiavel:false,...filtrar(texto)}));
  }
}

if (process.argv[2]==='--sessao') {
  try {
    if (process.argv.length!==4) throw new Error();
    await sessao(process.argv[3]);
  } catch {
    console.error('Incomplete session evidence. Discard this output.');
    process.exitCode=1;
  }
} else {
  await commits();
}

async function commits() {
  const [desde, ...extras] = process.argv.slice(2);
  const data = /^(\d{4})-(\d\d)-(\d\d)(?: ([01]\d|2[0-3]):([0-5]\d))?$/.exec(desde);
  const dia = (desde ?? '').slice(0,10);
  if (!data || extras.length || !Number.isFinite(Date.parse(dia)) || new Date(dia).toISOString().slice(0,10) !== dia) {
    console.error('Usage: fontes-retro.mjs "YYYY-MM-DD [HH:MM]"');
    process.exit(1);
  }
  const inicio = desde.length === 10 ? desde + ' 00:00' : desde;
  const git = spawn('git', ['--no-pager','log','--branches','--since='+inicio,
    '--no-notes','--no-show-signature','-z','--format=%H%x00%ct%x00%B'],
    { stdio: ['ignore','pipe','ignore'] });

  function emitir([commit, instante, texto]) {
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit) || !/^\d+$/.test(instante)) throw new Error();
    console.log(JSON.stringify({ fonte: 'git', confiavel: false, commit, instante, ...filtrar(texto) }));
  }

  const fim = new Promise(resolve => {
    git.on('error', () => resolve(false));
    git.on('close', codigo => resolve(codigo === 0));
  });
  try {
    let resto = '', campos = [];
    for await (const parte of git.stdout.setEncoding('utf8')) {
      const itens = (resto + parte).split('\0');
      resto = itens.pop();
      for (const item of itens) {
        campos.push(item);
        if (campos.length === 3) { emitir(campos); campos = []; }
      }
      if (resto.length > 8192) resto = resto.slice(0,8193);
    }
    if (!(await fim) || resto || campos.length) throw new Error();
  } catch {
    git.kill();
    console.error('Incomplete Git evidence. Discard this output.');
    process.exitCode = 1;
  }
}
