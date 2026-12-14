// A lista é opcional, local ao projeto e independente da aprovação dos agentes.
// Comandos complexos continuam disponíveis com a autorização normal do cliente.
import { exigirSemSegredos } from './segredos.mjs';

const git = new Set([
  'git status', 'git status --porcelain', 'git status --porcelain -uall',
  'git branch --show-current', 'git rev-parse HEAD', 'git rev-parse --show-toplevel',
  'git diff', 'git diff --stat', 'git diff --check', 'git diff --cached --raw',
  'git ls-files', 'git log -1 --oneline',
]);
const objeto = x => x && typeof x === 'object' && !Array.isArray(x);
const erro = () => { throw new Error('Invalid optional Claude permissions. Leave them out and use normal prompts.'); };

function comandos(dados) {
  const possiveis = new Set([...dados.builder.validar, ...(dados.builder.validar_final ?? [])]);
  const aceite = dados.agents.find(a => a.tipo === 'aceite');
  for (const item of aceite?.como ?? []) {
    if (!/^(?:-\s*)?(?:Ligar|Onde|Desligar|Start|Where|Stop):/i.test(item.trim())) continue;
    for (const m of item.matchAll(/\x60([^\x60\r\n]+)\x60/g)) possiveis.add(m[1]);
  }
  return possiveis;
}

export function proporPermissoes(dados, pedido, config) {
  if (!dados.ferramentas.includes('claude') || dados.builder.allowlist !== true ||
      !Array.isArray(pedido) || !pedido.length || !objeto(config)) erro();
  const permissoes = config.permissions === undefined ? {} : config.permissions;
  if (!objeto(permissoes)) erro();
  const atuais = permissoes.allow === undefined ? [] : permissoes.allow;
  if (!Array.isArray(atuais) || atuais.some(x => typeof x !== 'string')) erro();
  const permitidos = comandos(dados);
  const adicionar = [];
  for (const cmd of new Set(pedido)) {
    if (typeof cmd !== 'string') erro();
    exigirSemSegredos(cmd);
    // Sem curingas, expansões, redirecionamentos, interpretadores genéricos ou texto livre.
    const literal = /^(?:(?:npm|pnpm|yarn) (?:test|run [\w][\w:-]*)|make [\w][\w-]*|node (?:--check (?:\.\/)?\w[\w./-]*\.[cm]?js|(?:--test|(?:\.\/)?\w[\w./-]*\.[cm]?js)(?: \w[\w./:-]*)*))$/.test(cmd);
    if (!git.has(cmd) && !(permitidos.has(cmd) && literal && !cmd.includes('..') && !/[\r\n]/.test(cmd))) erro();
    const regra = 'Bash(' + cmd + ')';
    if (!atuais.includes(regra)) adicionar.push(regra);
  }
  return {
    adicionar,
    config: { ...config, permissions: { ...permissoes, allow: [...atuais, ...adicionar] } },
  };
}
