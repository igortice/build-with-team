#!/usr/bin/env node
// Verificação local. Nunca imprimir o conteúdo ou o trecho de JSON que falhou.
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exigirSemSegredos } from './segredos.mjs';

export function jsonSeguro(texto) {
  let dados;
  try { dados = JSON.parse(texto); }
  catch { throw new Error('JSON inválido / Invalid JSON.'); }
  exigirSemSegredos(dados);
  return dados;
}

// Somente os arquivos de configuração geridos pelo time. Não ler .env, seeds,
// credenciais do cliente, nem configurações particulares do usuário.
export function conferirAcesso(pasta) {
  const time = resolve(pasta);
  const raiz = resolve(time, '../..');
  function conferir(dir, padrao) {
    const stat = lstatSync(dir, { throwIfNoEntry: false });
    if (!stat) return;
    if (!stat.isDirectory()) throw new Error('Expected a regular team directory.');
    for (const f of readdirSync(dir).filter(nome => padrao.test(nome))) {
      const path = join(dir, f);
      if (!lstatSync(path).isFile()) throw new Error('Expected a regular team file.');
      const texto = readFileSync(path, 'utf8');
      if (f === 'team.json') jsonSeguro(texto);
      else exigirSemSegredos(texto);
    }
  }
  const conferirPai = p => {
    if (lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Refusing symbolic link: ' + p);
  };
  conferirPai(dirname(time));
  conferir(time, /^(team\.json|(?:team|spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite|historico|negocio)\.md)$/);
  if (time !== join(raiz, '.agents/team')) return;
  for (const dir of ['.codex', '.claude']) conferirPai(join(raiz, dir));
  conferir(join(raiz, '.codex/agents'), /^team_[\w-]+\.toml$/);
  conferir(join(raiz, '.claude/agents'), /^team-[\w-]+\.md$/);
  conferir(join(raiz, '.build-with-team'), /^historico\.md$/);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: conferir-acesso.mjs <TIME>');
    conferirAcesso(process.argv[2]);
    console.log('OK');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
