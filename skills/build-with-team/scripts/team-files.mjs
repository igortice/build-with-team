// Version 2 has one source for both clients. The adapters contain exactly the role
// displayed to the user. No user-controlled paths or executable templates.
import { readFileSync, lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { localizedText, panelData, roleFile, approved } from './schema.mjs';
import { assertNoSecrets } from './secrets.mjs';

const team = '.agents/team/';
const flat = s => typeof s === 'string' && !!s.trim() && !/[\r\n\0]|<!--\s*bwt:/i.test(s);
const fail = message => { throw new Error(message); };
const list = (items, empty) => items.length ? items.map(t => '- '+t).join('\n') : empty;
const allowed = (item, names) => {
  for (const key of Object.keys(item)) if (!names.includes(key)) fail('Unknown team field: '+key);
};
const core = ['spec-writer','code-reviewer','test-reviewer'];
const typeOf = id => id.startsWith('lens-') ? 'lens' : id === 'acceptance' ? id : id === 'spec-writer' ? 'writer' : 'reviewer';
const model = (agent,client) => {
  const m = agent.models[client]?.match(/^([\w.-]+)\s*[·/]\s*(low|medium|high|xhigh|max|ultra)$/);
  if (!m || (client === 'claude' && m[2] === 'ultra')) fail('Invalid model or effort: '+client+' / '+agent.id);
  return m.slice(1);
};

function roleText(a, base) {
  const heading = base.headings;
  const section = (key, body) => '<!-- bwt:'+key+' -->\n## '+heading[key]+'\n'+body;
  const role = base[a.type === 'lens' ? 'lens' : a.id];
  const skills = a.skills.map(s => s.name+(s.use ? ' — '+s.use : '')+(s.network ? ' ('+s.network+')' : ''));
  for (const tool of a.mcp ?? []) skills.push('MCP: '+tool);
  const acceptance = a.type === 'acceptance';
  const report = acceptance ? base.acceptanceReport : a.type === 'writer' ? '' : base.review;
  return [
    '<!-- build-with-team · '+a.id+' · template v11 -->\n# '+a.title,
    section('summary', a.summary+'\n'+list(a.focus)),
    section('role',role.role),
    section('focus',a.project_focus || a.focus.join('\n')),
    section('read',role.read),
    section('checks',a.type === 'lens' ? list(a.checks) : role.checks),
    section('rules',list(a.rules,heading.empty)),
    section('skills',list(skills,heading.empty)),
    ...(acceptance ? [section('usage',list(a.usage))] : []),
    section('limits',acceptance ? base.acceptanceLimits : base.limits),
    section('response',[role.response,report].filter(Boolean).join('\n\n')),
  ].join('\n\n')+'\n';
}

function adapter(a,client,text,heading) {
  const [id,effort] = model(a,client);
  const description = JSON.stringify(a.title+'. '+heading.description);
  if (client === 'codex') {
    if (text.includes("'''")) fail('TOML delimiter in '+a.id);
    return ['name = "team_'+a.id.replaceAll('-','_')+'"','description = '+description,
      'model = "'+id+'"','model_reasoning_effort = "'+effort+'"','sandbox_mode = "read-only"',
      "developer_instructions = '''",text+"'''",''].join('\n');
  }
  const tools = ['Read','Grep','Glob','Bash','Skill',...(a.mcp || [])];
  const preload = a.skills.filter(s => s.always === true).map(s => s.name);
  return ['---','name: team-'+a.id,'description: '+description,'model: '+id,'effort: '+effort,
    'maxTurns: 60','tools: '+tools.join(', '),...(preload.length ? ['skills: '+JSON.stringify(preload)] : []),
    '---',text].join('\n');
}

function manifest(data,h) {
  const b = data.builder;
  const config = a => ({...a.models,...(a.mcp?.length ? {mcp:a.mcp} : {})});
  const fields = {
    schema_version:2,language:data.language,base:b.base,tools:data.tools,
    validate:b.validate,final_validation:b.final_validation,always_stop:b.always_stop,
    builder:{...b.models,required:b.required,guidance:b.guidance,allowlist:b.allowlist},
    roles:{},lenses:{},
  };
  for (const a of data.agents) {
    if (a.type === 'lens') fields.lenses[a.id.slice(5)] = {when:a.paths,...config(a)};
    else if (a.type === 'acceptance') fields.acceptance = config(a);
    else fields.roles[a.id] = config(a);
  }
  const front = Object.entries(fields).filter(([,v]) => v !== undefined)
    .map(([k,v]) => k+': '+(k === 'language' ? v : JSON.stringify(v)));
  const about = data.context;
  return ['---',...front,'---','','# '+h.team+' — '+data.project,'',h.intro,'',
    '## '+h.overview,about.stack,'','## '+h.critical,about.critical,'','## '+h.validation,about.validation,'',
    '## '+h.agents,...data.agents.map(a => '- ['+a.title+']('+a.id+'.md) — '+a.summary),'',h.builder,
    ...(b.guidance ? ['','## '+h.guidance,list(b.guidance)] : []),
    ...(data.notes?.length ? ['',...data.notes] : []),''].join('\n');
}

export function renderTeam(draft) {
  const data = approved(draft);
  panelData(data);
  if (data.schema_version !== 2) fail('Expected schema_version 2.');
  assertNoSecrets(data);
  allowed(data, ['schema_version','project','language','template_language','context','tools','agents','builder','notes']);
  allowed(data.builder,['models','base','required','guidance','validate','final_validation','always_stop','allowlist']);
  allowed(data.context,['stack','critical','validation']);
  if (new Set(data.tools).size !== data.tools.length) fail('Duplicate client.');
  if (data.template_language !== undefined &&
      !/^[a-z]{2,3}(?:[-_][a-z0-9]{2,8})*$/i.test(data.template_language)) fail('Invalid template_language.');
  const language = localizedText(data.template_language ?? data.language);
  const base = JSON.parse(readFileSync(new URL('./locales/roles.'+language+'.json', import.meta.url),'utf8'));
  const files = new Map();
  const checkText = value => {
    if (typeof value === 'string' && (!flat(value) || /^\s*#{1,6}(?:\s|$)/.test(value))) fail('Use nonempty single-line team fields.');
    if (value && typeof value === 'object') Object.values(value).forEach(checkText);
  };
  checkText(data);
  if (!['stack','critical','validation'].every(k => flat(data.context?.[k]))) fail('Missing team context.');
  if (data.notes && (!Array.isArray(data.notes) || !data.notes.every(flat))) fail('Invalid team notes.');
  if (!data.tools.length || !data.tools.every(t => ['codex','claude'].includes(t))) fail('Invalid client.');
  if (!core.every((id,i) => data.agents[i]?.id === id)) fail('Missing or misplaced core role.');
  for (const a of data.agents) {
    allowed(a,['id','type','title','sub','summary','voice','focus','project_focus','models','skills','rules','response',
      ...(a.type === 'lens' ? ['mcp','when','paths','checks'] : a.type === 'acceptance' ? ['mcp','usage','method'] : [])]);
    if (a.type === 'lens' && ['__proto__','prototype','constructor'].includes(a.id.slice(5))) fail('Reserved lens ID.');
    if (a.type !== typeOf(a.id)) fail('Invalid role type: '+a.id);
    if (a.type === 'lens' && (!Array.isArray(a.paths) || !a.paths.length || !a.paths.every(flat))) fail('Missing lens paths.');
    if (a.mcp !== undefined && (!['lens','acceptance'].includes(a.type) || !Array.isArray(a.mcp) ||
        !a.mcp.every(t => /^mcp__[\w-]+__[\w-]+$/.test(t) && !t.startsWith('mcp__claude-in-chrome__'))))
      fail('Expected explicit, approved MCP tool names.');
    for (const skill of a.skills) {
      allowed(skill,['name','use','network','always']);
      if (skill.always !== undefined && typeof skill.always !== 'boolean') fail('Invalid skill preload.');
      if (skill.always && !/^[\w.:-]+$/.test(skill.name)) fail('Invalid preloaded skill name.');
    }
    const role = roleText(a,base);
    if (a.type === 'acceptance' && a.method === 'screen' && data.tools.includes('codex') &&
        a.usage.filter(x=> /^(?:Screen|Tela)\s*[:—–-]/i.test(x.trim())).length !== 1)
      fail('Include exactly one Screen or Tela line for Codex.');
    files.set(team+a.id+'.md',role);
    for (const client of data.tools) {
      const path = client === 'claude' ? '.claude/agents/team-'+a.id+'.md' :
        '.codex/agents/team_'+a.id.replaceAll('-','_')+'.toml';
      files.set(path,adapter(a,client,role,base.headings));
    }
  }
  files.set(team+'team.md',manifest(data,base.headings));
  files.set(team+'team.json',JSON.stringify(data,null,2)+'\n');
  return files;
}

export function verifyFiles(dir,data) {
  const files = renderTeam(data);
  for (const name of readdirSync(dir)) {
    if ((roleFile.test(name) || /^(?:negocio|historico)\.md$/.test(name)) && !files.has(team+name))
      fail('Unexpected or mixed team file: '+name);
  }
  for (const [path,expected] of files) {
    if (path === team+'team.json') continue;
    const file = join(dir,'..','..',path);
    if (!lstatSync(file,{throwIfNoEntry:false})?.isFile() ||
        readFileSync(file,'utf8').replace(/\r\n/g,'\n') !== expected)
      fail('Team file differs from approved data: '+path);
  }
}
