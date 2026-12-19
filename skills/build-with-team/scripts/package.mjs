// Pure transformations for the private package. The installer checks results against the approved draft.
import { stringsFor } from './locales/index.mjs';
import { assertNoSecrets } from './secrets.mjs';

export function replaceLiteral(isText, excerpt, nextValue) {
  if (typeof isText !== 'string' || typeof excerpt !== 'string' || !excerpt || typeof nextValue !== 'string') {
    throw new Error('Expected a nonempty literal to replace.');
  }
  const i = isText.indexOf(excerpt);
  if (i < 0 || isText.indexOf(excerpt, i + 1) !== -1) {
    throw new Error('Expected exactly one match. Check the original role.');
  }
  // Treat replacement text literally, including dollar sequences with special meaning in String.replace.
  const outcome = isText.slice(0, i) + nextValue + isText.slice(i + excerpt.length);
  assertNoSecrets(outcome);
  return outcome;
}

export function makeBusiness({ projeto: projectInfo, idioma: language, negocio: businessData, schema_version }) {
  const isLine = fieldValue => typeof fieldValue === 'string' && fieldValue.trim() && !/[\r\n]/.test(fieldValue);
  const listItems = entries => Array.isArray(entries) && entries.every(isLine);
  if (!isLine(projectInfo) || typeof businessData?.produto !== 'string' || !businessData.produto.trim() ||
      /^\s*## /m.test(businessData.produto) || !listItems(businessData.regras) || !listItems(businessData.fora_do_escopo)) {
    throw new Error('Check the project, business description and single-line list items.');
  }
  const pt = stringsFor(language).lang === 'pt-BR';
  const emptyText = pt ? 'Nenhuma ainda.' : 'None yet.';
  const rules = businessData.regras.map((s, i) => (i + 1) + '. ' + s.trim());
  const outside = businessData.fora_do_escopo.map(s => '- ' + s.trim());
  const isText = [
    schema_version === 2 ? '<!-- build-with-team · business · template v2 -->' : '<!-- build-with-team · negocio · molde v1 -->',
    (pt ? '# O negócio do ' : '# The business of ') + projectInfo, '',
    pt ? '## O que é e para quem' : '## The product and for whom', businessData.produto.trim(), '',
    pt ? '## Regras que nunca mudam' : '## Rules that never change', rules.join('\n') || emptyText, '',
    pt ? '## Fora do escopo' : '## Out of scope', outside.join('\n') || emptyText, '',
  ].join('\n');
  assertNoSecrets(isText);
  return isText;
}

// Keep existing imports working for callers of the original API.
export { replaceLiteral as substituirLiteral, makeBusiness as gerarNegocio };
