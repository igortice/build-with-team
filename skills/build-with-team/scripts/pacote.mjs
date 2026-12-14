// Transformações puras para o pacote privado. O instalador ainda confere os
// arquivos resultantes contra o rascunho aprovado antes de qualquer gravação.
import { textosDe } from './textos/index.mjs';
import { exigirSemSegredos } from './segredos.mjs';

export function substituirLiteral(texto, trecho, novo) {
  if (typeof texto !== 'string' || typeof trecho !== 'string' || !trecho || typeof novo !== 'string') {
    throw new Error('Expected a nonempty literal to replace.');
  }
  const i = texto.indexOf(trecho);
  if (i < 0 || texto.indexOf(trecho, i + 1) !== -1) {
    throw new Error('Expected exactly one match. Check the original role.');
  }
  // Não interpretar $&, $`, $' ou $$ do texto fornecido pelo usuário.
  const resultado = texto.slice(0, i) + novo + texto.slice(i + trecho.length);
  exigirSemSegredos(resultado);
  return resultado;
}

export function gerarNegocio({ projeto, idioma, negocio }) {
  const linha = valor => typeof valor === 'string' && valor.trim() && !/[\r\n]/.test(valor);
  const lista = itens => Array.isArray(itens) && itens.every(linha);
  if (!linha(projeto) || typeof negocio?.produto !== 'string' || !negocio.produto.trim() ||
      /^\s*## /m.test(negocio.produto) || !lista(negocio.regras) || !lista(negocio.fora_do_escopo)) {
    throw new Error('Check the project, business description and single-line list items.');
  }
  const pt = textosDe(idioma).lang === 'pt-BR';
  const vazio = pt ? 'Nenhuma ainda.' : 'None yet.';
  const regras = negocio.regras.map((s, i) => (i + 1) + '. ' + s.trim());
  const fora = negocio.fora_do_escopo.map(s => '- ' + s.trim());
  const texto = [
    '<!-- build-with-team · negocio · molde v1 -->',
    (pt ? '# O negócio do ' : '# The business of ') + projeto, '',
    pt ? '## O que é e para quem' : '## The product and for whom', negocio.produto.trim(), '',
    pt ? '## Regras que nunca mudam' : '## Rules that never change', regras.join('\n') || vazio, '',
    pt ? '## Fora do escopo' : '## Out of scope', fora.join('\n') || vazio, '',
  ].join('\n');
  exigirSemSegredos(texto);
  return texto;
}
