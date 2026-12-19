#!/usr/bin/env node
// Optional macOS discovery checks. No user turns, API credentials or model calls.
// Fail closed if the local network sandbox or either client is unavailable.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sample} from './team-fixture.mjs';

assert.equal(process.platform,'darwin','These checks require the macOS network sandbox.');
const source = fileURLToPath(new URL('../skills/build-with-team/',import.meta.url));
const home = realpathSync(mkdtempSync(join(tmpdir(),'bwt-discovery-')));
const policy = '(version 1)(allow default)(deny network*)(deny mach-lookup (global-name "com.apple.securityd"))';
const env = {
  PATH:process.env.PATH,HOME:home,TMPDIR:home+'/',CLAUDE_CONFIG_DIR:join(home,'claude'),
  CODEX_HOME:join(home,'codex'),CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_AUTOUPDATER:'1',
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
};
function run(cwd,cmd,args,input='') {
  const result=spawnSync(cmd,args,{env,cwd,input,encoding:'utf8',timeout:20000,maxBuffer:4*1024*1024});
  // Never include client output or prompts in failed assertions.
  assert.equal(result.status,0,'Local command failed: '+cmd+' '+(result.error?.code || result.signal || ''));
  return result.stdout;
}
function discover(root,team) {
  const offline = (client,args,input) => run(root,'/usr/bin/sandbox-exec',['-p',policy,client,...args],input);
  const init = JSON.stringify({type:'control_request',request_id:'probe',request:{subtype:'initialize'}})+'\n';
  const stream=offline('claude',['-p','--input-format','stream-json','--output-format','stream-json',
    '--verbose','--no-session-persistence','--strict-mcp-config','--setting-sources','project'],init);
  const data=stream.trim().split('\n').map(line=>JSON.parse(line)).find(x=>x.type==='control_response')?.response?.response;
  assert.ok(data?.commands.some(c=>c.name==='build-with-team'),'Missing Claude skill');
  const prompt=JSON.stringify(JSON.parse(offline('codex',['debug','prompt-input'])));
  assert.ok(prompt.includes('build-with-team'),'Missing Codex skill');
  for(const {id,title} of team.agents) {
    const agent=data.agents.find(a=>a.name==='team-'+id);
    assert.ok(agent?.description.startsWith(title+'.'),'Claude role: '+id);
    const name='team_'+id.replaceAll('-','_');
    assert.ok(prompt.includes(name+': {\\n'+title+'.'),'Codex role: '+id);
  }
}
try {
  mkdirSync(env.CODEX_HOME);
  mkdirSync(env.CLAUDE_CONFIG_DIR);
  for(const language of ['pt-BR','en']) {
    const root = join(home,language);
    mkdirSync(root);
    run(root,'git',['init','-q']);
    writeFileSync(join(env.CODEX_HOME,'config.toml'),'[projects.'+JSON.stringify(root)+']\ntrust_level = "trusted"\n');
    for(const client of ['.claude','.agents']) cpSync(source,join(root,client,'skills/build-with-team'),{recursive:true});
    const cli=(...args)=>JSON.parse(run(root,process.execPath,[join(source,'scripts/codex.mjs'),...args]));
    const team=sample(language,['claude','codex']);
    const {dir}=cli('prepare','setup');
    writeFileSync(join(dir,'draft.json'),JSON.stringify(team));
    cli('stage',dir);
    cli('check',dir);
    cli('install',dir,'--approved');
    assert.equal(cli('verify',dir).agents,team.agents.length);
    discover(root,team);
    discover(root,team);
    console.log(language+' passed in both clients, including a fresh process for each. Roles: '+team.agents.length);
  }
} finally {
  rmSync(home,{recursive:true,force:true});
}
