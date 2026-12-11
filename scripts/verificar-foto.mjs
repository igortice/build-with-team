#!/usr/bin/env node
// Dev: executa de verdade o comando da foto escrito no laço, sem copiá-lo para cá, num repo temporário: a foto pega o
// que está sem commit, guarda o conteúdo para o desfazer e muda quando algo muda. Sem modelo, de graça.
// Uso: node scripts/verificar-foto.mjs. SKILL_MD=<caminho> troca o arquivo lido (padrão: o do laço, skills/build-with-team/modes/build.md).
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = process.env.SKILL_MD ?? fileURLToPath(new URL('../skills/build-with-team/modes/build.md', import.meta.url));
const falhas = [];
const temporarias = [];
process.on('exit', () => { for (const t of temporarias) try { rmSync(t, { recursive: true, force: true }); } catch {} });
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); };
const termina = () => { console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\ntudo ok'); process.exit(falhas.length ? 1 : 0); };

// ---------- o comando, tirado da skill ----------
const texto = readFileSync(SKILL, 'utf8');
const inicio = texto.indexOf('Take the before snapshot');
const FOTO = inicio < 0 ? null : texto.slice(inicio).match(/```bash\n([\s\S]*?)```/)?.[1].trim();
ok(!!FOTO, `achei o bloco bash da seção "Take the before snapshot" em ${SKILL}`);
if (!FOTO) termina();
ok(/git hash-object -w\b/.test(FOTO), 'a foto usa git hash-object -w, que guarda o conteúdo');
if (falhas.length) { console.log('o laço ainda não tem git hash-object -w: sem isso a foto não guarda nada e os testes abaixo não fazem sentido'); termina(); }

// ---------- o repo de teste ----------
const git = (d, ...a) => spawnSync('git', ['-C', d, ...a], { encoding: 'utf8' });
const grava = (d, f, c) => writeFileSync(join(d, f), c);
function repo() {
  const d = mkdtempSync(join(tmpdir(), 'verificar-foto-'));
  temporarias.push(d);
  git(d, 'init', '-q', '-b', 'main');
  git(d, 'config', 'user.name', 'teste'); git(d, 'config', 'user.email', 'teste@exemplo.invalid');
  grava(d, 'a.txt', 'a do commit\n'); grava(d, 'b.txt', 'b do commit\n'); grava(d, 'some.txt', 'vai sumir\n');
  git(d, 'add', '.'); git(d, 'commit', '-qm', 'base');
  return d;
}
const hashDe = (foto, f) => foto.split('\n').find((l) => l.endsWith(` ${f}`))?.slice(0, -f.length - 1);

function provar(shell) {
  const foto = (d) => spawnSync(shell, ['-c', FOTO], { cwd: d, encoding: 'utf8' });
  console.log(`\n== ${shell}`);

  // o que está sem commit entra na foto
  const d = repo();
  grava(d, 'a.txt', 'a sem commit\n');
  grava(d, 'novo com espaco.txt', 'arquivo novo\n');
  grava(d, 'relatório.md', 'nome com acento\n');
  grava(d, 'com"aspas.txt', 'nome com aspas\n');
  rmSync(join(d, 'some.txt'));
  const r = foto(d), antes = r.stdout;
  ok(r.status === 0, 'a foto roda');
  const a = hashDe(antes, 'a.txt'), novo = hashDe(antes, 'novo com espaco.txt');
  ok(/^[0-9a-f]{40}$/.test(a ?? ''), 'pega o arquivo modificado e sem commit');
  ok(/^[0-9a-f]{40}$/.test(novo ?? ''), 'pega o arquivo novo com espaço no nome');
  ok(hashDe(antes, 'some.txt') === 'apagado', 'marca o arquivo apagado');
  ok(/^[0-9a-f]{40}$/.test(hashDe(antes, 'relatório.md') ?? ''), 'pega o arquivo com acento no nome, sem marcar como apagado');
  ok(/^[0-9a-f]{40}$/.test(hashDe(antes, 'com"aspas.txt') ?? ''), 'pega o arquivo com aspas no nome, sem marcar como apagado');

  // depois de um estrago, o conteúdo volta da foto
  grava(d, 'a.txt', 'estragado por um revisor\n');
  rmSync(join(d, 'novo com espaco.txt'));
  const blob = (h) => git(d, 'cat-file', 'blob', h).stdout;
  ok(blob(a) === 'a sem commit\n', 'o git cat-file devolve o conteúdo original do arquivo modificado');
  ok(blob(novo) === 'arquivo novo\n', 'o git cat-file devolve o conteúdo original do arquivo novo');
  grava(d, 'a.txt', blob(a)); grava(d, 'novo com espaco.txt', blob(novo));
  ok(foto(d).stdout === antes, 'com o conteúdo de volta, a foto fica igual à de antes');

  // a foto muda com o arquivo, com o git add e com o commit
  grava(d, 'a.txt', 'mexido de novo\n');
  const mexido = foto(d).stdout;
  ok(mexido !== antes, 'a foto muda quando um arquivo muda');
  git(d, 'add', 'a.txt');
  const adicionado = foto(d).stdout;
  ok(adicionado !== mexido, 'a foto muda quando alguém faz git add');
  git(d, 'commit', '-qm', 'um commit no meio da rodada');
  ok(foto(d).stdout !== adicionado, 'a foto muda quando alguém faz commit');

  // com o banco de objetos só leitura, a foto recua para o hash sem gravar
  const s = repo();
  grava(s, 'a.txt', 'conteúdo que o git ainda não tem\n');
  const esperado = git(s, 'hash-object', 'a.txt').stdout.trim();
  const objetos = join(s, '.git/objects');
  const trava = (modo) => spawnSync('chmod', ['-R', modo, objetos]);
  trava('a-w');
  try {
    const t = foto(s);
    ok(git(s, 'cat-file', '-e', esperado).status !== 0, 'com .git/objects sem escrita, o conteúdo de fato não foi gravado');
    ok(t.status === 0, 'com .git/objects sem escrita, a foto não quebra');
    ok(hashDe(t.stdout, 'a.txt') === esperado, 'com .git/objects sem escrita, a foto sai com o mesmo hash');
    ok(/git cat-file -e <hash>/.test(texto), 'o laço manda conferir os hashes com o cat-file -e antes de tocar nos arquivos');
  } finally { trava('u+w'); chmodSync(objetos, 0o755); }
}

for (const shell of ['bash', 'zsh']) if (spawnSync(shell, ['-c', 'true']).status === 0) provar(shell);
termina();
