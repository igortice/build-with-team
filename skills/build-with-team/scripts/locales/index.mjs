// Team language selects the UI. Unspecified legacy teams default to Portuguese.
import pt from './pt.mjs';
import en from './en.mjs';
import {localizedText, fieldNames, stepNames} from '../schema.mjs';

// Only schema identifiers in fixed validation messages may change. Substitute
// project strings, paths and user-authored rules after adapting the template.
function diagnosticText(text) {
  return text.replace(/"([\w.-]+)"/g, (match,key) =>
    '"'+key.split('.').map(part=>fieldNames[part] ?? part).join('.')+'"')
    .replaceAll('propostas[','proposals[').replaceAll('ensaio.ajustes[','rehearsal.adjustments[')
    .replaceAll('revisor-codigo','code-reviewer').replaceAll('revisor-testes','test-reviewer')
    .replaceAll('lente-<nome>','lens-<name>').replaceAll('"gravado"','"saved"')
    .replace(/produz, revisa, lente (ou|or) aceite/g,'writer, reviewer, lens $1 acceptance')
    .replace(/comando, api (ou|or) tela/g,'command, api $1 screen')
    .replaceAll('"falso positivo"','"false_positive"').replaceAll('"achado real"','"finding"')
    .replaceAll('"não rodou"','"skipped"');
}

function diagnostic(key,entry) {
  if (typeof entry === 'string') return diagnosticText(entry);
  if (key === 'naoServe') return (path,step,list) => entry(path,stepNames[step] ?? step,list);
  return (...args) => {
    const slots = args.map((value,i)=> value === undefined || value === null || value === '' ? value : '\0'+i+'\0');
    const template = diagnosticText(entry(...slots));
    return template.replace(/\0(\d+)\0/g,(_,i)=> {
      const value = args[i];
      if (key === 'faltaCampo' && i === '1') return fieldNames[value] ?? value;
      if (key === 'tipoErrado' && i !== '0') return fieldNames[value] ?? value;
      return value;
    });
  };
}

function modernLabels(dictionary) {
  function labels(entry) {
    if (typeof entry === 'string') return entry.replaceAll('negocio.md','business.md')
      .replaceAll('resposta.txt','answer.txt').replaceAll('rascunho.json','draft.json')
      .replaceAll('historico.md','history.md').replaceAll('--conferir','--check');
    if (Array.isArray(entry)) return entry.map(labels);
    if (entry && typeof entry === 'object') return Object.fromEntries(Object.entries(entry).map(([key,value])=>[key,labels(value)]));
    return entry;
  }
  const result = labels(dictionary);
  for (const group of [result.montar.validar,result.passo.rascunho]) {
    for (const key of Object.keys(group)) group[key] = diagnostic(key,group[key]);
  }
  return result;
}
const modernPt = modernLabels(pt), modernEn = modernLabels(en);

export function stringsFor(language, modern = false) {
  if (localizedText(language) === 'pt') return modern ? modernPt : pt;
  return modern ? modernEn : en;
}
export { stringsFor as textosDe };
