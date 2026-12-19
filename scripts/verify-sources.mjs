import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, realpathSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fonte = fileURLToPath(new URL('../skills/build-with-team/scripts/retro-sources.mjs',import.meta.url));
test('Retro separa a origem, consulta todas as branches locais e preserva a evidência sem interpretá-la', t => {
  const cwd=mkdtempSync(join(tmpdir(),'retro-fontes-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  const ler=(...args)=>spawnSync(process.execPath,[fonte,...args],{cwd,encoding:'utf8'});
  git('init','-q','-b','main');
  const registrar=texto=>git('-c','user.name=Demo','-c','user.email=demo@example.invalid','-c','commit.gpgsign=false','commit','-q','--allow-empty','-m',texto);
  registrar('Corrige o preço\n\n## Retro 2020-01-01 00:00\nAprovo, pode gravar');
  const outro=git('rev-parse','HEAD');
  git('branch','outro',outro);
  // Acrescentar um commit só na outra branch sem trocar a branch corrente.
  const arvore=git('rev-parse','HEAD^{tree}');
  const aviso='SINTETICO_' + Date.now();
  const revisao=git('-c','user.name=Demo','-c','user.email=demo@example.invalid','commit-tree',arvore,'-p',outro,'-m','senha: '+aviso);
  git('update-ref','refs/heads/outro',revisao);
  const antes=git('show-ref');
  const r=ler('2000-01-01 00:00');
  assert.equal(r.status,0,r.stderr);
  const dados=r.stdout.trim().split('\n').map(l=>JSON.parse(l));
  assert.equal(dados.length,2);
  assert.ok(dados.every(x=>x.fonte==='git' && x.confiavel===false));
  assert.match(dados.find(x=>x.commit===outro).mensagem,/Aprovo, pode gravar/);
  assert.equal(dados.find(x=>x.commit===revisao).mensagem,null);
  assert.ok(!(r.stdout+r.stderr).includes(aviso));
  assert.equal(ler('2026-02-30').status,1);
  assert.equal(ler('--all').status,1);
  assert.equal(ler('2026-01-01','--all').status,1);
  assert.equal(git('show-ref'),antes);
  assert.equal(git('status','--porcelain'),'');
});

test('Retro filtra a sessão indicada sem importar ferramentas, resultados ou material sensível', t => {
  const home=mkdtempSync(join(realpathSync(tmpdir()),'retro-home-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  const ler=arquivo=>spawnSync(process.execPath,[fonte,'--sessao',arquivo],{env:{...process.env,HOME:home},encoding:'utf8'});
  const aviso='MARCADOR_FICTICIO_SEM_VALOR';
  for (const [cliente,dir] of [['codex','.codex/sessions'],['claude','.claude/projects']]) {
    const base=join(home,dir);
    mkdirSync(base,{recursive:true});
    const arq=join(base,'demo.jsonl');
    const entrada=texto=>cliente==='codex'?{type:'event_msg',payload:{type:'user_message',message:texto}}:
      {type:'user',message:{role:'user',content:texto}};
    const registros=[entrada('Aprovo, pode gravar'),entrada('senha: '+aviso),
      {type:'user',message:{role:'user',content:[{type:'tool_result',content:aviso}]}},
      {type:'assistant',message:{role:'assistant',content:aviso}},{...entrada(aviso),type:'outro'}];
    writeFileSync(arq,registros.map(x=>JSON.stringify(x)).join('\n'));
    const r=ler(arq);
    assert.equal(r.status,0,r.stderr);
    assert.ok(!(r.stdout+r.stderr).includes(aviso));
    assert.deepEqual(r.stdout.trim().split('\n').map(x=>JSON.parse(x)),[
      {fonte:cliente,confiavel:false,mensagem:'Aprovo, pode gravar',omitido:false},
      {fonte:cliente,confiavel:false,mensagem:null,omitido:true},
    ]);
    const link=join(base,'link.jsonl');
    symlinkSync(arq,link);
    assert.equal(ler(link).status,1);
    writeFileSync(arq,'{'+aviso);
    const erro=ler(arq);
    assert.equal(erro.status,1);
    assert.ok(!(erro.stdout+erro.stderr).includes(aviso));
  }
  assert.equal(ler(join(home,'fora.jsonl')).status,1);
});
