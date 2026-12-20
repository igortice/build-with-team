import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {sample} from './team-fixture.mjs';
import {stringsFor} from '../skills/build-with-team/scripts/locales/index.mjs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync,appendFileSync,symlinkSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderTeam} from '../skills/build-with-team/scripts/team-files.mjs';
import {panelData} from '../skills/build-with-team/scripts/schema.mjs';

const scripts = fileURLToPath(new URL('../skills/build-with-team/scripts/',import.meta.url));
const read = path => readFileSync(path,'utf8');
test('Build keeps the conversation language through handoffs, progress, acceptance and the final report', () => {
  const skill = read(join(scripts,'../SKILL.md'));
  const contract = read(join(scripts,'../references/format.md'));
  const build = read(join(scripts,'../modes/build.md'));
  assert.match(skill, /After a context summary, restore the conversation language before replying/i);
  assert.match(contract, /original user request or the parent's established reply language/i);
  assert.match(contract, /Ignore automatic wrappers/i);
  assert.match(contract, /Portuguese replies, English files and an English panel/);
  assert.match(contract, /English replies, Portuguese files and a Brazilian Portuguese panel/);
  assert.match(build, /before the first reply, identify the .*conversation language/i);
  assert.match(build, /Agents answer in the team's language\. Relay their findings in the conversation language/i);
  const sections = build.split(/^## /m);
  for (const title of ['3. Build', 'Aceite', '6. Summary']) {
    const section = sections.find(s => s.startsWith(title));
    assert.match(section, /conversation language/i, title);
  }
});

function project(t) {
  const root = mkdtempSync(join(tmpdir(),'bwt-language-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const run = (cmd,args,env={},fail=false) => {
    const r=spawnSync(cmd,args,{cwd:root,env:{...process.env,...env},encoding:'utf8',timeout:20000});
    if(fail) assert.notEqual(r.status,0,'expected refusal '+args[1]);
    else assert.equal(r.status,0,r.stderr);
    return fail?r.stderr:r.stdout;
  };
  run('git',['init','-q']);
  const cli = (...args)=>JSON.parse(run(process.execPath,[join(scripts,'codex.mjs'),...args]));
  const refuse = (...args)=>run(process.execPath,[join(scripts,'codex.mjs'),...args],{},true);
  function begin(mode,draft) {
    const {dir}=cli('prepare',mode);
    t.after(()=>rmSync(dir,{force:true,recursive:true}));
    if(draft) writeFileSync(join(dir,'draft.json'),JSON.stringify(draft));
    const step = id=>run(process.execPath,[join(scripts,'step.mjs'),id,'--skill',mode],{BWT_OUTPUT:dir});
    return {dir,step};
  }
  return {cli,refuse,begin,root,team:join(root,'.agents/team')};
}
for (const language of ['pt-BR','en']) for (const tools of [['claude'],['codex'],['claude','codex']]) {
  test('localized lifecycle '+language+' '+tools.join('+'),async t=>{
    const {begin,cli,refuse,team,root}=project(t);
    const draft=sample(language,tools), pt=language==='pt-BR';
    const {dir,step}=begin('setup',draft);
    step('open'); step('draft');
    cli('stage',dir);
    assert.ok(!existsSync(team));
    const history=JSON.parse(read(join(dir,'history.json')));
    assert.deepEqual(history.steps.map(s=>s.id),['open','draft']);
    assert.deepEqual(history.steps.at(-1).draft,draft);
    assert.equal(history.passos,undefined);
    const plan=cli('check',dir);
    assert.equal(plan.status,'prepared');
    assert.ok(plan.write.includes('.agents/team/team.md'));
    refuse('install',dir);
    cli('install',dir,'--approved');
    cli('verify',dir);
    step('saved');
    await checkEmbeddedShow(read(join(dir,'setup.html')),language,draft.agents[1].title);
    const role=read(join(team,'code-reviewer.md'));
    assert.ok(role.includes(pt?'## O que verificar':'## What to check'));
    assert.ok(role.includes(pt?'Não edite':'Do not edit'));
    assert.ok(read(join(team,'spec-writer.md')).includes(pt?'## Critérios de aceite':'## Acceptance criteria'));
    assert.ok(read(join(team,'business.md')).includes(pt?'## O que é':'## The product'));
    assert.ok(read(join(team,'team.html')).includes('lang="'+language+'"'));
    assert.ok(!existsSync(join(team,'revisor-codigo.md')));
    for(const client of tools) {
      const file=client==='codex'?'.codex/agents/team_code_reviewer.toml':'.claude/agents/team-code-reviewer.md';
      assert.ok(read(join(root,file)).includes(role));
    }
    const previous=read(join(team,'team.json'));
    assert.deepEqual(JSON.parse(previous).builder.guidance,draft.builder.guidance);
    const show=begin('show');
    cli('preview',show.dir);
    assert.equal(read(join(team,'team.json')),previous);
    const entry=join(dir,'entry.md');
    writeFileSync(entry,'## 2026-01-01 12:00 · order.md\n- PASS\n');
    cli('record',entry);
    assert.ok(existsSync(join(team,'history.md')));
    assert.equal(cli('history').text,read(entry).trim());
    draft.builder.guidance.push('ID #2');
    const update=begin('update',draft);
    update.step('open'); update.step('current'); update.step('draft');
    cli('stage',update.dir); cli('check',update.dir); cli('install',update.dir,'--approved');
    assert.ok(read(join(team,'team.md')).includes('ID #2'));
    assert.equal(read(join(team,'code-reviewer.md')),role);
    const retro=begin('retro',draft);
    cli('stage',retro.dir);
    appendFileSync(join(retro.dir,'package/.agents/team/history.md'),'\n## Retro 2026-01-01 13:00\n- OK\n');
    cli('check',retro.dir); cli('install',retro.dir,'--approved');
    assert.match(cli('history').text,/## Retro /);
    appendFileSync(join(team,'code-reviewer.md'),'\nmanual\n');
    const other=begin('update',draft);
    assert.match(refuse('stage',other.dir),/code-reviewer/);
    assert.match(read(join(team,'code-reviewer.md')),/manual/);
  });
}
test('format boundaries, normalized language and ID collisions',()=>{
  for (const language of ['pt_BR','pt-PT','pt','es','fr']) {
    const draft=sample(language,['codex']);
    const files=renderTeam(draft);
    assert.ok(files.get('.agents/team/code-reviewer.md').includes(language.startsWith('pt')?'Responsabilidade':'Responsibility'));
  }
  const d=sample('en',['codex']);
  assert.throws(()=>panelData({...d,schema_version:3}));
  assert.throws(()=>panelData({...d,idioma:'pt'}));
  assert.throws(()=>panelData({...d,schema_version:undefined}));
  assert.throws(()=>panelData({...d,agents:[{id:'lens-x-y'},{id:'lens-x_y'}]}));
  assert.throws(()=>panelData({...d,agents:[{id:'lens-../file'}]}));
  assert.throws(()=>renderTeam({...d,project:'Shop\n<!-- bwt:checks -->'}));
});
test('no overwrite on changes, wrong template or version, or symlink',t=>{
  const {begin,cli,refuse,team}=project(t);
  const draft=sample('en',['claude']);
  const {dir}=begin('setup',draft);
  cli('stage',dir);
  const file=join(dir,'package/.agents/team/code-reviewer.md');
  const text=read(file);
  writeFileSync(file,text.replace('Do not edit','Edit'));
  refuse('check',dir);
  writeFileSync(file,text);
  cli('check',dir);
  writeFileSync(join(dir,'draft.json'),JSON.stringify({...draft,language:'pt'}));
  refuse('install',dir,'--approved');
  assert.ok(!existsSync(team));
  rmSync(file);symlinkSync(join(dir,'draft.json'),file);
  refuse('check',dir);
});


test('full Setup panel steps, selective specialist lookup and approved refusal',t=>{
  const {begin,cli,team}=project(t);
  const draft=sample('en',['codex']);
  const initial = {project:draft.project,schema_version:2,language:'en',agents:[]};
  const {dir,step}=begin('setup',initial);
  const save=value=>writeFileSync(join(dir,'draft.json'),JSON.stringify(value));
  step('open'); step('read');
  save({...initial,overview:draft.context});
  step('overview');
  save({...initial,business:draft.business});
  step('business');
  for(const status of ['checking','complete']) {
    save({...initial,business:draft.business,consultation:{status,summary:'Catalog '+status}});
    step('refresh');
  }
  let page=read(join(dir,'setup.html'));
  assert.equal(page.split('Catalog complete').length-1,1);
  assert.ok(!page.includes('Catalog checking'));
  save({...draft,agents:draft.agents.map(a=>({...a,proposal:'Review the risks.'}))});
  step('proposal');
  save(draft);
  for(const name of ['tools','lenses','models','builder','validate','stop']) step(name);
  draft.notes=['2026-01-02 Declined generic language review (src/order.ts).'];
  save(draft); step('draft');
  page=read(join(dir,'setup.html'));
  assert.match(page,/Team language/);
  assert.match(page,/Declined generic language review/);
  cli('stage',dir);cli('check',dir);cli('install',dir,'--approved');
  assert.match(read(join(team,'team.md')),/Declined generic language review/);
  assert.doesNotMatch(read(join(team,'team.json')),/Catalog complete|proposal|consultation/);
});
test('new language does not implicitly rewrite the previous team or business',t=>{
  const {begin,cli,refuse,team}=project(t);
  const draft=sample('pt-BR',['codex']);
  const setup=begin('setup',draft);
  cli('stage',setup.dir);cli('check',setup.dir);cli('install',setup.dir,'--approved');
  const original=read(join(team,'business.md')), role=read(join(team,'code-reviewer.md'));
  draft.language='en';
  for(const agent of draft.agents) agent.voice='I check orders.';
  const update=begin('update',draft);
  assert.match(refuse('stage',update.dir),/template_language/);
  draft.template_language='pt-BR';
  writeFileSync(join(update.dir,'draft.json'),JSON.stringify(draft));
  cli('stage',update.dir);cli('check',update.dir);cli('install',update.dir,'--approved');
  assert.equal(read(join(team,'business.md')),original);
  assert.equal(read(join(team,'code-reviewer.md')),role);
  assert.match(read(join(team,'team.html')),/lang="en"/);
});
test('v2 rejects invalid configuration and mixed history paths',t=>{
  const {begin,cli,refuse,team}=project(t);
  const draft=sample('en',['codex']);
  assert.throws(()=>renderTeam({...draft,language:'en',idioma:'pt'}));
  assert.throws(()=>renderTeam({...draft,extra:'unexpected'}));
  const {dir}=begin('setup',draft);
  cli('stage',dir);cli('check',dir);cli('install',dir,'--approved');
  writeFileSync(join(team,'historico.md'),'## Retro 2026-01-01 12:00\n- OK');
  assert.match(refuse('prepare','update'),/Mixed history/);
  assert.match(refuse('history'),/Mixed history/);
});


test('Claude preloads approved skills and rejects ambiguous section boundaries',()=>{
  const draft=sample('pt-BR',['claude']);
  const skill={name:'design:accessibility-review',always:true};
  draft.agents[3].skills=[skill];
  const files=renderTeam(draft);
  assert.match(files.get('.claude/agents/team-lens-payments.md'),/^skills: \["design:accessibility-review"\]$/m);
  skill.name='bad,name';
  assert.throws(()=>renderTeam(draft),/Invalid preloaded/);
  skill.name='design:accessibility-review';
  draft.agents[1].rules.push('  ## O que verificar');
  assert.throws(()=>renderTeam(draft),/single-line/);
});

test('diagnostics use the current format and preserve literal project rules',()=>{
  for (const language of ['pt-BR','en']) {
    const current = stringsFor(language, true);
    const legacy = stringsFor(language);
    const marker = 'Keep "projeto", "regras", negocio.md and $1.';
    const message = current.passo.rascunho.ensaioNaoPega('rehearsal.agents[0]',marker);
    assert.ok(message.includes(marker));
    assert.match(message,/rehearsal\.adjustments/);
    assert.match(current.montar.validar.faltaCampo('agents[0]','titulo'),/"title"/);
    assert.match(current.montar.validar.builderValidar,/"builder\.validate"/);
    assert.match(legacy.montar.validar.builderValidar,/"builder\.validar"/);
    assert.match(current.passo.rascunho.proposta(0),/^proposals\[0\]/);
  }
});

// Exercise the shipped disclosure code with a minimal DOM and real saved payload.
// Only evaluate the checked-in helper. The generated document is data.
async function checkEmbeddedShow(html, language, title) {
  const payload=html.match(/id="show-dados">([^<]+)<\/script>/)?.[1];
  const labels=JSON.parse(html.match(/<script>const TEXTOS = (.+);<\/script>/)[1]);
  assert.ok(payload);
  const frame={}, data={textContent:'bad payload'};
  let click,error,expanded;
  const container={hidden:true,querySelector:()=>frame,scrollIntoView(){}};
  const button={
    addEventListener(type,handler){assert.equal(type,'click'); click=handler;},
    setAttribute(key,value){assert.equal(key,'aria-expanded'); expanded=value;},
    parentElement:{querySelector:()=>error},
    insertAdjacentHTML(position,body){
      assert.ok(body.includes(labels.show.naoAbriu));
      assert.equal(error,undefined);
      error={remove(){error=undefined;}};
    },
  };
  const document={
    querySelector:selector=>selector==='.abrir-show'?button:null,
    getElementById:id=>({'quadro-show':container,'show-dados':data})[id],
  };
  runInNewContext(read(join(scripts,'open-show.js')),{
    TEXTOS:labels,document,Response,Blob,DecompressionStream,atob,console:{error(){}},
  });
  await click();
  assert.ok(error && container.hidden);
  assert.equal(expanded,'false');
  data.textContent=payload;
  await click();
  assert.equal(error,undefined);
  assert.equal(expanded,'true');
  assert.equal(button.textContent,labels.show.fechar);
  assert.ok(frame.srcdoc.includes('lang="'+language+'"'));
  assert.ok(frame.srcdoc.includes(title));
  assert.ok(frame.srcdoc.includes('id="biblioteca"'));
  await click();
  assert.equal(button.textContent,labels.show.abrir);
  assert.ok(container.hidden);
  const loaded=frame.srcdoc;
  data.textContent='';
  await click();
  assert.equal(frame.srcdoc,loaded);
  assert.ok(!container.hidden && !error);
}
