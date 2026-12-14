// Dados inteiramente fictícios. Provar a recusa antes de gerar, copiar, servir ou registrar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validar, partesDoShow } from '../skills/build-with-team/scripts/montar.mjs';
import { criarPainel } from '../skills/build-with-team/scripts/painel.mjs';
import { gerarEntrada } from '../skills/build-with-team/scripts/historico.mjs';

const scripts = fileURLToPath(new URL('../skills/build-with-team/scripts/', import.meta.url));
const marca = 'SINTETICO_' + randomUUID();
const indevida = 'Conta de teste: leitor, senha: ' + marca;
function pasta(t) {
  const dir = mkdtempSync(join(tmpdir(), 'acesso-local-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
}
function time(cliente, perfil) {
  const modelos = { [cliente]: 'demo' };
  return { projeto: 'Portal Seguro', ferramentas: [cliente],
    builder: { modelos, exigido: false, base: 'main', validar: [], sempre_parar: [], allowlist: false },
    agents: ['spec-writer', 'revisor-codigo', 'revisor-testes', 'aceite'].map((id,i) => ({
      id, tipo: ['produz', 'revisa', 'revisa', 'aceite'][i], titulo: id, sub: 'local', modelos,
      faz: 'Confere o produto.', cuida: ['Acesso'], regras: [], skills: [], responde: 'Resumo',
      ...(i === 3 && { como: [perfil] }),
    })),
  };
}
function rodar(dir, nome, ...args) {
  return spawnSync(process.execPath, [join(scripts, nome), ...args], {
    cwd: dir, env: { ...process.env, SAIDA: dir }, encoding: 'utf8',
  });
}
function recusou(r) {
  assert.equal(r.status, 1);
  assert.ok(!(r.stderr+r.stdout).includes(marca), 'o diagnóstico não pode ecoar a entrada');
  assert.match(r.stderr, /segred|secret|credenc|credential|Invalid JSON/i);
}
for (const cliente of ['claude','codex']) {
  test(cliente + ': conta segura preserva o Show e valor literal não chega ao HTML', () => {
    for (const perfil of ['não precisa','assistida, perfil leitor','automática, perfil editor']) {
      const dados = time(cliente, 'Conta de teste: '+perfil);
      assert.deepEqual(validar(dados), []);
      assert.ok(partesDoShow(dados).viewer.includes(perfil));
    }
    const original = time(cliente, 'Conta de teste: leitor, senha: ' + 'MARCADOR_FICTICIO_SEM_VALOR');
    assert.ok(validar(original).length);
    assert.throws(() => partesDoShow(original));
    const dados = time(cliente, indevida);
    const erros = validar(dados);
    assert.ok(erros.length && !erros.join().includes(marca));
    assert.throws(() => partesDoShow(dados), e => !e.message.includes(marca));
  });
}
test('Show recusa JSON inseguro ou inválido sem substituir a página anterior', t => {
  const dir = pasta(t);
  const html = join(dir, 'team.html');
  writeFileSync(html, 'anterior');
  for (const conteudo of [JSON.stringify(time('codex', indevida)), '{' + marca]) {
    writeFileSync(join(dir,'team.json'),conteudo);
    recusou(rodar(dir, 'montar.mjs',dir));
    assert.equal(readFileSync(html,'utf8'),'anterior');
  }
});
test('Setup, Update e Retro recusam a entrada antes do HTML e histórico', t => {
  for (const modo of ['setup','update','retro']) {
    const dir=pasta(t);
    writeFileSync(join(dir,'rascunho.json'),JSON.stringify({projeto:'Portal', nota: indevida}));
    recusou(rodar(dir,'passo.mjs','abertura','--skill',modo));
    assert.ok(!existsSync(join(dir,modo+'.html')));
    assert.ok(!existsSync(join(dir,'historico.json')));
  }
});
test('resposta e histórico anterior inseguros não são copiados para a página', t => {
  const dir=pasta(t);
  writeFileSync(join(dir,'rascunho.json'),JSON.stringify({projeto:'Portal'}));
  const passo=(...a)=>rodar(dir,'passo.mjs',...a);
  assert.equal(passo('abertura').status,0);
  const page=join(dir,'setup.html'), antes=readFileSync(page);
  const resp=join(dir,'resposta.txt');
  writeFileSync(resp,indevida);
  recusou(passo('ler'));
  rmSync(resp,{force:true});
  writeFileSync(join(dir,'historico.json'),JSON.stringify({skill:'setup',passos:[{id:'abertura',resposta:indevida}]}));
  recusou(passo('refazer'));
  assert.deepEqual(readFileSync(page),antes);
});
test('time anterior e cópias de papéis são verificados antes de expor os dados', t => {
  const dir=pasta(t), team=join(dir,'.agents/team');
  mkdirSync(team,{recursive:true});
  assert.equal(spawnSync('git',['init','-q'],{cwd:dir}).status,0);
  writeFileSync(join(team,'team.md'),'# Portal');
  for (const rel of ['.agents/team/aceite.md','.claude/agents/team-aceite.md','.codex/agents/team_aceite.toml','.build-with-team/historico.md']) {
    const f=join(dir,rel);
    mkdirSync(join(f,'..'),{recursive:true});
    writeFileSync(f,indevida);
    recusou(rodar(dir,'conferir-acesso.mjs',team));
    recusou(rodar(dir,'codex.mjs','preparar','update'));
    rmSync(f);
  }
});
test('histórico e página antiga são recusados antes de sair do processo', t => {
  const d=pasta(t), f=join(d,'team.html');
  writeFileSync(f,'<html><p>'+indevida+'</p></html>');
  assert.throws(()=>criarPainel(f), e=>!e.message.includes(marca));
  assert.throws(()=>gerarEntrada('retro',undefined,indevida), e=>!e.message.includes(marca));
});
