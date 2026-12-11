// O ponto único que escolhe o dicionário pela língua do time (o "idioma" do rascunho ou do team.json).
// Sem idioma, com um idioma vazio ou que não é texto, ou com "pt" ou "pt-..." (sem diferenciar maiúsculas, sem os
// espaços em volta, e com "pt_BR" valendo "pt-BR"): o português. Qualquer outra língua: o inglês.
import pt from './pt.mjs';
import en from './en.mjs';

export const textosDe = (idioma) => {
  const codigo = typeof idioma === 'string' ? idioma.trim().toLowerCase().replace(/_/g, '-') : '';
  return !codigo || codigo === 'pt' || codigo.startsWith('pt-') ? pt : en;
};
