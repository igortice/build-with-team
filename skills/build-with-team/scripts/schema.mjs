// One boundary for persisted v2 data and the original panel model.
// Translate structural keys and enums only. Never translate a user's text or paths.
export const v2 = value => value?.schema_version === 2;
export function version(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected team data.');
  if (!Object.hasOwn(value,'schema_version')) {
    if (['project','language','tools'].some(k => Object.hasOwn(value,k))) throw new Error('Missing schema_version.');
    return 1;
  }
  if (!v2(value)) throw new Error('Unsupported schema_version.');
  return 2;
}
export const rolePattern = /^(?:spec-writer|code-reviewer|test-reviewer|lens-[a-z0-9][a-z0-9_-]*|acceptance)$/;
export const roleFile = /^(?:spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite|code-reviewer|test-reviewer|lens-[\w-]+|acceptance)\.md$/;
export const teamFile = /^(?:team\.(?:md|json|html)|(?:business|history|negocio|historico|spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite|code-reviewer|test-reviewer|lens-[\w-]+|acceptance)\.md)$/;

export const steps = {
  open:'abertura', read:'ler', overview:'entendi', business:'negocio', proposal:'proposta',
  tools:'ferramentas', lenses:'lentes', models:'modelos', validate:'validar', stop:'parar',
  draft:'rascunho', saved:'gravado', rehearse:'ensaio', check:'conferir', outdated:'fora',
  current:'hoje', request:'pedido', facts:'aconteceu', proposals:'propostas', choose:'escolher',
  refresh:'refazer', reset:'zerar',
};
const keys = {
  validation:'valida',critical:'critico',adjustments:'ajustes',accepted:'aceito',before:'antes',after:'depois',
  seeded:'plantado',detected:'pegou',clean:'limpa',skipped:'nao_rodou',reason:'motivo',said:'disse',
  project:'projeto',language:'idioma',tools:'ferramentas',models:'modelos',required:'exigido',
  guidance:'orientacoes',validate:'validar',final_validation:'validar_final',always_stop:'sempre_parar',
  type:'tipo',title:'titulo',summary:'faz',voice:'fala',focus:'cuida',name:'nome',network:'rede',
  rules:'regras',response:'responde',when:'quando',checks:'checa',usage:'como',method:'metodo',
  consultation:'consulta',status:'estado',business:'negocio',product:'produto',out_of_scope:'fora_do_escopo',
  overview:'entendi',outside:'fora',ask_base:'perguntar_base',shortcut:'atalho',lenses:'lentes',maintenance:'conferir',
  period:'periodo',facts:'aconteceu',loop:'laco',session:'sessao',proposals:'propostas',proposal:'proposta',
  chosen:'escolhidas',rehearsal:'ensaio',text:'texto',evidence:'evidencia',covered:'coberto',
  story:'historia',change:'muda',add:'entra',remove:'sai',improvement:'melhora',effect:'aceitar',
};
const values = {
  clean:{PASS:'PASS',false_positive:'falso positivo',finding:'achado real',skipped:'não rodou'},
  type:{writer:'produz',reviewer:'revisa',lens:'lente',acceptance:'aceite'},
  method:{command:'comando',screen:'tela',api:'api'},
  status:{checking:'consultando',complete:'concluida',partial:'parcial',unavailable:'indisponivel',skipped:'dispensada'},
};
export const draftFields = ['rewrite','consultation','business','overview','outside','ask_base','shortcut',
  'maintenance','period','facts','proposals','chosen','rehearsal'];
export function approved(draft) {
  const result = structuredClone(draft);
  for (const key of draftFields) delete result[key];
  for (const agent of result.agents) delete agent.proposal;
  return result;
}

export const fieldNames = Object.assign(Object.create(null),
  Object.fromEntries(Object.entries({...keys,...values.type}).map(([key,id])=>[id,key])),
  {'validar-final':'final-validation'});
const legacyKeys = new Set(Object.values(keys));
function convert(node, parent = '') {
  if (Array.isArray(node)) return node.map(item => convert(item,parent));
  if (!node || typeof node !== 'object') return node;
  const entries = [];
  for (const [key,value] of Object.entries(node)) {
    if (legacyKeys.has(key) || key === 'resumo' || ['__proto__','prototype','constructor'].includes(key))
      throw new Error('Mixed or invalid team key: '+key);
    let target = Object.hasOwn(keys,key) ? keys[key] : key;
    if (parent === 'consultation' && key === 'summary') target = 'resumo';
    let mapped = convert(value,key);
    if (Object.hasOwn(values,key) && !(key === 'type' && parent === 'proposals')) {
      if (!Object.hasOwn(values[key],value)) throw new Error('Invalid '+key);
      mapped = values[key][value];
    }

    entries.push([target,mapped]);
  }
  if (new Set(entries.map(([k]) => k)).size !== entries.length) throw new Error('Conflicting team fields.');
  return Object.fromEntries(entries);
}

export function panelData(source) {
  if (version(source) === 1) return source;
  if (typeof source.language !== 'string' || !/^[a-z]{2,3}(?:[-_][a-z\d]{2,8})*$/i.test(source.language))
    throw new Error('Expected language, e.g. pt-BR or en.');
  const team = convert(source);
  team.idioma = source.language.trim().replaceAll('_','-');
  const ids = new Set();
  for (const a of team.agents ?? []) {
    if (typeof a?.id !== 'string' || !rolePattern.test(a.id)) throw new Error('Invalid v2 role id.');
    const name = a.id.replaceAll('-','_');
    if (ids.has(name)) throw new Error('Duplicate adapter name: '+name);
    ids.add(name);
  }
  // Only the renderer uses the historical identifiers for graph nodes.
  const graphId = id => {
    if (id === 'business') return 'negocio';
    if (id === 'builder') return id;
    if (!rolePattern.test(id)) throw new Error('Invalid role identifier.');
    return ({'code-reviewer':'revisor-codigo','test-reviewer':'revisor-testes',
      acceptance:'aceite'}[id] ?? id.replace(/^lens-/, 'lente-'));
  };
  for (const a of [...(team.agents ?? []),...(team.ensaio?.agents ?? [])]) a.id = graphId(a.id);
  for (const a of [...(team.propostas ?? []),...(team.ensaio?.ajustes ?? [])]) if(a.agent) a.agent = graphId(a.agent);
  return team;
}
export function localizedText(language) {
  const code = typeof language === 'string' ? language.trim().toLowerCase().replace(/_/g, '-') : '';
  return !code || code === 'pt' || code.startsWith('pt-') ? 'pt' : 'en';
}

// Preserve the exact English draft, including user text, at each displayed step.
// Only the in-memory renderer needs the original graph and field names.
export const stepNames = Object.fromEntries(Object.entries(steps).map(([key, id]) => [id, key]));
export function readPanelHistory(value, modern) {
  if (!modern) return value;
  if (!v2(value) || !Array.isArray(value.steps) || Object.hasOwn(value,'passos'))
    throw new Error('Expected version 2 panel history.');
  const {skill,codex,base} = value;
  const history = {skill,codex,passos:value.steps.map(({id,draft,answer}) => {
    if (!v2(draft) || !(Object.hasOwn(steps,id) || ['builder','base','allowlist'].includes(id)))
      throw new Error('Invalid panel history step.');
    return {id:steps[id] ?? id, r:panelData(draft), draft, resposta:answer};
  })};
  if (base) {
    if (!v2(base)) throw new Error('Incompatible panel baseline.');
    history.base = panelData(base);
    history.originalBase = base;
  }
  return history;
}
export function savePanelHistory(history, modern) {
  if (!modern) return history;
  const {skill,codex,originalBase,passos} = history;
  return {schema_version:2,skill,codex,base:originalBase,
    steps:passos.map(({id,draft,resposta})=>({id:stepNames[id] ?? id,draft,answer:resposta}))};
}
