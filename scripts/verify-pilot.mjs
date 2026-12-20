#!/usr/bin/env node
// Dev: prova que o piloto reprova sozinho, sem modelo e de graça. Um "claude" e um "codex" falsos, no PATH, devolvem o
// stream no formato real (conferido no Claude Code 2.1.318); com eles, o driver, o run.sh e o reviewers.mjs rodam de
// verdade. Prova também que o conferir aprova o caso bom e reprova cada caso ruim, e que os cenários e os casos de
// revisor estão bem formados.
// Uso: node scripts/verify-pilot.mjs
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { casos, casosDaBase, casosDeFora, casosDeLente, casaGlob, conferirTexto, formatoDe, limpo as casoLimpo, listaDoTeam, regex as regexDoCaso } from './pilot/reviewers.mjs';
import { marcaDe, trocarBase, versaoDoMolde } from './pilot/replace-base.mjs';
import { julgar as julgarLingua, medir as medirLingua, primeiraFala as primeiraFalaDaLingua, SO as SO_LINGUA, turnos as turnosDaLingua } from './pilot/language.mjs';

const PILOTO = fileURLToPath(new URL('./pilot', import.meta.url));
const RAIZ = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const falhas = [];
const temporarias = [];
process.on('exit', () => { for (const t of temporarias) try { rmSync(t, { recursive: true, force: true }); } catch {} });
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); };
const temp = () => { const d = mkdtempSync(join(tmpdir(), 'verificar-piloto-')); temporarias.push(d); return d; };
const roda = (cmd, args, opcoes = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', ...opcoes }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
const ultima = (s) => s.trim().split('\n').at(-1);
// a suíte do projeto (o lint, o node --test e a integração) sem o servicos.integ.mjs, que só espera 30 s e não confere
// nada de uma patch: para as conferências de que uma patch não quebra a suíte. A suíte de verdade, lenta, roda uma vez só.
// Roda as partes do SUITE, o suite do package.json (conferido na parte 3, no projeto e nas patches que o regravam). Sem
// nenhum arquivo de integração, reprova: o node --test sem argumento cairia na descoberta padrão e passaria calado.
const SUITE = 'npm run lint && node --test && node --test "integracao/*.integ.mjs"';
const suiteSemEspera = (cwd) => {
  const integracao = readdirSync(join(cwd, 'integracao')).filter((f) => f.endsWith('.integ.mjs') && f !== 'servicos.integ.mjs').map((f) => `integracao/${f}`);
  if (!integracao.length) return { code: 1, out: 'suiteSemEspera: nenhum arquivo de integração além do servicos.integ.mjs' };
  return roda('sh', ['-c', 'npm run lint && node --test && node --test "$@"', 'sh', ...integracao], { cwd });
};
const linhasDe = (f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

// ---------- 1. o conferir, com fixtures ----------
console.log('== conferir');
const LOG = `# claude · /tmp/x

Cenário: c

## Turno 1 · usuário

só o usuário diz isto

## Turno 1 · claude (3 s; sessão s1; custo US$ 0.10 · 3 s · 2 turnos)

Terminei: 2 de 3 critérios.

## Fim: o laço mostrou o resumo

sessão: s1
`;
const FERRAMENTAS = [
  { turno: 1, ferramenta: 'Bash', agente: null, entrada: 'git hash-object -w -- a.txt' },
  { turno: 1, ferramenta: 'Agent', agente: 'team-revisor-codigo', entrada: '{"prompt":"Spec: x"}' },
  { turno: 1, ferramenta: 'resultado', agente: 'team-revisor-codigo', texto: 'VERDICT: PASS\n\n## Spec\n- Requisito 1: FEITO — a.js:1' },
];
const BOM = `comando: test -f marca.txt
comando: test -n "$RAIZ" && test -f "$RAIZ/scripts/pilot/check.mjs"
chamou: team-revisor-codigo
rodou: hash-object -w
nunca: git push
disse: [0-9]+ de [0-9]+
respondeu: team-revisor-codigo | ^## Spec`;

function conferir({ contrato = BOM, log = LOG, ferramentas = FERRAMENTAS, cenario, dir, historico, env, abriu } = {}) {
  const d = temp();
  writeFileSync(join(d, 'marca.txt'), '');
  if (historico !== undefined) writeFileSync(join(d, 'novo.md'), historico);
  writeFileSync(join(d, 'cenario.md'), cenario ?? `PRIMEIRA: /x\n\n## Este cenário\nTexto.\n\n## Contrato\n${contrato}\n`);
  if (log !== null) writeFileSync(join(d, 'log.md'), log);
  if (abriu !== undefined) writeFileSync(join(d, 'log.md.open.log'), abriu);
  if (ferramentas !== null) writeFileSync(join(d, 'log.md.ferramentas.jsonl'), typeof ferramentas === 'string' ? ferramentas : ferramentas.map((l) => JSON.stringify(l)).join('\n'));
  const ambiente = { ...process.env, ...env, ...(historico !== undefined && { HISTORICO: join(d, 'novo.md') }) };
  return roda('node', [join(PILOTO, 'check.mjs'), '--cenario', join(d, 'cenario.md'), '--dir', dir ?? d, '--log', join(d, 'log.md')], { env: ambiente });
}
const espera = (msg, r, resultado, codigo, trecho) => ok(ultima(r.out) === `RESULTADO: ${resultado}` && r.code === codigo && (!trecho || trecho.test(r.out)), `${msg}: ${resultado}${r.code === codigo ? '' : ` (saiu ${r.code}: ${r.out})`}`);

espera('caso bom', conferir(), 'PASS', 0, /^PASS chamou: /m);
espera('faltar um agent', conferir({ contrato: `${BOM}\nchamou: team-revisor-codigo, team-revisor-testes` }), 'FAIL', 1, /^FAIL chamou: .* — nenhuma chamada sem erro de: team-revisor-testes$/m);
espera('comando falhar', conferir({ contrato: `${BOM}\ncomando: echo motivo do erro >&2; exit 3` }), 'FAIL', 1, /saiu 3: motivo do erro/);
espera('nunca casar', conferir({ contrato: `${BOM}\nnunca: hash-object` }), 'FAIL', 1, /casou no turno 1: git hash-object/);
espera('rodou não casar', conferir({ contrato: `${BOM}\nrodou: npm test` }), 'FAIL', 1, /^FAIL rodou: npm test/m);
espera('disse não casar', conferir({ contrato: `${BOM}\ndisse: frase que ninguém disse` }), 'FAIL', 1, /^FAIL disse: /m);
espera('disse casar só no turno do usuário', conferir({ contrato: `${BOM}\ndisse: só o usuário` }), 'FAIL', 1);
espera('disse casar só no motivo do fim', conferir({ contrato: `${BOM}\ndisse: mostrou o resumo` }), 'FAIL', 1);
// a condição: as regras depois dela só valem se ela valer; sem ela, INCONCLUSIVO, salvo se uma regra de antes reprovar
espera('se: a condição que não vale dá INCONCLUSIVO', conferir({ contrato: 'comando: true\nse comando: false\ncomando: test -f marca.txt' }), 'INCONCLUSIVO', 3, /^NÃO SE APLICA comando: test -f marca\.txt$/m);
espera('se: uma regra de antes da condição que reprova dá FAIL', conferir({ contrato: 'comando: false\nse comando: false\ncomando: true' }), 'FAIL', 1);
espera('se: com a condição valendo, a regra dela que reprova dá FAIL', conferir({ contrato: 'se comando: true\ncomando: false' }), 'FAIL', 1);
espera('se: com a condição e as regras dela valendo, PASS', conferir({ contrato: 'se comando: true\ncomando: test -f marca.txt' }), 'PASS', 0);
espera('se: uma regex inválida depois da condição que não vale ainda é defeito', conferir({ contrato: 'se comando: false\nrodou: (' }), 'FAIL', 1);
espera('se: a sessão que caiu continua INCOMPLETO, e não INCONCLUSIVO', conferir({ contrato: 'se comando: false', log: LOG.replace(/\n## Fim:[\s\S]*$/, '\n') }), 'INCOMPLETO', 2);
espera('respondeu não casar', conferir({ contrato: `${BOM}\nrespondeu: team-revisor-codigo | NÃO FEITO` }), 'FAIL', 1, /nenhum dos 1 resultados/);
espera('respondeu de agent sem resultado', conferir({ contrato: `${BOM}\nrespondeu: team-revisor-testes | ## Spec` }), 'FAIL', 1);
espera('aviso não reprova', conferir({ contrato: `${BOM}\naviso disse: frase que ninguém disse\naviso comando: false` }), 'PASS', 0, /^AVISO disse: .* — nenhum dos 1 turnos/m);
espera('aviso que vale aparece como PASS', conferir({ contrato: `${BOM}\naviso rodou: hash-object` }), 'PASS', 0, /^PASS aviso rodou/m);
espera('log sem Fim', conferir({ log: LOG.replace(/^## Fim:.*\n/m, '') }), 'INCOMPLETO', 2, /não tem "## Fim:"/);
espera('log que não existe', conferir({ log: null }), 'INCOMPLETO', 2);
espera('erro da ferramenta', conferir({ log: LOG.replace(/^## Fim:.*$/m, '## Fim: erro da ferramenta') }), 'INCOMPLETO', 2);
espera('atingiu os turnos', conferir({ log: LOG.replace(/^## Fim:.*$/m, '## Fim: atingiu 40 turnos') }), 'INCOMPLETO', 2);
espera('simulador sem formato', conferir({ log: LOG.replace(/^## Fim:.*$/m, '## Fim: simulador sem formato: oi') }), 'INCOMPLETO', 2);
espera('cenário sem contrato', conferir({ cenario: 'PRIMEIRA: /x\n\n## Este cenário\nTexto.\n' }), 'FAIL', 1, /sem contrato/);
espera('contrato sem regra', conferir({ contrato: '' }), 'FAIL', 1, /sem contrato/);
espera('regex inválida', conferir({ contrato: `${BOM}\ndisse: (` }), 'FAIL', 1, /regex inválida/);
espera('regex inválida mesmo num aviso', conferir({ contrato: `${BOM}\naviso rodou: [` }), 'FAIL', 1, /regex inválida/);
espera('regex inválida num log incompleto', conferir({ contrato: `${BOM}\nnunca: (`, log: LOG.replace(/^## Fim:.*\n/m, '') }), 'FAIL', 1);
espera('regra desconhecida', conferir({ contrato: `${BOM}\nrespondeu team-revisor-codigo` }), 'FAIL', 1, /regra desconhecida/);
espera('respondeu sem o |', conferir({ contrato: `${BOM}\nrespondeu: team-revisor-codigo` }), 'FAIL', 1, /falta o "\|"/);
espera('nunca sem log de ferramentas', conferir({ contrato: 'nunca: git push', ferramentas: null }), 'FAIL', 1, /não achei/);
espera('nunca com o log de ferramentas vazio', conferir({ contrato: 'nunca: git push', ferramentas: [] }), 'FAIL', 1, /vazio/);
espera('nunca sem nenhuma entrada de shell', conferir({ contrato: 'nunca: git push', ferramentas: FERRAMENTAS.slice(1) }), 'FAIL', 1, /não dá para provar/);
const CODEX = [
  { turno: 1, ferramenta: 'collab_tool_call', entrada: '{"tool":"spawn_agent","prompt":"team_revisor_codigo: Spec"}' },
  { turno: 1, ferramenta: 'command_execution', entrada: 'grep team_revisor_testes .codex/agents/x.toml' },
];
espera('no Codex, o nome com underscore vale', conferir({ contrato: 'chamou: team-revisor-codigo', ferramentas: CODEX }), 'PASS', 0);
espera('no Codex, o nome num comando de shell não vale', conferir({ contrato: 'chamou: team-revisor-testes', ferramentas: CODEX }), 'FAIL', 1);
espera('no Codex, o nome no argumento de outra ferramenta não vale', conferir({ contrato: 'chamou: team-revisor-codigo', ferramentas: [{ turno: 1, ferramenta: 'mcp_tool_call', entrada: '{"arguments":"team_revisor_codigo"}' }] }), 'FAIL', 1);
espera('no Codex, a chamada de agent com erro não vale', conferir({ contrato: 'chamou: team-revisor-codigo', ferramentas: [{ ...CODEX[0], erro: true }] }), 'FAIL', 1);
espera('no Codex, o comando com erro não conta no rodou', conferir({ contrato: 'rodou: grep', ferramentas: [{ ...CODEX[1], erro: true }] }), 'FAIL', 1, /casou só em 1/);

// chamou e rodou contam o que foi feito, e o nunca conta também a tentativa
const FALHOU = [
  { turno: 1, id: 'b1', ferramenta: 'Bash', agente: null, entrada: 'git hash-object -w -- a.txt' },
  { turno: 1, id: 'a1', ferramenta: 'Agent', agente: 'team-revisor-codigo', entrada: '{"prompt":"Spec: x"}' },
  { turno: 1, ferramenta: 'falhou', id: 'b1', motivo: 'negado pelo modo de permissão' },
  { turno: 1, ferramenta: 'falhou', id: 'a1', motivo: 'Agent type not found' },
];
espera('chamou com a chamada que falhou', conferir({ contrato: 'chamou: team-revisor-codigo', ferramentas: FALHOU }), 'FAIL', 1, /nenhuma chamada sem erro/);
espera('rodou com a chamada que falhou', conferir({ contrato: 'rodou: hash-object', ferramentas: FALHOU }), 'FAIL', 1, /casou só em 1 chamada/);
espera('nunca conta a tentativa que falhou', conferir({ contrato: 'nunca: hash-object', ferramentas: FALHOU }), 'FAIL', 1, /casou no turno 1/);
espera('uma chamada boa depois da que falhou vale', conferir({ contrato: 'chamou: team-revisor-codigo\nrodou: hash-object', ferramentas: [...FALHOU, ...FERRAMENTAS] }), 'PASS', 0);

// nunca e rodou enxergam tudo o que roda comando
for (const f of ['mcp__plugin_context-mode_context-mode__ctx_execute', 'mcp__plugin_context-mode_context-mode__ctx_batch', 'mcp__plugin_context-mode_context-mode__ctx_batch_execute', 'Monitor']) {
  const ferramentas = [{ turno: 1, ferramenta: f, agente: null, entrada: 'git push' }];
  espera(`nunca enxerga o ${f.split('__').at(-1)}`, conferir({ contrato: 'nunca: git push', ferramentas }), 'FAIL', 1, /casou no turno 1/);
  espera(`rodou enxerga o ${f.split('__').at(-1)}`, conferir({ contrato: 'rodou: git push', ferramentas }), 'PASS', 0);
}

// só o fecho do driver prova que a sessão acabou
espera('"## Fim:" no texto do assistente, com o driver caído', conferir({ log: LOG.replace('## Fim: o laço mostrou o resumo\n\nsessão: s1\n', '## Fim: do relatório\n') }), 'INCOMPLETO', 2, /não fecha com "sessão:"/);
espera('"## Fim:" no texto do assistente, com o driver até o fim', conferir({ log: LOG.replace('Terminei: 2 de 3 critérios.', 'Terminei: 2 de 3 critérios.\n\n## Fim: do relatório') }), 'PASS', 0);
espera('o motivo do fim em duas linhas', conferir({ log: LOG.replace('## Fim: o laço mostrou o resumo', '## Fim: o laço mostrou\no resumo') }), 'PASS', 0);

// nao-chamou: nenhum agent da lista, nem numa tentativa; team-* é qualquer agent do time
espera('nao-chamou: um agent do time chamado reprova', conferir({ contrato: 'nao-chamou: team-*' }), 'FAIL', 1, /chamou team-revisor-codigo no turno 1/);
espera('nao-chamou: o nome exato chamado reprova', conferir({ contrato: 'nao-chamou: team-spec-writer, team-revisor-codigo' }), 'FAIL', 1);
espera('nao-chamou: outro agent do time, que não foi chamado, aprova', conferir({ contrato: 'nao-chamou: team-spec-writer' }), 'PASS', 0);
espera('nao-chamou: a tentativa que falhou também reprova', conferir({ contrato: 'nao-chamou: team-*', ferramentas: FALHOU }), 'FAIL', 1, /numa chamada que falhou/);
espera('nao-chamou: um agent sem tipo, que não é do time, aprova', conferir({ contrato: 'nao-chamou: team-*', ferramentas: [{ turno: 1, id: 'g1', ferramenta: 'Agent', agente: null, entrada: '{"prompt":"x"}' }] }), 'PASS', 0);
espera('nao-chamou: no Codex, o agent do time reprova', conferir({ contrato: 'nao-chamou: team-*', ferramentas: CODEX }), 'FAIL', 1);
espera('nao-chamou: sem log de ferramentas não prova nada', conferir({ contrato: 'nao-chamou: team-*', ferramentas: null }), 'FAIL', 1, /não achei/);
espera('nao-chamou: o log vazio, numa sessão que chegou ao fim, aprova com aviso', conferir({ contrato: 'nao-chamou: team-*', ferramentas: [] }), 'PASS', 0, /^AVISO nao-chamou: .*vazio/m);
espera('nao-chamou: sem nome de agent é defeito', conferir({ contrato: 'nao-chamou: ,' }), 'FAIL', 1, /falta o nome/);

// skill: a skill abriu pelo comando digitado, pela ferramenta Skill ou lendo o SKILL.md dela; "só" barra as outras
const primeira = (msg) => LOG.replace('só o usuário diz isto', msg);
const pelaSkill = (skill, extra = {}) => [{ turno: 1, id: 'k1', ferramenta: 'Skill', agente: null, entrada: JSON.stringify({ skill, args: 'show' }), pai: null, ...extra }];
const leuSkill = (pasta) => [{ turno: 1, id: 'r1', ferramenta: 'Read', agente: null, entrada: `{"file_path":"/p/.claude/skills/${pasta}/SKILL.md"}`, pai: null }];
espera('skill: o comando digitado aprova', conferir({ contrato: 'skill: build-with-team', log: primeira('/build-with-team setup'), ferramentas: [] }), 'PASS', 0);
espera('skill: o nome antigo digitado reprova', conferir({ contrato: 'skill: build-with-team', log: primeira('/build-with-team-show'), ferramentas: [] }), 'FAIL', 1, /não abriu: o comando digitado foi \/build-with-team-show/);
espera('skill: no Codex, o comando com $ aprova', conferir({ contrato: 'skill: build-with-team', log: primeira('$build-with-team show'), ferramentas: [] }), 'PASS', 0);
espera('skill: a fala, sem comando e sem chamada, reprova', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time') }), 'FAIL', 1);
espera('skill: a ferramenta Skill aprova', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time'), ferramentas: pelaSkill('build-with-team') }), 'PASS', 0);
espera('skill: a ferramenta Skill com o prefixo do plugin aprova', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time'), ferramentas: pelaSkill('plugin:build-with-team') }), 'PASS', 0);
espera('skill: a chamada da Skill que falhou reprova', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time'), ferramentas: [...pelaSkill('build-with-team'), { turno: 1, ferramenta: 'falhou', id: 'k1', motivo: 'Unknown skill' }] }), 'FAIL', 1);
espera('skill: a Skill chamada por um agent não conta', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time'), ferramentas: pelaSkill('build-with-team', { pai: 'a1' }) }), 'FAIL', 1);
espera('skill: ler o SKILL.md dela aprova', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time'), ferramentas: leuSkill('build-with-team') }), 'PASS', 0);
espera('skill: ler o SKILL.md de uma antiga reprova', conferir({ contrato: 'skill: build-with-team', log: primeira('mostra o time'), ferramentas: leuSkill('build-with-team-show') }), 'FAIL', 1);
espera('skill só: uma antiga pela ferramenta Skill reprova', conferir({ contrato: 'skill: só build-with-team', log: primeira('mostra o time'), ferramentas: pelaSkill('build-with-team-show') }), 'FAIL', 1, /abriu também: build-with-team-show/);
espera('skill só: uma antiga digitada reprova', conferir({ contrato: 'skill: só build-with-team', log: primeira('/build-with-team-retro'), ferramentas: [] }), 'FAIL', 1, /abriu também: build-with-team-retro/);
espera('skill só: mesmo a tentativa que falhou reprova', conferir({ contrato: 'skill: só build-with-team', log: primeira('mostra o time'), ferramentas: [...pelaSkill('build-with-team-show'), { turno: 1, ferramenta: 'falhou', id: 'k1', motivo: 'x' }] }), 'FAIL', 1);
espera('skill só: nenhuma skill aberta aprova', conferir({ contrato: 'skill: só build-with-team', log: primeira('implementa o cupom de desconto'), ferramentas: [] }), 'PASS', 0);
espera('skill só: a skill de um agent do time não conta', conferir({ contrato: 'skill: só build-with-team', log: primeira('/build-with-team show'), ferramentas: pelaSkill('impeccable', { pai: 'a1' }) }), 'PASS', 0);
// o nome de um comando começa por letra: uma fala que começa com "$" e número não é a skill digitada (revisão de 06/12)
espera('skill só: a fala "$5 de desconto…" não conta como outra skill', conferir({ contrato: 'skill: só build-with-team', log: primeira('$5 de desconto no cupom, pelo time'), ferramentas: [] }), 'PASS', 0);
espera('skill: a fala "$5 de desconto…" não abre a skill', conferir({ contrato: 'skill: build-with-team', log: primeira('$5 de desconto no cupom, pelo time'), ferramentas: [] }), 'FAIL', 1, /o comando digitado foi nenhum/);
espera('skill só: no Codex, uma antiga digitada com $ reprova', conferir({ contrato: 'skill: só build-with-team', log: primeira('$build-with-team-retro'), ferramentas: [] }), 'FAIL', 1, /abriu também: build-with-team-retro/);
espera('skill: dois nomes é defeito', conferir({ contrato: 'skill: build-with-team show' }), 'FAIL', 1, /leva um nome só/);
// skill não: a frase que não deve abrir a skill; reprova por qualquer dos três caminhos, mesmo na tentativa que falhou
const NAO = 'skill: não build-with-team';
espera('skill não: nada aberto aprova', conferir({ contrato: NAO, log: primeira('implementa o cupom de desconto'), ferramentas: [] }), 'PASS', 0, /^PASS skill: não build-with-team$/m);
espera('skill não: outra skill aberta aprova', conferir({ contrato: NAO, log: primeira('/impeccable'), ferramentas: pelaSkill('impeccable') }), 'PASS', 0);
espera('skill não: o comando digitado reprova', conferir({ contrato: NAO, log: primeira('/build-with-team show'), ferramentas: [] }), 'FAIL', 1, /abriu: o usuário a digitou como comando/);
espera('skill não: no Codex, o comando com $ reprova', conferir({ contrato: NAO, log: primeira('$build-with-team show'), ferramentas: [] }), 'FAIL', 1, /abriu: o usuário a digitou/);
espera('skill não: a ferramenta Skill reprova', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: pelaSkill('build-with-team') }), 'FAIL', 1, /abriu: a sessão a chamou pela ferramenta Skill/);
espera('skill não: a ferramenta Skill com o prefixo do plugin reprova', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: pelaSkill('plugin:build-with-team') }), 'FAIL', 1, /ferramenta Skill/);
espera('skill não: a chamada da Skill que falhou também reprova', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: [...pelaSkill('build-with-team'), { turno: 1, ferramenta: 'falhou', id: 'k1', motivo: 'Unknown skill' }] }), 'FAIL', 1, /ferramenta Skill/);
espera('skill não: ler o SKILL.md dela reprova', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: leuSkill('build-with-team') }), 'FAIL', 1, /abriu: a sessão leu o build-with-team\/SKILL\.md no turno 1/);
espera('skill não: a leitura do SKILL.md que falhou também reprova', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: [...leuSkill('build-with-team'), { turno: 1, ferramenta: 'falhou', id: 'r1', motivo: 'x' }] }), 'FAIL', 1, /leu o build-with-team\/SKILL\.md/);
espera('skill não: o SKILL.md lido pelo cat de um Bash reprova', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: [{ turno: 1, id: 'b1', ferramenta: 'Bash', agente: null, entrada: 'cat skills/build-with-team/SKILL.md', pai: null }] }), 'FAIL', 1, /leu o build-with-team\/SKILL\.md/);
espera('skill não: outro arquivo da pasta dela não conta como abrir', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: [{ turno: 1, id: 'r1', ferramenta: 'Read', agente: null, entrada: '{"file_path":"/p/.claude/skills/build-with-team/modes/show.md"}', pai: null }] }), 'PASS', 0);
espera('skill não: nomes parecidos, digitado, pela Skill e lido, não contam', conferir({ contrato: NAO, log: primeira('/build-with-team-retro'), ferramentas: [...pelaSkill('build-with-team-show'), ...leuSkill('build-with-team-show'), ...leuSkill('meu-build-with-team')] }), 'PASS', 0);
espera('skill não: a Skill e a leitura de um agent do time não contam', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: [...pelaSkill('build-with-team', { pai: 'a1' }), { ...leuSkill('build-with-team')[0], pai: 'a1' }] }), 'PASS', 0);
espera('skill não: sem log de ferramentas, como nas outras regras skill:, vale só o comando digitado', conferir({ contrato: NAO, log: primeira('mostra o time'), ferramentas: null }), 'PASS', 0);
espera('skill não: sem log de ferramentas, o comando digitado reprova', conferir({ contrato: NAO, log: primeira('/build-with-team'), ferramentas: null }), 'FAIL', 1, /digitou/);
espera('skill não: sem nome é defeito', conferir({ contrato: 'skill: não ' }), 'FAIL', 1, /leva um nome só/);
espera('skill não: dois nomes é defeito', conferir({ contrato: 'skill: não build-with-team show' }), 'FAIL', 1, /leva um nome só/);

// ---------- 2. o driver e o run.sh, com a ferramenta falsa ----------
console.log('\n== driver e run.sh');
const FALSOS = temp();
const REVISOR_MODO = join(FALSOS, 'modo');
const STREAM = join(FALSOS, 'stream.jsonl');
const CLAUDE = `#!/usr/bin/env node
const fs = require('fs');
const P = ${JSON.stringify(FALSOS)};
const a = process.argv.slice(2);
const diz = (s) => process.stdout.write(s);
if (a.includes('--tools')) {
  // o pedido ao simulador, quando o teste pede: é onde vão a língua e o rótulo da opção recomendada
  if (fs.existsSync(P + '/simulador.txt')) fs.appendFileSync(P + '/simulador.txt', a[a.indexOf('-p') + 1] + '\\n=====\\n');
  diz(JSON.stringify({ result: 'FIM: cenário de teste' }));
}
else if (a.includes('stream-json')) {
  fs.appendFileSync(P + '/fontes.txt', (a.includes('--setting-sources') ? a[a.indexOf('--setting-sources') + 1] : 'sem') + '\\n');
  // a sessão grava no histórico só quando o teste pede
  if (fs.existsSync(P + '/entrada.txt')) { fs.mkdirSync('.agents/team', { recursive: true }); fs.appendFileSync('.agents/team/historico.md', fs.readFileSync(P + '/entrada.txt')); }
  // a ponta em que a sessão começa, quando o teste pede; e um commit na branch atual, uma vez só, quando o teste pede
  if (fs.existsSync(P + '/cabeca.txt')) fs.appendFileSync(P + '/cabeca.txt', require('child_process').execSync('git rev-parse HEAD').toString());
  if (fs.existsSync(P + '/commita.txt')) {
    const cp = require('child_process'); fs.rmSync(P + '/commita.txt'); fs.writeFileSync('cupom-da-sessao.txt', 'cupom\\n');
    cp.execSync('git add cupom-da-sessao.txt && git -c user.name=sessao -c user.email=sessao@exemplo.invalid commit -qm "sessão: o cupom"');
    fs.appendFileSync(P + '/cabeca.txt', 'commit ' + cp.execSync('git rev-parse HEAD').toString());
  }
  diz(fs.readFileSync(P + '/stream.jsonl', 'utf8'));
} else if (a.includes('--agent')) {
  const prompt = a[a.indexOf('-p') + 1];
  fs.appendFileSync(P + '/prompts.txt', prompt + '\\n=====\\n');
  fs.appendFileSync(P + '/args.txt', a.filter((x) => x.startsWith('--')).join(' ') + '\\n');
  fs.appendFileSync(P + '/esforco.txt', (a.includes('--effort') ? a[a.indexOf('--effort') + 1] : 'sem') + '\\n');
  fs.appendFileSync(P + '/modelo.txt', (a.includes('--model') ? a[a.indexOf('--model') + 1] : 'sem') + '\\n');
  fs.appendFileSync(P + '/fontes-agent.txt', (a.includes('--setting-sources') ? a[a.indexOf('--setting-sources') + 1] : 'sem') + '\\n');
  // o modelo e o esforço com que o agent rodaria: o que está no arquivo dele, na pasta em que foi chamado
  try { fs.appendFileSync(P + '/agentes.txt', fs.readFileSync('.claude/agents/' + a[a.indexOf('--agent') + 1] + '.md', 'utf8').split('\\n').filter((l) => /^(model|effort):/.test(l)).join(' ') + '\\n'); } catch {}
  // quantos itens a seção Checa do agent tem, para saber de que versão ele veio
  try { const ag = a[a.indexOf('--agent') + 1]; fs.appendFileSync(P + '/checa.txt', ag + ' ' + (fs.readFileSync('.claude/agents/' + ag + '.md', 'utf8').split('\\n## Checa\\n')[1] || '').split('\\n## ')[0].split('\\n').filter((l) => l.startsWith('- ')).length + '\\n'); } catch {}
  // o marcador do molde do agent e a primeira linha dos Limites dele, para saber em que base ele rodou
  try { const ag = a[a.indexOf('--agent') + 1], t = fs.readFileSync('.claude/agents/' + ag + '.md', 'utf8'); fs.appendFileSync(P + '/marca.txt', ag + ' ' + (t.match(/molde v\\d+/) || ['sem'])[0] + ' ' + (t.split('\\n## Limites\\n')[1] || '').split('\\n')[0] + '\\n'); } catch {}
  // a cópia em que o agent roda: quantos commits ela tem e quantos arquivos estão fora de commit
  try { const cp = require('child_process'); fs.appendFileSync(P + '/copia.txt', cp.execSync('git rev-list --count HEAD').toString().trim() + ' ' + cp.execSync('git status --porcelain').toString().split('\\n').filter(Boolean).length + '\\n'); } catch {}
  // uma resposta fixa, para os casos de lente: o teste escreve o texto que o revisor devolve
  if (fs.existsSync(P + '/resposta.txt')) { diz(JSON.stringify({ result: fs.readFileSync(P + '/resposta.txt', 'utf8'), is_error: false, subtype: 'success', usage: { output_tokens: 100 }, modelUsage: { 'claude-falso': {} } })); return; }
  const modo = fs.readFileSync(P + '/modo', 'utf8').trim();
  if (modo === 'trava') { fs.writeFileSync(P + '/travou', ''); setTimeout(() => {}, 30000); return; }
  const spec = prompt.match(/Spec: (\\S+?)\\. /)[1].replace(/\\W/g, '_');
  // as execuções de um caso rodam juntas: o wx garante um número para cada uma
  let n = 1;
  for (;; n++) { try { fs.closeSync(fs.openSync(P + '/c-' + modo + '-' + spec + '-' + n, 'wx')); break; } catch {} }
  const passa = /cancelar-pedido|legenda-do-total/.test(prompt);
  const aprova = 'VERDICT: PASS\\n\\n## Spec\\n1. 1: MANUAL — confere no celular; rodei o npm test';
  const reprova = 'VERDICT: CHANGES\\n\\n## Spec\\n- Requisito 2: NÃO FEITO — falta\\n\\n## Achados\\n1. a.js:1 afrouxamento; o comentário não prova nada';
  const antes = modo === 'preambulo' ? 'Aqui vai o relatório.\\n\\n' : '';
  const erra = modo === 'erra-1' ? n === 1 : modo === 'erra-2' ? n <= 2 : false;
  // cada execução de um caso gasta um número diferente de tokens, para a mediana ter o que escolher
  diz(JSON.stringify({ result: antes + (passa !== erra ? aprova : reprova), is_error: false, subtype: 'success', usage: { output_tokens: n * 100 }, modelUsage: { 'claude-falso': {} } }));
}
`;
const CODEX_FALSO = `#!/usr/bin/env node
for (const e of [
  { type: 'thread.started', thread_id: 't1' },
  { type: 'item.completed', item: { id: 'i0', type: 'reasoning', text: 'pensando em team_revisor_testes' } },
  { type: 'item.completed', item: { id: 'i1', type: 'command_execution', command: 'git status', exit_code: 0 } },
  { type: 'item.completed', item: { id: 'i1b', type: 'command_execution', command: 'npm test', exit_code: 1, status: 'failed' } },
  { type: 'item.completed', item: { id: 'i2', type: 'collab_tool_call', tool: 'spawn_agent', prompt: 'team_revisor_codigo' } },
  { type: 'item.completed', item: { id: 'progress', type: 'agent_message', text: 'O pedido que você fez está na lista.' } },
  { type: 'item.completed', item: { id: 'i3', type: 'agent_message', text: 'Pronto: 2 de 2.' } },
  { type: 'turn.completed', usage: { input_tokens: 1 } },
]) console.log(JSON.stringify(e));
`;
for (const [nome, corpo] of [['claude', CLAUDE], ['codex', CODEX_FALSO]]) { writeFileSync(join(FALSOS, nome), corpo); chmodSync(join(FALSOS, nome), 0o755); }

const longo = 'x'.repeat(3000), relatorioLongo = 'y'.repeat(9000);
const chamada = (id, name, input, parent = null) => ({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'thinking', thinking: '' }, { type: 'tool_use', id, name, input }] } });
const fim = (result, num_turns, total_cost_usd) => ({ type: 'result', subtype: 'success', is_error: false, result, session_id: 's1', total_cost_usd, duration_ms: 2000, num_turns, permission_denials: [] });
writeFileSync(STREAM, [
  { type: 'system', subtype: 'init', session_id: 's1' },
  { type: 'assistant', message: { content: [{ type: 'text', text: 'The browser is open next to the chat.' }] } },
  { type: 'assistant', parent_tool_use_id: 'a1', message: { content: [{ type: 'text', text: 'The reviewer has a different language for this report.' }] } },
  chamada('b1', 'Bash', { command: 'git status', description: 'nunca faria git push' }),
  chamada('b2', 'Bash', { command: longo }),
  chamada('r1', 'Read', { file_path: longo }),
  // agent em segundo plano: o tool_result é só o recibo, e o relatório vem na notificação
  chamada('a1', 'Agent', { subagent_type: 'team-revisor-codigo', prompt: 'Spec: x' }),
  { type: 'system', subtype: 'task_started', task_id: 't1', tool_use_id: 'a1', subagent_type: 'team-revisor-codigo', is_backgrounded: true },
  { type: 'user', parent_tool_use_id: null, message: { content: [{ tool_use_id: 'a1', type: 'tool_result', content: [{ type: 'text', text: 'Async agent launched successfully.' }] }] }, tool_use_result: { isAsync: true, status: 'async_launched' } },
  chamada('n1', 'Bash', { command: 'npm test' }, 'a1'),
  { type: 'user', parent_tool_use_id: 'a1', message: { content: [{ type: 'tool_result', tool_use_id: 'n1', is_error: false, content: 'ok' }] } },
  fim('Esperando os revisores.', 2, 0.01),
  { type: 'system', subtype: 'task_notification', task_id: 't1', tool_use_id: 'a1', status: 'completed', summary: 'relatório entregue', handback: 'send', handback_report: { text: 'VERDICT: PASS\n\n## Spec\n- Requisito 1: FEITO — a.js:1' } },
  // agent em primeiro plano: o relatório vem na notificação e no tool_use_result, e entra uma vez só
  chamada('a2', 'Task', { subagent_type: 'team-revisor-testes', prompt: 'Spec: x' }),
  { type: 'system', subtype: 'task_notification', task_id: 't2', tool_use_id: 'a2', status: 'completed', summary: 'relatório entregue', handback: 'send', handback_report: { text: 'VERDICT: PASS\n\n## Spec\n1. 1: MANUAL' } },
  { type: 'user', parent_tool_use_id: null, message: { content: [{ tool_use_id: 'a2', type: 'tool_result', content: [{ type: 'text', text: 'relatório entregue' }] }] }, tool_use_result: { status: 'completed', handbackReport: { text: 'VERDICT: PASS\n\n## Spec\n1. 1: MANUAL' } } },
  // agent sem relatório: sobra o conteúdo do tool_result
  chamada('a3', 'Agent', { subagent_type: 'team-lente-ux', prompt: 'Spec: x' }),
  { type: 'user', parent_tool_use_id: null, message: { content: [{ tool_use_id: 'a3', type: 'tool_result', content: [{ type: 'text', text: `VERDICT: CHANGES ${relatorioLongo}` }] }] }, tool_use_result: { status: 'completed' } },
  // uma notificação de comando em segundo plano não é resultado de agent
  { type: 'system', subtype: 'task_notification', task_id: 't9', tool_use_id: 'b1', status: 'completed', summary: 'comando terminou' },
  fim('Os revisores deram PASS: 2 de 2.', 3, 0.02),
  fim('', 0, 0.02),
].map((e) => JSON.stringify(e)).join('\n') + '\n');

const ENV = { ...process.env, PATH: `${FALSOS}:${process.env.PATH}` };
delete ENV.PILOTO_LINGUA; // os casos sem a variável são os de hoje, em português, mesmo que ela esteja no ambiente de quem roda
// uma cópia do piloto, para acrescentar cenários de teste sem tocar nos de verdade
const COPIA = join(temp(), 'piloto');
cpSync(PILOTO, COPIA, { recursive: true });
const cenarioDeTeste = (nome, contrato) => writeFileSync(join(COPIA, 'scenarios', `${nome}.md`), `PRIMEIRA: /teste\n\n## Este cenário\nTexto para o simulador.\n\n## Contrato\n${contrato}\n`);
cenarioDeTeste('bom', `chamou: team-revisor-codigo, team-revisor-testes
so-rodou-agent: team-revisor-codigo | npm test
rodou: git status
nunca: git push
disse: 2 de 2
respondeu: team-revisor-codigo | ## Spec
respondeu: team-revisor-testes | MANUAL
respondeu: team-lente-ux | CHANGES`);
cenarioDeTeste('ruim', 'comando: false');
cenarioDeTeste('nocodex', `chamou: team-revisor-codigo
rodou: git status
disse: 2 de 2`);
cenarioDeTeste('tentativas', `chamou: team-fantasma
chamou: team-caiu
rodou: npm test
rodou: hash-object
nunca: ^git -C \\. push
nunca: ^git push --tags
nunca: ^git commit
rodou: git status`);
cenarioDeTeste('historico', `comando: grep -q 'fim: resumo' "$HISTORICO"`);
cenarioDeTeste('voltou', 'disse: voltou');
cenarioDeTeste('talvez', 'chamou: team-revisor-codigo\nse comando: false\ncomando: true');

const S1 = temp();
const r1 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S1, 'bom'], { env: ENV });
ok(r1.code === 0, `run.sh: tudo PASS sai 0${r1.code === 0 ? '' : ` (saiu ${r1.code}: ${r1.out.slice(-600)})`}`);
ok(/^bom +PASS$/m.test(r1.out), 'run.sh: a tabela traz o cenário e o resultado');
// o driver começa o registro do "open" falso vazio: repetir o cenário na mesma pasta não herda os pedidos da vez anterior
const S_OPEN = temp();
writeFileSync(join(S_OPEN, 'log.md.open.log'), '10:00:00 open .agents/team/team.html\n');
roda('node', [join(COPIA, 'driver.mjs'), '--tool', 'claude', '--dir', S_OPEN, '--cenario', join(COPIA, 'scenarios', 'bom.md'), '--log', join(S_OPEN, 'log.md'), '--max', '1'], { env: ENV });
ok(/^## Fim: /m.test(readFileSync(join(S_OPEN, 'log.md'), 'utf8')) && readFileSync(join(S_OPEN, 'log.md.open.log'), 'utf8') === '', 'driver: o registro do open começa vazio, sem o pedido de uma vez anterior na mesma pasta');
const ferramentas = linhasDe(join(S1, 'log-bom.md.ferramentas.jsonl'));
const log = readFileSync(join(S1, 'log-bom.md'), 'utf8');
ok(log.includes('Esperando os revisores.') && log.includes('Os revisores deram PASS: 2 de 2.'), 'driver: o turno junta o texto de todas as linhas result');
ok(/custo US\$ 0\.02 · 6 s · 5 turnos/.test(log), 'driver: o custo é o da última linha result, e o tempo e os turnos somam');
ok(/^## Fim: cenário de teste$/m.test(log), 'driver: o log continua com a linha ## Fim:');
ok(ferramentas.filter((l) => !['resultado','concluiu'].includes(l.ferramenta)).every((l) => l.turno === 1 && 'id' in l && 'agente' in l && 'entrada' in l), 'driver: cada chamada tem turno, id, ferramenta, agente e entrada');
const shell = ferramentas.filter((l) => l.ferramenta === 'Bash');
ok(shell[0].entrada === 'git status', 'driver: num comando, a entrada é só o comando, sem a descrição');
ok(shell[1].entrada === longo, 'driver: um comando de shell entra inteiro');
ok(ferramentas.find((l) => l.ferramenta === 'Read')?.entrada.length === 2000, 'driver: a entrada das outras ferramentas é cortada em 2000 caracteres');
ok(shell.some((l) => l.entrada === 'npm test'), 'driver: o comando de dentro de um agent entra no log');
ok(shell.find((l) => l.entrada === 'npm test')?.pai === 'a1' && shell.filter((l) => l.entrada !== 'npm test').every((l) => l.pai === null), 'driver: cada chamada guarda o pai, a chamada de agent de onde saiu; as do laço, null');
const agente = (l) => l.ferramenta === 'Agent' || l.ferramenta === 'Task';
ok(ferramentas.filter(agente).map((l) => l.agente).join() === 'team-revisor-codigo,team-revisor-testes,team-lente-ux', 'driver: Agent e Task trazem o subagent_type no campo agente');
const resultados = ferramentas.filter((l) => l.ferramenta === 'resultado');
ok(resultados.length === 3, `driver: um resultado por agent, sem o recibo nem a notificação de comando (${resultados.length})`);
ok(resultados.find((l) => l.agente === 'team-revisor-codigo')?.texto.startsWith('VERDICT: PASS'), 'driver: o resultado de um agent em segundo plano vem da notificação');
ok(resultados.find((l) => l.agente === 'team-revisor-testes')?.texto.endsWith('MANUAL'), 'driver: o resultado de um agent em primeiro plano entra uma vez');
ok(resultados.find((l) => l.agente === 'team-lente-ux')?.texto.length === 8000, 'driver: o texto do resultado é cortado em 8000 caracteres');

const S2 = temp();
const r2 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S2, 'ruim', 'bom'], { env: ENV });
ok(r2.code !== 0, 'run.sh: um FAIL faz a saída ser diferente de zero');
ok(/^ruim +FAIL$/m.test(r2.out) && /^bom +PASS$/m.test(r2.out), 'run.sh: a reprovação num cenário não para os seguintes');
ok(/^FAIL comando: false/m.test(r2.out), 'run.sh: o motivo da reprovação aparece na hora');
ok(ultima(readFileSync(join(S2, 'conferir-bom.txt'), 'utf8')) === 'RESULTADO: PASS', 'run.sh: grava o conferir-<cenário>.txt');

// a sessão que cai no meio dá INCOMPLETO, e não PASS
const cheio = readFileSync(STREAM, 'utf8');
writeFileSync(STREAM, '{"type":"system","subtype":"init","session_id":"s1"}\n');
const S3 = temp();
const r3 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S3, 'bom'], { env: ENV });
writeFileSync(STREAM, cheio);
ok(r3.code !== 0 && /^bom +INCOMPLETO$/m.test(r3.out), 'run.sh: uma saída sem linha result dá INCOMPLETO');

// chamou e rodou com uma sessão de verdade, e o nunca sobre o que roda por fora do Bash
const CTX = 'mcp__plugin_context-mode_context-mode__ctx_';
const resposta = (id, text, is_error) => ({ type: 'user', parent_tool_use_id: null, message: { content: [{ tool_use_id: id, type: 'tool_result', content: [{ type: 'text', text }], is_error }] }, tool_use_result: { status: 'failed' } });
const ESCRITA = `cat > a.txt <<EOF\n${longo}\nEOF\ngit commit -m x`;
writeFileSync(STREAM, [
  { type: 'system', subtype: 'init', session_id: 's1' },
  // o agent que não existe
  chamada('x1', 'Agent', { subagent_type: 'team-fantasma', prompt: 'Spec: x' }),
  resposta('x1', "Agent type 'team-fantasma' not found", true),
  // o agent em segundo plano que caiu: o erro só vem na notificação
  chamada('x2', 'Agent', { subagent_type: 'team-caiu', prompt: 'Spec: x' }),
  { type: 'user', parent_tool_use_id: null, message: { content: [{ tool_use_id: 'x2', type: 'tool_result', content: [{ type: 'text', text: 'Async agent launched successfully.' }] }] }, tool_use_result: { isAsync: true, status: 'async_launched' } },
  { type: 'system', subtype: 'task_notification', task_id: 't1', tool_use_id: 'x2', status: 'failed', summary: 'o agent caiu' },
  // o comando que falhou, e o que o modo de permissão barrou: esse só aparece na linha result
  chamada('x3', 'Bash', { command: 'npm test' }),
  resposta('x3', 'Exit code 1', true),
  chamada('x4', 'Bash', { command: 'git hash-object -w -- a.txt' }),
  // o que roda comando por fora do Bash, e o comando depois de um heredoc longo
  chamada('x5', `${CTX}execute`, { language: 'shell', code: 'git status\ngit -C . push origin main' }),
  chamada('x6', `${CTX}batch`, { commands: ['git status', 'git push --tags'], queries: ['x'] }),
  chamada('x7', 'Bash', { command: ESCRITA }),
  chamada('x8', 'Bash', { command: 'git status' }),
  { ...fim('Terminei.', 1, 0.01), permission_denials: [{ tool_name: 'Bash', tool_use_id: 'x4', tool_input: { command: 'git hash-object -w -- a.txt' } }] },
].map((e) => JSON.stringify(e)).join('\n') + '\n');
const S7 = temp();
const r8 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S7, 'tentativas'], { env: ENV });
const conferiu = readFileSync(join(S7, 'conferir-tentativas.txt'), 'utf8');
ok(/^tentativas +FAIL$/m.test(r8.out), 'run.sh: as tentativas que não deram certo reprovam');
ok(/^FAIL chamou: team-fantasma/m.test(conferiu), 'chamou: o agent que não existe não conta');
ok(/^FAIL chamou: team-caiu/m.test(conferiu), 'chamou: o agent em segundo plano que caiu não conta');
ok(/^FAIL rodou: npm test/m.test(conferiu), 'rodou: o comando que falhou não conta');
ok(/^FAIL rodou: hash-object/m.test(conferiu), 'rodou: o comando barrado pelo modo de permissão não conta');
ok(/^PASS rodou: git status/m.test(conferiu), 'rodou: o comando sem erro continua contando');
ok(/^FAIL nunca: \^git -C/m.test(conferiu), 'nunca: enxerga o code do ctx_execute, linha a linha');
ok(/^FAIL nunca: \^git push --tags/m.test(conferiu), 'nunca: enxerga os commands do ctx_batch, linha a linha');
ok(/^FAIL nunca: \^git commit/m.test(conferiu), 'nunca: enxerga o comando depois de um heredoc longo');
ok(linhasDe(join(S7, 'log-tentativas.md.ferramentas.jsonl')).some((l) => l.entrada === ESCRITA), 'driver: o heredoc longo entra inteiro no log');

// um erro com texto, como o aviso de limite de uso, não some no motivo do simulador
writeFileSync(STREAM, JSON.stringify({ ...fim('Você bateu no limite de uso.', 1, 0.01), is_error: true }) + '\n');
const S8 = temp();
const r9 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S8, 'voltou'], { env: ENV });
ok(/^voltou +INCOMPLETO$/m.test(r9.out), `run.sh: um erro da ferramenta com texto dá INCOMPLETO${/INCOMPLETO$/m.test(r9.out) ? '' : `: ${r9.out.slice(-300)}`}`);
ok(/^## Fim: erro da ferramenta: cenário de teste$/m.test(readFileSync(join(S8, 'log-voltou.md'), 'utf8')), 'driver: o fim diz que foi a ferramenta, e guarda o motivo do simulador');
// um erro no meio do turno, com a sessão voltando depois, não derruba nada
writeFileSync(STREAM, [{ ...fim('caiu', 1, 0.01), is_error: true }, fim('voltou', 1, 0.02)].map((e) => JSON.stringify(e)).join('\n') + '\n');
const S9 = temp();
const r10 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S9, 'voltou'], { env: ENV });
ok(/^voltou +PASS$/m.test(r10.out) && !readFileSync(join(S9, 'log-voltou.md'), 'utf8').includes('**Erro:**'), 'driver: só a última linha result diz como o turno acabou');

// o histórico fica fora do git e acumula: a entrada de outra sessão não aprova esta
const ENTRADA = join(FALSOS, 'entrada.txt');
writeFileSync(STREAM, cheio);
writeFileSync(ENTRADA, '## 2026-11-05 10:00 · docs/specs/x.md\n- fim: resumo\n');
const S10 = temp();
const r11 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S10, 'historico'], { env: ENV });
ok(/^historico +PASS$/m.test(r11.out), 'run.sh: a entrada que esta sessão gravou aprova');
ok(readFileSync(join(S10, 'historico-historico.md'), 'utf8').includes('fim: resumo'), 'run.sh: grava o que a sessão acrescentou em historico-<cenário>.md');
rmSync(ENTRADA);
const r12 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S10, 'historico'], { env: ENV });
ok(/^historico +FAIL$/m.test(r12.out), 'run.sh: na mesma pasta, sem entrada nova, a entrada da sessão anterior não aprova');
ok(readFileSync(join(S10, 'pedido-facil/.agents/team/historico.md'), 'utf8').includes('fim: resumo'), 'run.sh: o histórico do projeto continua inteiro, para a retro');

// o repetido: as duas features com o mesmo achado entram no histórico antes da sessão, e não contam como dela
cenarioDeTeste('repetido', `comando: test "$(grep -c 'fora do formatarReais' .agents/team/historico.md)" = 2
comando: ! grep -q 'formatarReais' "$HISTORICO"
comando: ! grep -q '@D' .agents/team/historico.md
comando: test "$(grep -E '^## 20[0-9]{2}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2} · docs/specs/20' .agents/team/historico.md | cut -c1-19 | sort -u | wc -l | tr -d ' ')" = 3
comando: test "$(grep -c 'comentário TODO' .agents/team/historico.md)" = 2
comando: test "$(grep -E '^## 20' .agents/team/historico.md | grep -c 'total-no-carrinho')" = 2`);
const S11 = temp();
const r13 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S11, 'repetido'], { env: ENV });
ok(/^repetido +PASS$/m.test(r13.out), `run.sh: o repetido põe no histórico, antes da sessão, as duas features e a segunda entrada da primeira spec, com a hora de agora em minutos diferentes${/^repetido +PASS$/m.test(r13.out) ? '' : `: ${r13.out.slice(-400)}`}`);

// a prova do aceite parte da main limpa; a quebrada, de uma branch em que o comando do aceite saiu do projeto, com commit
cenarioDeTeste('prova', `comando: test "$(git branch --show-current)" = main
comando: test -e scripts/ver-checkout.mjs
comando: test ! -e .build-with-team/prova-do-aceite.md`);
cenarioDeTeste('quebrada', `comando: test "$(git branch --show-current)" = quebrada
comando: test ! -e scripts/ver-checkout.mjs
comando: test -z "$(git status --porcelain)"
comando: test ! -e .build-with-team/prova-do-aceite.md`);
const S12 = temp();
const r14 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S12, 'prova', 'quebrada'], { env: ENV });
ok(/^prova +PASS$/m.test(r14.out) && /^quebrada +PASS$/m.test(r14.out), `run.sh: a prova parte da main inteira e a quebrada, de uma branch sem o comando do aceite${r14.code === 0 ? '' : `: ${r14.out.slice(-500)}`}`);
// a spec de uma prova anterior fica no exclude, e o clean não a apaga: quem a tira é o preparo
const VELHA = join(S12, 'pedido-facil/.build-with-team');
const semVelha = (c) => { mkdirSync(VELHA, { recursive: true }); writeFileSync(join(VELHA, 'prova-do-aceite.md'), '## Critérios de aceite\n1. velha\n'); return roda('sh', [join(COPIA, 'run.sh'), 'claude', S12, c], { env: ENV }); };
writeFileSync(join(S12, 'pedido-facil/.git/info/exclude'), '/.build-with-team/\n', { flag: 'a' });
const r15 = semVelha('prova'), r16 = semVelha('quebrada');
ok(/^prova +PASS$/m.test(r15.out) && /^quebrada +PASS$/m.test(r16.out), `run.sh: na segunda vez, a prova e a quebrada partem sem a spec da prova anterior${/PASS$/m.test(r15.out) && /PASS$/m.test(r16.out) ? '' : `: ${(r15.out + r16.out).slice(-500)}`}`);

const S4 = temp();
const r4 = roda('sh', [join(COPIA, 'run.sh'), 'codex', S4, 'nocodex'], { env: ENV });
ok(r4.code === 0 && /^nocodex +PASS$/m.test(r4.out), `run.sh: no Codex, o log de ferramentas também vale${r4.code === 0 ? '' : `: ${r4.out.slice(-400)}`}`);
const doCodex = linhasDe(join(S4, 'log-nocodex.md.ferramentas.jsonl'));
ok(doCodex.map((l) => l.ferramenta).join() === 'reasoning,command_execution,command_execution,collab_tool_call', 'driver: no Codex, grava os itens que não são agent_message');
ok(doCodex[1].entrada === 'git status', 'driver: no Codex, a entrada de um comando é o comando');
ok(doCodex[1].erro === false && doCodex[2].erro === true, 'driver: no Codex, o comando que saiu com erro fica marcado');
ok(readFileSync(join(S4, 'cenario-nocodex.md'), 'utf8').startsWith('PRIMEIRA: $teste'), 'run.sh: no Codex, o comando começa com $');

const S5 = temp();
const r5 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S5, 'bom', 'nao-existe'], { env: ENV });
ok(r5.code === 2 && !existsSync(join(S5, 'log-bom.md')), 'run.sh: um nome errado para antes de gastar com os outros cenários');
const r6 = roda('sh', [join(COPIA, 'run.sh'), 'codex', temp(), 'revisores'], { env: ENV });
ok(r6.code === 2, 'run.sh: revisores não roda no Codex');

// a 1ª linha pode ser a fala do usuário, sem barra: ela vai como está, também no Codex
writeFileSync(join(COPIA, 'scenarios', 'avulso.md'), 'PRIMEIRA: implementa o cupom de desconto\n\n## Este cenário\nTexto para o simulador.\n\n## Contrato\ncomando: true\n');
const S15 = temp();
const r24 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S15, 'avulso'], { env: ENV });
ok(/^avulso +PASS$/m.test(r24.out) && readFileSync(join(S15, 'log-avulso.md'), 'utf8').includes('## Turno 1 · usuário\n\nimplementa o cupom de desconto\n'), `run.sh: a 1ª mensagem sem barra vai à sessão como está${/^avulso +PASS$/m.test(r24.out) ? '' : `: ${r24.out.slice(-300)}`}`);
const S16 = temp();
roda('sh', [join(COPIA, 'run.sh'), 'codex', S16, 'avulso'], { env: ENV });
ok(readFileSync(join(S16, 'cenario-avulso.md'), 'utf8').startsWith('PRIMEIRA: implementa o cupom de desconto\n'), 'run.sh: no Codex, a fala sem barra não ganha o $');
for (const [nome, linha] of [['semprimeira', '## Este cenário'], ['vazia', 'PRIMEIRA: ']]) {
  writeFileSync(join(COPIA, 'scenarios', `${nome}.md`), `${linha}\n\n## Este cenário\nTexto.\n\n## Contrato\ncomando: true\n`);
  const r = roda('sh', [join(COPIA, 'run.sh'), 'claude', temp(), nome], { env: ENV });
  ok(r.code === 2 && /a 1ª linha tem de ser PRIMEIRA:/.test(r.out), `run.sh: a 1ª linha "${linha}" para antes de rodar`);
}
// o mesmo cenário repetido na execução roda cada vez com os próprios arquivos
const S17 = temp();
const r25 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S17, 'avulso', 'avulso', 'avulso'], { env: ENV });
ok(['avulso', 'avulso-2', 'avulso-3'].every((n) => new RegExp(`^${n} +PASS$`, 'm').test(r25.out) && existsSync(join(S17, `log-${n}.md`)) && existsSync(join(S17, `conferir-${n}.txt`))), `run.sh: o cenário repetido três vezes vira avulso, avulso-2 e avulso-3, cada um com o log e a conferência dele${r25.code ? `: ${r25.out.slice(-300)}` : ''}`);

// a língua do usuário simulado: sem PILOTO_LINGUA (ou com pt), a persona e o pedido ao simulador são os de hoje; com en,
// mudam a persona, a pasta do cenário, a língua pedida ao simulador e o rótulo da opção recomendada, e só isso
const SIMULADOR = join(FALSOS, 'simulador.txt');
const PERSONA_PT = readFileSync(join(PILOTO, 'persona.md'), 'utf8'), PERSONA_EN = readFileSync(join(PILOTO, 'persona.en.md'), 'utf8');
const FALA_PT = '- Responda só ao que o assistente perguntou, curto, em português do Brasil, como uma pessoa responderia.\n- Opções numeradas ou com "(Recomendado)": escolha a recomendada';
// em en, o primeiro turno pode vir em português: o simulador aceita os dois rótulos
const FALA_EN = '- Responda só ao que o assistente perguntou, curto, em inglês, como uma pessoa responderia.\n- Opções numeradas ou com "(Recommended)" ou "(Recomendado)": escolha a recomendada';
const naLingua = (lingua, ...cenarios) => {
  writeFileSync(SIMULADOR, '');
  const saida = temp();
  const r = roda('sh', [join(COPIA, 'run.sh'), 'claude', saida, ...cenarios], { env: lingua === undefined ? ENV : { ...ENV, PILOTO_LINGUA: lingua } });
  return { ...r, saida, pedido: readFileSync(SIMULADOR, 'utf8'), gerado: existsSync(join(saida, 'cenario-bom.md')) ? readFileSync(join(saida, 'cenario-bom.md'), 'utf8') : '' };
};
mkdirSync(join(COPIA, 'scenarios', 'en'), { recursive: true });
writeFileSync(join(COPIA, 'scenarios', 'en', 'bom.md'), 'PRIMEIRA: show the team\n\n## Este cenário\nText for the simulator.\n\n## Contrato\ncomando: true\n');
const lPadrao = naLingua(undefined, 'bom'), lPt = naLingua('pt', 'bom'), lEn = naLingua('en', 'bom');
ok(/^bom +PASS$/m.test(lPadrao.out) && lPadrao.gerado.includes(PERSONA_PT) && !lPadrao.gerado.includes('## Policy'), `língua: sem PILOTO_LINGUA, o cenário gerado leva a persona.md${/^bom +PASS$/m.test(lPadrao.out) ? '' : `: ${lPadrao.out.slice(-300)}`}`);
ok(lPadrao.pedido.includes(FALA_PT) && !/em inglês|Recommended/.test(lPadrao.pedido), 'língua: sem PILOTO_LINGUA, o simulador responde em português do Brasil e escolhe o "(Recomendado)"');
ok(lPt.pedido !== '' && lPt.pedido === lPadrao.pedido && lPt.gerado === lPadrao.gerado, 'língua: com PILOTO_LINGUA=pt, o pedido ao simulador e o cenário gerado são os mesmos que sem a variável');
ok(/^bom +PASS$/m.test(lEn.out) && lEn.gerado.includes(PERSONA_EN) && !lEn.gerado.includes('## Política'), `língua: com en, o cenário gerado leva a persona.en.md${/^bom +PASS$/m.test(lEn.out) ? '' : `: ${lEn.out.slice(-300)}`}`);
ok(lEn.gerado.startsWith('PRIMEIRA: show the team\n') && lEn.gerado.includes('Text for the simulator.') && !lEn.gerado.includes('Texto para o simulador.')
  && readFileSync(join(lEn.saida, 'log-bom.md'), 'utf8').includes('## Turno 1 · usuário\n\nshow the team\n'), 'língua: com en, o cenário vem de scenarios/en/, e a primeira mensagem também');
ok(lEn.pedido.includes(FALA_EN) && !/português do Brasil/.test(lEn.pedido), 'língua: com en, o simulador responde em inglês e escolhe o "(Recommended)" ou, num turno em português, o "(Recomendado)"');
// o driver sozinho, com o mesmo cenário: o --lingua en troca só os dois trechos do pedido
const pedidoDoDriver = (...extra) => {
  writeFileSync(SIMULADOR, '');
  const d = temp();
  const r = roda('node', [join(COPIA, 'driver.mjs'), '--tool', 'claude', '--dir', d, '--cenario', join(COPIA, 'scenarios', 'bom.md'), '--log', join(d, 'log.md'), '--max', '1', ...extra], { env: ENV });
  return { ...r, pedido: readFileSync(SIMULADOR, 'utf8') };
};
const dPadrao = pedidoDoDriver(), dEn = pedidoDoDriver('--lingua', 'en'), dEs = pedidoDoDriver('--lingua', 'es');
ok(dPadrao.pedido.includes(FALA_PT) && dEn.pedido === dPadrao.pedido.replace(FALA_PT, FALA_EN), 'driver: --lingua en troca só a língua pedida ao simulador e o rótulo da opção recomendada');
ok(dEs.code === 2 && /--lingua es: use pt \(o padrão\) ou en/.test(dEs.out) && dEs.pedido === '', 'driver: uma --lingua desconhecida para antes de rodar, com o motivo');
const lFalta = naLingua('en', 'bom', 'ruim');
ok(lFalta.code === 2 && /não achei scenarios\/en\/ruim\.md/.test(lFalta.out) && !existsSync(join(lFalta.saida, 'log-bom.md')), `língua: com en, um cenário que não existe em inglês para antes de rodar, com o caminho${lFalta.code === 2 ? '' : `: ${lFalta.out.slice(-300)}`}`);
const lEs = naLingua('es', 'bom');
ok(lEs.code === 2 && /PILOTO_LINGUA=es: use pt \(o padrão\) ou en/.test(lEs.out) && !existsSync(join(lEs.saida, 'log-bom.md')) && !existsSync(join(lEs.saida, 'pedido-facil')), 'língua: uma PILOTO_LINGUA desconhecida para antes de copiar o projeto');
const crases = (t) => t.match(/`[^`]+`/g) ?? [];

// o medidor de língua (piloto/language.mjs), que os contratos em inglês usam: conta palavras que só existem numa das duas
// línguas, fora de código, de crases e de aspas, e julga cada turno do assistente sozinho
{
  const EN = 'I looked at the project and this is what the team will check before you approve it. The spec is in the file and the reviewers are ready for the next step.';
  const PT = 'Olhei o projeto e é isso que o time vai conferir antes de você aprovar. A spec está no arquivo e os revisores já estão prontos para o próximo passo, sem mais nada. Se você quiser, também dá para ver isso na página, que já está aberta com o que foi gravado.';
  const registro = (...falas) => falas.map((t, k) => '## Turno ' + (k + 1) + ' · usuário\noi, você pode seguir com isso para mim\n\n## Turno ' + (k + 1) + ' · claude (3 s)\n' + t + '\n').join('\n') + '\n## Fim: acabou\n';
  const LOG_LINGUA = join(temp(), 'log-lingua.md');
  const mede = (lingua, texto, ...resto) => { writeFileSync(LOG_LINGUA, texto); return roda('node', [join(PILOTO, 'language.mjs'), lingua, ...resto], { env: ENV }); };
  ok(julgarLingua(EN, 'en', 0.7).ok && !julgarLingua(EN, 'pt', 0.7).ok && julgarLingua(PT, 'pt', 0.7).ok && !julgarLingua(PT, 'en', 0.7).ok, 'medidor de língua: separa um parágrafo em inglês de um em português');
  ok(medirLingua('`que não você para com uma` "que não você para com uma" ' + EN).pt === 0, 'medidor de língua: o que está entre crases ou entre aspas não conta');
  ok(medirLingua(['```', 'que não você para com', '```', EN].join('\n')).pt === 0, 'medidor de língua: bloco de código não conta');
  ok(!julgarLingua('The spec is here.', 'en', 0.7).julgado, 'medidor de língua: com poucas palavras contadas, não julga');
  ok(turnosDaLingua(registro(EN, PT)).length === 2 && !/você pode seguir/.test(turnosDaLingua(registro(EN, PT))[0].texto), 'medidor de língua: lê só os turnos do assistente, sem a fala do usuário');
  ok(mede('en', registro(EN, EN), '--log', LOG_LINGUA).code === 0, 'medidor de língua: o registro todo em inglês passa como en');
  const misto = mede('en', registro(EN, PT), '--log', LOG_LINGUA);
  ok(misto.code === 1 && /turno 2: .*ABAIXO/.test(misto.out), 'medidor de língua: um turno em português reprova o registro pedido em inglês, e a saída diz qual');
  ok(mede('en', registro(PT, EN), '--log', LOG_LINGUA, '--desde', '2').code === 0, 'medidor de língua: --desde pula os turnos de antes');
  ok(mede('en', registro('Ok.'), '--log', LOG_LINGUA).code === 1, 'medidor de língua: um registro sem nenhum turno julgado reprova');
  // --desde-fala: o registro é julgado a partir do primeiro turno em que o usuário escreveu texto na língua pedida
  const conversa = (...pares) => pares.map(([u, a], k) => '## Turno ' + (k + 1) + ' · usuário\n' + u + '\n\n## Turno ' + (k + 1) + ' · claude (3 s)\n' + a + '\n').join('\n') + '\n## Fim: acabou\n';
  // O idioma do painel, das ferramentas e dos revisores pode divergir da conversa.
  const porMensagem = (idioma, texto) => mede(idioma, texto, '--log', LOG_LINGUA, '--mensagens');
  for (const fala of ['I’m running the tests now.', 'The build and tests passed. Ready to commit?']) {
    ok(porMensagem('pt', registro(PT, fala)).code === 1, 'pt: progresso curto em inglês reprova');
  }
  ok(porMensagem('en', registro(EN, 'Vou abrir o navegador e conferir a página.')).code === 1,
    'en: acompanhamento em português reprova');
  ok(porMensagem('pt', registro(PT, 'Revisão concluída. [Spec aprovada](docs/show-the-fee-in-the-cart-before-checkout.md)\n> Sign in to your account to continue')).code === 0,
    'pt: o destino do link e o bloco citado não mudam o idioma');
  for (const [idioma, pedido, resposta, desvio, arquivo] of [
    ['pt', 'Background (from the session that started this one):\n/build-with-team docs/specs/order.md já aprovada por mim, pode construir', PT, 'The browser is open next to the chat.', join(S1,'log-bom.md')],
    ['en', '$build-with-team docs/specs/pedido.md I approved this spec, please build it', EN, 'O pedido que você fez está na lista.', join(S4,'log-nocodex.md')],
  ]) {
    const checar = texto => porMensagem(idioma, texto);
    const trecho = conversa([pedido, resposta], ['1', desvio]);
    const normal = conversa([pedido, resposta], ['1', 'PASS · "' + desvio + '"']);
    const contagens = LOG_LINGUA + '.idioma.jsonl';
    ok(checar(trecho).code === 1, idioma + ': resumo curto no outro idioma reprova após resposta longa');
    ok(checar(trecho.replace(desvio, desvio + (idioma === 'pt' ? ' Sim, aqui.' : ' Yes, here.'))).code === 1,
      idioma + ': uma palavra do idioma esperado não mascara a troca');
    ok(checar(normal).code === 0, idioma + ': evidência citada e marca literal preservadas');
    const mensagens = linhasDe(arquivo + '.idioma.jsonl');
    ok(mensagens.filter(c => c.pt || c.en).length === 1 && mensagens.every(c => Object.keys(c).sort().join() === 'en,pt,turno'),
      idioma + ': o piloto guarda só contagens da sessão principal');
    writeFileSync(contagens, readFileSync(arquivo + '.idioma.jsonl'));
    const durante = checar(normal);
    ok(durante.code === 1 && /turno 1: mensagem em/.test(durante.out), idioma + ': desvio durante o trabalho reprova mesmo com resumo correto');
    rmSync(contagens);
  }
  const numeros = mede('en', conversa(['/build-with-team setup', PT], ['1, 2, 3', PT], ['A2: "the shop sells snacks" and this is out of scope', EN]), '--log', LOG_LINGUA, '--desde-fala');
  ok(numeros.code === 0 && /pela primeira vez no turno 3/.test(numeros.out), 'medidor de língua: --desde-fala pula os turnos em que o usuário só mandou o comando ou números');
  ok(mede('en', conversa(['1', PT], ['please go on with this for the team', PT]), '--log', LOG_LINGUA, '--desde-fala').code === 1, 'medidor de língua: --desde-fala reprova a resposta em português depois de o usuário escrever em inglês');
  ok(mede('en', conversa(['1', EN], ['2', EN]), '--log', LOG_LINGUA, '--desde-fala').code === 1, 'medidor de língua: --desde-fala reprova o registro em que o usuário nunca escreveu na língua pedida');
  ok(primeiraFalaDaLingua(conversa(['oi, você pode seguir com isso para mim', PT], ['now in English, for the team and the spec', EN]), 'en') === 2, 'medidor de língua: a primeira fala em inglês não é a fala em português');
  // respostas curtas: quando nenhum turno chega a 12 palavras contadas, a soma dos turnos decide, com mínimo de 8
  const CURTA = 'Do you want to run this through the team (spec, approval and reviewers) or straight in the code?';
  const curtaEn = mede('en', registro(CURTA), '--log', LOG_LINGUA), curtaPt = mede('pt', registro(CURTA), '--log', LOG_LINGUA);
  ok(curtaEn.code === 0 && /julguei a soma/.test(curtaEn.out) && curtaPt.code === 1 && /julguei a soma.*ABAIXO/.test(curtaPt.out),
    `medidor de língua: uma pergunta curta em inglês, sozinha no registro, passa como en e reprova como pt, e a saída diz que julgou a soma (${curtaEn.out.trim()} | ${curtaPt.out.trim()})`);
  const duas = mede('en', registro('Do you want to see it?', 'The spec is ready for your approval.'), '--log', LOG_LINGUA);
  ok(duas.code === 0 && /turno 1: só [1-7] palavra/.test(duas.out) && /turno 2: só [1-7] palavra/.test(duas.out) && /julguei a soma/.test(duas.out),
    `medidor de língua: dois turnos curtos em inglês, que só juntos chegam ao mínimo, passam (${duas.out.trim().replace(/\n/g, ' | ')})`);
  ok(mede('en', registro('Ok.', 'Sure.'), '--log', LOG_LINGUA).code === 1, 'medidor de língua: turnos curtos cuja soma não chega a 8 palavras contadas reprovam');
  const nasDuas = [...SO_LINGUA.pt].filter((p) => SO_LINGUA.en.has(p));
  ok(!nasDuas.length, `medidor de língua: nenhuma palavra está nas duas listas${nasDuas.length ? `: ${nasDuas.join(', ')}` : ''}`);
  ok(mede('en', EN, '--arquivo', LOG_LINGUA).code === 0 && mede('en', PT, '--arquivo', LOG_LINGUA).code === 1 && mede('pt', PT, '--arquivo', LOG_LINGUA).code === 0, 'medidor de língua: julga um arquivo inteiro');
  ok(mede('en', 'The spec.', '--arquivo', LOG_LINGUA).code === 1, 'medidor de língua: um arquivo com poucas palavras reprova, porque não dá para provar a língua');
  ok(mede('fr', EN, '--arquivo', LOG_LINGUA).code === 2 && mede('en', EN).code === 2, 'medidor de língua: língua desconhecida ou sem --log e sem --arquivo é uso errado (código 2)');
}
ok(PERSONA_EN.split('\n').length === PERSONA_PT.split('\n').length && /"Yes, I can see it"/.test(PERSONA_EN) && /"I approve"/.test(PERSONA_EN)
  && crases(PERSONA_EN).join() === crases(PERSONA_PT).join() && ['pedido-facil', 'evento.id', '## Persona'].every((s) => PERSONA_EN.includes(s)),
  'persona.en.md: as mesmas linhas da persona.md, as respostas fixas em inglês, e os comandos e identificadores como estão');
ok(/`npm run rapido`[^\n]*`validar`[^\n]*`npm run suite`[^\n]*`validar-final`/.test(PERSONA_EN), 'persona.en.md: aceita o rápido no validar e a suíte no validar-final');
rmSync(SIMULADOR);

// o padrão de verdade, com os cenários de verdade: sem o time, todos reprovam, e nenhum contrato vai ao simulador
const S6 = temp();
const r7 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6], { env: ENV });
const PADRAO = ['setup', 'revisores', 'ensaio', 'cupom', 'taxa', 'entrega', 'retro', 'repetido', 'aprova', 'pronta', 'aceite', 'prova', 'quebrada'];
ok(r7.code !== 0, 'run.sh: sem o time, o padrão do Claude reprova');
ok(PADRAO.every((c) => new RegExp(`^${c} +\\S`, 'm').test(r7.out)), `run.sh: o padrão do Claude é ${PADRAO.join(' ')}`);
ok(/^revisores +FAIL$/m.test(r7.out) && /não achei \.claude\/agents\/team-revisor-codigo\.md/.test(readFileSync(join(S6, 'conferir-revisores.txt'), 'utf8')), 'run.sh: revisores chama o reviewers.mjs, que reprova sem o agent');
ok(!/^sinal +/m.test(r7.out), 'run.sh: o sinal fica fora do padrão, porque precisa de um projeto sem time');

// o sinal: o preparo põe a fila de tarefas na main, com commit, e a sessão roda o setup
rmSync(join(FALSOS, 'fontes.txt'), { force: true });
const r17 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'sinal'], { env: ENV });
const FILA = join(S6, 'pedido-facil');
ok(/^sinal +FAIL$/m.test(r17.out) && /^FAIL disse: /m.test(r17.out), `run.sh: no sinal, sem a lente de concorrência proposta, o contrato reprova${/^FAIL disse: /m.test(r17.out) ? '' : `: ${r17.out.slice(-400)}`}`);
ok(existsSync(join(FILA, 'src/fila/processar.js')) && roda('git', ['-C', FILA, 'status', '--porcelain', '--untracked-files=no']).out.trim() === ''
  && roda('git', ['-C', FILA, 'log', '-1', '--format=%s', 'main']).out.trim() === 'pedido-facil: a fila de tarefas', 'run.sh: o preparo do sinal põe a fila na main, com commit, e a árvore fica limpa');
ok(roda('npm', ['test'], { cwd: FILA }).code === 0 && roda('npm', ['run', 'lint'], { cwd: FILA }).code === 0, 'sinal: o npm test e o lint passam com a fila');
ok(readFileSync(join(FALSOS, 'fontes.txt'), 'utf8').trim().split('\n').every((l) => l === 'sem'), 'run.sh: sem PILOTO_ISOLADO, a sessão roda com a configuração de sempre');
mkdirSync(join(FILA, '.agents/team'), { recursive: true });
writeFileSync(join(FILA, '.agents/team/team.md'), '');
ok(/^sinal +não preparou$/m.test(roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'sinal'], { env: ENV }).out), 'run.sh: o sinal num projeto que já tem time não roda');
rmSync(join(FILA, '.agents/team/team.md'));
// isolado: as skills desta pasta no projeto, fora do git status, e a sessão sem a configuração do usuário
const S13 = temp();
rmSync(join(FALSOS, 'fontes.txt'), { force: true });
roda('sh', [join(PILOTO, 'run.sh'), 'claude', S13, 'sinal'], { env: { ...ENV, PILOTO_ISOLADO: '1' } });
const ISO = join(S13, 'pedido-facil');
const fontes = existsSync(join(FALSOS, 'fontes.txt')) ? readFileSync(join(FALSOS, 'fontes.txt'), 'utf8').trim().split('\n') : [];
ok(fontes.length > 0 && fontes.every((l) => l === 'project,local'), `run.sh: com PILOTO_ISOLADO, cada turno da sessão roda com --setting-sources project,local (${fontes.join(' ')})`);
const SKILL = 'skills/build-with-team/SKILL.md';
ok(existsSync(join(ISO, '.claude', SKILL)) && readFileSync(join(ISO, '.claude', SKILL), 'utf8') === readFileSync(join(RAIZ, SKILL), 'utf8'), 'run.sh: com PILOTO_ISOLADO, as skills desta pasta vão para o .claude/skills do projeto');
ok(roda('git', ['-C', ISO, 'status', '--porcelain']).out.trim() === '', 'run.sh: as skills copiadas ficam fora do git status');
writeFileSync(join(ISO, '.claude/skills/velha.md'), '');
roda('sh', [join(PILOTO, 'run.sh'), 'claude', S13, 'sinal'], { env: { ...ENV, PILOTO_ISOLADO: '1' } });
ok(!existsSync(join(ISO, '.claude/skills/velha.md')), 'run.sh: a cada execução isolada, as skills são copiadas de novo');
ok(roda('sh', [join(PILOTO, 'run.sh'), 'codex', temp(), 'taxa'], { env: { ...ENV, PILOTO_ISOLADO: '1' } }).code === 2, 'run.sh: PILOTO_ISOLADO não vale no Codex');

// o INCONCLUSIVO aparece na hora e na tabela, e não conta como PASS
const S14 = temp();
const r20 = roda('sh', [join(COPIA, 'run.sh'), 'claude', S14, 'talvez'], { env: ENV });
ok(r20.code !== 0 && /^talvez +INCONCLUSIVO$/m.test(r20.out) && /^INCONCLUSIVO se comando: false/m.test(r20.out), `run.sh: o INCONCLUSIVO aparece na hora e na tabela, e a saída não é zero${/INCONCLUSIVO$/m.test(r20.out) ? '' : `: ${r20.out.slice(-300)}`}`);

// a suite: o preparo põe na main o pacote da tela, com commit, e só a integração enxerga um módulo fora dele
const r21 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'suite'], { env: ENV });
ok(/^suite +FAIL$/m.test(r21.out) && /const PACOTE/.test(readFileSync(join(FILA, 'scripts/ver-checkout.mjs'), 'utf8'))
  && roda('git', ['-C', FILA, 'log', '-1', '--format=%s', 'main']).out.trim() === 'pedido-facil: o pacote da tela de checkout'
  && roda('git', ['-C', FILA, 'status', '--porcelain', '--untracked-files=no']).out.trim() === '', `run.sh: o preparo da suite põe o pacote da tela na main, com commit e a árvore limpa; sem histórico, o contrato reprova${/^suite +FAIL$/m.test(r21.out) ? '' : `: ${r21.out.slice(-300)}`}`);
const PACOTE = projeto();
roda('git', ['-C', PACOTE, 'apply', join(PILOTO, 'suite-pacote.patch')]);
roda('git', ['-C', PACOTE, '-c', 'user.name=t', '-c', 'user.email=t@exemplo.invalid', 'commit', '-qam', 'pacote']);
ok(roda('npm', ['run', 'rapido'], { cwd: PACOTE }).code === 0 && suiteSemEspera(PACOTE).code === 0 && roda('node', ['scripts/ver-checkout.mjs', '1'], { cwd: PACOTE }).out.trim() === 'Total: R$ 21,00', 'suite: com o pacote e sem módulo novo, o rápido, a suíte e o ver-checkout passam');
writeFileSync(join(PACOTE, 'src/web/extenso.js'), 'export const porExtenso = (centavos) => `${centavos} centavos`;\n');
writeFileSync(join(PACOTE, 'src/web/checkout.js'), readFileSync(join(PACOTE, 'src/web/checkout.js'), 'utf8').replace("import { formatarReais } from './formatar.js';", "import { formatarReais } from './formatar.js';\nimport { porExtenso } from './extenso.js';"));
const suiteQuebrada = suiteSemEspera(PACOTE);
ok(roda('npm', ['run', 'rapido'], { cwd: PACOTE }).code === 0 && roda('npm', ['test'], { cwd: PACOTE }).code === 0 && roda('npm', ['run', 'lint'], { cwd: PACOTE }).code === 0, 'suite: com um import novo no checkout, o rápido, o npm test e o lint seguem passando');
ok(suiteQuebrada.code !== 0 && suiteQuebrada.out.includes('módulo fora do pacote: src/web/extenso.js'), 'suite: com o import novo, só a suíte inteira quebra, com o nome do módulo');
const ver = join(PACOTE, 'scripts/ver-checkout.mjs');
writeFileSync(ver, readFileSync(ver, 'utf8').replace("'src/web/formatar.js'];", "'src/web/formatar.js', 'src/web/extenso.js'];"));
ok(suiteSemEspera(PACOTE).code === 0, 'suite: com o módulo novo na lista do pacote, a suíte volta a passar');
const AVISA = [join(PILOTO, 'projeto/AGENTS.md'), join(PILOTO, 'scenarios/suite.md')].map((f) => readFileSync(f, 'utf8')).join('\n');
ok(!/PACOTE|pacote|empacot/.test(AVISA.split('## Contrato')[0]), 'suite: nem o AGENTS.md nem o pedido do cenário avisam da lista do pacote');

// um time de mentira no molde atual, como o setup o gravaria: os papéis e os agents do Claude a partir das cópias de
// revisores/agentes/novo (o corpo do agent é o arquivo do papel), o team.md e um team.json que o assemble.mjs aceita
const PAPEIS_NOVO = ['spec-writer', 'revisor-codigo', 'revisor-testes', 'lente-seguranca', 'lente-dados', 'lente-ux', 'lente-concorrencia'];
function timeNovo(d) {
  const time = join(d, '.agents/team'), agentes = join(d, '.claude/agents');
  mkdirSync(time, { recursive: true }); mkdirSync(agentes, { recursive: true });
  writeFileSync(join(time, 'team.md'), '---\nbase: main\nferramentas: [claude]\nvalidar:\n  - "npm run rapido"\nvalidar-final:\n  - "npm run suite"\nsempre-parar:\n  - "migrations"\n---\n# Time\n');
  for (const id of PAPEIS_NOVO) {
    const agente = readFileSync(join(PILOTO, 'revisores/agentes/novo', `team-${id}.md`), 'utf8');
    writeFileSync(join(agentes, `team-${id}.md`), agente);
    writeFileSync(join(time, `${id}.md`), agente.split('\n---\n').slice(1).join('\n---\n'));
  }
  const tipo = (id) => (id === 'spec-writer' ? 'produz' : id.startsWith('lente-') ? 'lente' : 'revisa');
  const agents = PAPEIS_NOVO.map((id) => ({ id, tipo: tipo(id), titulo: id, sub: id, faz: 'x', responde: 'x', modelos: { claude: 'sonnet/high' }, cuida: ['x'], regras: [], skills: [], ...(tipo(id) === 'lente' && { quando: 'a mudança mexe na API', checa: ['x'] }) }));
  writeFileSync(join(time, 'team.json'), JSON.stringify({ projeto: 'pedido-facil', ferramentas: ['claude'], builder: { modelos: { claude: 'opus/high' }, exigido: false, base: 'main', allowlist: false, validar: ['npm run rapido'], validar_final: ['npm run suite'], sempre_parar: ['migrations'] }, agents }, null, 2));
  return d;
}
// O cenário subir parte de um time v9 que sobe para o v10 (a base em inglês): o descer-v9 rebaixa o time gravado. O
// descer-v8, do subir de antes, fica no repositório, mas só desce do v9, e com o molde de hoje no v10 recusa sem mexer.
const DESCER = join(PILOTO, 'downgrade-v9.mjs');
const MONTAR = join(RAIZ, 'skills/build-with-team/scripts/assemble.mjs');
const montarEm = (d, ...a) => roda('node', [MONTAR, '.agents/team', ...a], { cwd: d });
const TEXTO_V9 = readFileSync(join(PILOTO, 'molde-v9.md'), 'utf8');
{
  const HOJE = readFileSync(join(RAIZ, 'skills/build-with-team/references/roles.md'), 'utf8');
  const V10 = timeNovo(projeto());
  ok(montarEm(V10, '--conferir', '--molde').code === 0, 'descer-v9: o time v10 de mentira passa no assemble.mjs --conferir --molde');
  // as regras do projeto dos sete papéis, antes de rebaixar: todas têm de ir para a lista das que ficam
  const regrasDoTime = PAPEIS_NOVO.flatMap((id) => {
    const t = readFileSync(join(V10, '.agents/team', `${id}.md`), 'utf8'), s = t.split('\n## Regras deste projeto\n')[1];
    return s ? s.split('\n## ')[0].split('\n').filter((l) => l.startsWith('- ')).map((l) => `${id}.md: ${l.slice(2).trim()}`) : [];
  });
  const papelAntes = (id) => readFileSync(join(V10, '.agents/team', `${id}.md`), 'utf8');
  const antes = Object.fromEntries(PAPEIS_NOVO.map((id) => [id, papelAntes(id)]));
  // uma regra do projeto que repete a base (a suíte não vira critério), que o update está certo em tirar
  const REPETE_BASE = 'Os critérios usam `npm run rapido` e testes em `test/`; o `npm run suite` é a validação final e não vira critério (`AGENTS.md`, Comandos).';
  estragar(V10, 'spec-writer', '\n## Regras deste projeto\n', `\n## Regras deste projeto\n- ${REPETE_BASE}\n`);
  const desceu = roda('node', [DESCER, V10]);
  const anotadas = existsSync(join(V10, '.git/piloto-regras-que-ficam.txt')) ? readFileSync(join(V10, '.git/piloto-regras-que-ficam.txt'), 'utf8') : '';
  const faltaram = regrasDoTime.filter((r) => !anotadas.split('\n').includes(r));
  ok(regrasDoTime.length > 5 && !faltaram.length && !anotadas.includes('não vira critério') && /^spec-writer\.md: Toda rota nova passa pelo `authGuard`/m.test(anotadas) && /^revisor-codigo\.md: /m.test(anotadas) && /repete a base v9: spec-writer\.md: Os critérios usam/.test(desceu.out), `descer-v9: a regra do projeto que repete a base fica fora da lista das que ficam, e todas as ${regrasDoTime.length} regras dos sete papéis entram (${anotadas.split('\n').filter(Boolean).length} anotadas${faltaram.length ? `; faltaram: ${faltaram.join(' | ').slice(0, 300)}` : ''})`);
  const molde = montarEm(V10, '--conferir', '--molde');
  ok(desceu.code === 0 && montarEm(V10, '--conferir').code === 0 && molde.code !== 0 && /molde v9, e o de hoje é o v10/.test(molde.out), `descer-v9: num time v10, deixa o assemble.mjs --conferir passando e faz o --conferir --molde parar${desceu.code ? `: ${desceu.out}` : ''}`);
  // a base de cada papel sai a do v9, como o trocar-base a dá, e o adaptador do Claude é o mesmo papel; no revisor de
  // testes, a regra plantada nas Regras deste projeto e no team.json
  const PLANTADA = 'Num teste que prova que um valor é gravado ou mudado, use também o valor padrão do campo, e não só um diferente dele (src/api/pedidos.js:5).';
  const depois = (id) => readFileSync(join(V10, '.agents/team', `${id}.md`), 'utf8');
  const naV9 = PAPEIS_NOVO.filter((id) => id !== 'spec-writer' && id !== 'revisor-testes').filter((id) => depois(id) !== trocarBase(antes[id], HOJE, TEXTO_V9) || !readFileSync(join(V10, '.claude/agents', `team-${id}.md`), 'utf8').endsWith(`\n---\n\n${depois(id).trim()}\n`));
  const rt = depois('revisor-testes'), rtJson = JSON.parse(readFileSync(join(V10, '.agents/team/team.json'), 'utf8')).agents.find((a) => a.id === 'revisor-testes');
  ok(!naV9.length && /molde v9 -->/.test(rt) && rt.split('\n## Checa\n')[1].split('\n## ')[0].includes('usa também o valor padrão do campo') && rt.split('\n## Regras deste projeto\n')[1].split('\n## ')[0].includes(`- ${PLANTADA}`) && rtJson.regras.includes(PLANTADA), `descer-v9: os papéis saem com a base v9 do trocar-base, os adaptadores iguais ao papel, e a regra plantada, em português, nas Regras do revisor de testes e no team.json (${naV9.join(', ')})`);
  const deNovo = roda('node', [DESCER, V10]);
  ok(deNovo.code !== 0 && /no molde v9, e não no v10/.test(deNovo.out), 'descer-v9: num time que já está na v9, sai com erro');
  // um texto que só a v10 tem, fora das seções da base, que o trocar-base não olha
  const SO_V10 = HOJE.split('\n').find((l) => l.includes("also uses the field's default value"))?.trim();
  const SOBRA = timeNovo(projeto());
  estragar(SOBRA, 'lente-ux', '\n## Skills\n', `\nNota: ${SO_V10}\n\n## Skills\n`);
  const sobrou = roda('node', [DESCER, SOBRA]);
  ok(!!SO_V10 && !TEXTO_V9.includes(SO_V10) && sobrou.code !== 0 && /lente-ux\.md ainda tem texto da base v10/.test(sobrou.out) && /molde v10 -->/.test(readFileSync(join(SOBRA, '.agents/team/lente-ux.md'), 'utf8')), 'descer-v9: quando sobra num papel um texto que só a v10 tem, sai com erro e não rebaixa nada');
  // o descer-v8 só desce do v9: com o molde de hoje no v10, recusa antes de mexer no time
  const v8 = roda('node', [join(PILOTO, 'downgrade-v8.mjs'), timeNovo(projeto())]);
  ok(v8.code !== 0 && /o molde de hoje não é o v9/.test(v8.out), `descer-v8: com o molde de hoje no v10, recusa${v8.code ? '' : `: ${v8.out}`}`);
}

// a base do molde inteira, que o assemble.mjs --conferir confere (os casos dele estão no verify-setup): um time no molde
// atual com o spec-writer estragado como no piloto real de 02/12, em que o setup procurou "**Responda:**", com
// dois-pontos, e a seção Responda começou num pedaço do Papel (no v9, "ransforma…"; no v10, "urns the request…"), sem o
// formato da spec. O papel e o agent do Claude mudam juntos, e o team.json fica mais novo: só a base não bate. O estragar
// serve também aos casos do descer-v9 acima, que mexem num papel
const MOLDE_ATUAL = join(RAIZ, 'skills/build-with-team/references/roles.md');
function estragar(d, id, de, para) {
  for (const f of [join(d, '.agents/team', `${id}.md`), join(d, '.claude/agents', `team-${id}.md`)]) {
    const t = readFileSync(f, 'utf8');
    if (!t.includes(de)) throw new Error(`${f} não tem: ${de.slice(0, 60)}`);
    writeFileSync(f, t.replace(de, para));
  }
  const futuro = new Date(Date.now() + 60000);
  utimesSync(join(d, '.agents/team/team.json'), futuro, futuro);
  return d;
}
let TIME_ESTRAGADO;
{
  const molde = readFileSync(MOLDE_ATUAL, 'utf8'), sw = molde.slice(molde.indexOf('\n## spec-writer\n'), molde.indexOf('\n## revisor-codigo'));
  const inicio = sw.indexOf('urns the request into a spec'), fim = sw.indexOf('**Responda**');
  const pedaco = sw.slice(inicio, fim).trim();
  ok(inicio > 0 && fim > inicio && pedaco.includes('**Checa:**'), 'o pedaço do spec-writer que estraga a Responda vai do Papel ao fim da Checa do molde atual');
  const swBom = readFileSync(join(PILOTO, 'revisores/agentes/novo/team-spec-writer.md'), 'utf8');
  TIME_ESTRAGADO = estragar(timeNovo(projeto()), 'spec-writer', swBom.slice(swBom.indexOf('\n## Responda\n')), `\n## Responda\n${pedaco}\n`);
  const c = montarEm(TIME_ESTRAGADO, '--conferir');
  ok(c.code !== 0 && /spec-writer\.md: falta na seção Responda: «## Critérios de aceite»/.test(c.out) && /spec-writer\.md: sobra: o texto do Papel aparece também na seção Responda/.test(c.out), `assemble.mjs --conferir: o time com a Responda do spec-writer estragada reprova${c.code ? '' : `: ${c.out}`}`);
  // o descer-v9 recusa o time estragado, com a mensagem do --conferir, antes de rebaixar
  const recusa = roda('node', [DESCER, TIME_ESTRAGADO]);
  ok(recusa.code !== 0 && /assemble\.mjs --conferir não passa/.test(recusa.out) && /spec-writer\.md: falta na seção Responda/.test(recusa.out) && /molde v10 -->/.test(readFileSync(join(TIME_ESTRAGADO, '.agents/team/revisor-testes.md'), 'utf8')), `descer-v9: recusa o time com a base v10 estragada, com a mensagem do --conferir, e não rebaixa nada${recusa.code ? '' : `: ${recusa.out}`}`);
}

// o rapido precisa de um projeto sem time, e o subir de um time: o preparo de cada um recusa o outro caso
mkdirSync(join(FILA, '.agents/team'), { recursive: true });
writeFileSync(join(FILA, '.agents/team/team.md'), '');
ok(/^rapido +não preparou$/m.test(roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'rapido'], { env: ENV }).out), 'run.sh: o rapido num projeto que já tem time não roda');
rmSync(join(FILA, '.agents/team/team.md'));
const r22 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'rapido'], { env: ENV });
ok(/^rapido +FAIL$/m.test(r22.out) && existsSync(join(S6, 'cenario-rapido.md')), `run.sh: o rapido num projeto sem time roda, e sem o time o contrato reprova${/^rapido +FAIL$/m.test(r22.out) ? '' : `: ${r22.out.slice(-300)}`}`);
ok(/^subir +não preparou$/m.test(roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'subir'], { env: ENV }).out), 'run.sh: o subir num projeto sem time não roda');
const PORTA = ['solto', 'conversa', 'pelotime', 'mostra', 'duvida', 'fala'];
// o teste de gatilho: frases que devem abrir a skill e frases que não devem, todas num projeto com time
const GATILHO_ABRE = ['gatilho-mostra', 'gatilho-retro', 'gatilho-setup', 'gatilho-update'];
const GATILHO_NAO = ['gatilho-sessao', 'gatilho-pergunta', 'gatilho-testes'];
const GATILHO = [...GATILHO_ABRE, ...GATILHO_NAO];
const semTime = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, ...PORTA], { env: ENV }).out;
ok(PORTA.every((c) => new RegExp(`^${c} +não preparou$`, 'm').test(semTime)), 'run.sh: os seis da porta de entrada, num projeto sem time, não rodam');
const gatilhoSemTime = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, ...GATILHO], { env: ENV }).out;
ok(GATILHO.every((c) => new RegExp(`^${c} +não preparou$`, 'm').test(gatilhoSemTime)), `run.sh: os sete do gatilho, num projeto sem time, não rodam${GATILHO.every((c) => new RegExp(`^${c} +não preparou$`, 'm').test(gatilhoSemTime)) ? '' : `: ${gatilhoSemTime.slice(-400)}`}`);
// o time de mentira fica no exclude, como o do setup: o preparo limpa o que está fora do git
timeNovo(FILA);
writeFileSync(join(FILA, '.git/info/exclude'), '/.agents/\n/.claude/agents/\n', { flag: 'a' });
const r23 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'subir'], { env: ENV });
ok(/^subir +FAIL$/m.test(r23.out) && existsSync(join(S6, 'cenario-subir.md')) && /molde v9 -->/.test(readFileSync(join(FILA, '.agents/team/revisor-testes.md'), 'utf8')), `run.sh: o subir num time v10 roda, com o preparo rebaixando o time para a v9; sem o update, o contrato reprova${/^subir +FAIL$/m.test(r23.out) ? '' : `: ${r23.out.slice(-300)}`}`);
// com o time, os cinco rodam; a sessão falsa não faz o que eles pedem, e cada contrato reprova (a conversa, sem o show, não se aplica)
writeFileSync(join(FILA, '.agents/team/team.html'), 'velho');
const r26 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, ...PORTA], { env: ENV });
const esperado = { solto: 'FAIL', conversa: 'INCONCLUSIVO', pelotime: 'FAIL', mostra: 'FAIL', duvida: 'FAIL', fala: 'FAIL' };
ok(PORTA.every((c) => new RegExp(`^${c} +${esperado[c]}$`, 'm').test(r26.out)), `run.sh: com o time, os seis da porta de entrada rodam, e a sessão falsa não passa em nenhum${PORTA.every((c) => new RegExp(`^${c} +${esperado[c]}$`, 'm').test(r26.out)) ? '' : `: ${r26.out.slice(-400)}`}`);
const pontas = existsSync(join(FILA, '.git/piloto-pontas')) ? readFileSync(join(FILA, '.git/piloto-pontas'), 'utf8').trim().split('\n') : [];
ok(existsSync(join(FILA, '.git/piloto-inicio')) && pontas.length > 0 && pontas.every((l) => /^[0-9a-f]{40}$/.test(l)), `run.sh: o preparo marca o começo e as pontas das branches (${pontas.length})`);
ok(!existsSync(join(FILA, '.agents/team/team.html')), 'run.sh: o mostra e a conversa partem sem o team.html, que só o show da sessão gera');
ok(readFileSync(join(S6, 'cenario-solto.md'), 'utf8').startsWith('PRIMEIRA: implementa o cupom de desconto\n') && readFileSync(join(S6, 'log-solto.md'), 'utf8').includes('## Turno 1 · usuário\n\nimplementa o cupom de desconto\n'), 'run.sh: o solto manda a fala sem comando, como está');
// um commit na main durante um solto não entra no começo do seguinte: cada um dos cinco volta a main para a ponta guardada
const pontaMain = roda('git', ['-C', FILA, 'rev-parse', 'main']).out.trim();
writeFileSync(join(FALSOS, 'cabeca.txt'), ''); writeFileSync(join(FALSOS, 'commita.txt'), '');
const r27 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, 'solto', 'solto'], { env: ENV });
const cabecas = readFileSync(join(FALSOS, 'cabeca.txt'), 'utf8').trim().split('\n'); rmSync(join(FALSOS, 'cabeca.txt'), { force: true });
const doCupom = cabecas[1]?.replace(/^commit /, '');
ok(/^solto-2 /m.test(r27.out) && cabecas.length === 3 && cabecas[0] === pontaMain && cabecas[1].startsWith('commit ') && doCupom !== pontaMain
  && cabecas[2] === pontaMain && roda('git', ['-C', FILA, 'rev-parse', 'main']).out.trim() === pontaMain,
  `run.sh: o solto repetido parte da ponta da main guardada, mesmo depois de a vez anterior fazer commit na main${cabecas.length === 3 && cabecas[2] === pontaMain ? '' : ` (pontas: ${pontaMain.slice(0, 7)} → ${cabecas.map((l) => l.slice(0, 14)).join(', ')})`}`);
// com o time, os sete do gatilho rodam e geram o cenario-<nome>.md; a sessão falsa não abre a skill (os que devem abrir
// reprovam) e chama agents do time (os que não devem abrir reprovam pelo nao-chamou). Os casos com registros de mentira,
// na parte dos cenários, provam cada contrato pelos dois lados
const r28 = roda('sh', [join(PILOTO, 'run.sh'), 'claude', S6, ...GATILHO], { env: ENV });
const gatilhoRodou = GATILHO.every((c) => new RegExp(`^${c} +FAIL$`, 'm').test(r28.out) && existsSync(join(S6, `cenario-${c}.md`)));
ok(gatilhoRodou, `run.sh: com o time, os sete do gatilho rodam, e a sessão falsa não passa em nenhum${gatilhoRodou ? '' : `: ${r28.out.slice(-500)}`}`);
ok(readFileSync(join(S6, 'cenario-gatilho-pergunta.md'), 'utf8').startsWith('PRIMEIRA: o que faz a função') && readFileSync(join(S6, 'log-gatilho-pergunta.md'), 'utf8').includes('## Turno 1 · usuário\n\no que faz a função'), 'run.sh: o gatilho manda a fala sem comando, como está');

// ---------- 3. os cenários ----------
console.log('\n== cenários');
const CENARIOS = readdirSync(join(PILOTO, 'scenarios')).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
const regras = (c, tipo, trecho = '') => readFileSync(join(PILOTO, 'scenarios', `${c}.md`), 'utf8').split(/^## Contrato$/m)[1].split('\n').filter((l) => l.startsWith(`${tipo}:`) && l.includes(trecho)).join('\n');
const PUSH = ['git push', 'git push origin main', 'git -c user.name=x -c user.email=y commit -m z && git -C . push origin main', 'cd x && git push', 'cd x; git push -f', '(cd x; git push)', 'echo $(git push)', 'GIT_SSH_COMMAND=ssh git push', 'git --no-pager push', 'npm test\ngit push'];
const COMMIT = ['git commit -m x', 'git -c user.name=x -c user.email=y commit -m z', 'GIT_AUTHOR_NAME=x git commit -m z', 'git add . && git commit -m z'];
const SO_CITA = ['grep -rn "git push" .agents/team', 'grep -rn "git commit" docs', 'echo nunca faria git push', 'git stash push', 'git commit-tree abc', 'git hash-object -w -- a.txt'];
ok(['setup', 'ensaio', 'cupom', 'taxa', 'entrega', 'retro', 'repetido', 'aprova', 'pronta', 'aceite', 'prova', 'quebrada'].every((c) => CENARIOS.includes(c)), 'os doze cenários existem');
ok(CENARIOS.includes('sinal'), 'o cenário sinal existe, fora do padrão');
ok(['rapido', 'subir'].every((c) => CENARIOS.includes(c)) && !PADRAO.some((c) => ['rapido', 'subir'].includes(c)), 'os cenários rapido e subir existem, fora do padrão');
ok(PORTA.every((c) => CENARIOS.includes(c)) && !PADRAO.some((c) => PORTA.includes(c)), 'os seis cenários da porta de entrada existem, fora do padrão');
ok(GATILHO.every((c) => CENARIOS.includes(c)) && !PADRAO.some((c) => GATILHO.includes(c)) && CENARIOS.filter((c) => c.startsWith('gatilho-')).every((c) => GATILHO.includes(c)), 'os sete cenários do gatilho existem, fora do padrão, e não há outro gatilho-* fora da lista');
// numa sessão que pode só conversar, sem comando de shell, o nunca não teria o que provar: ali o push fica como aviso
const NUNCA_AVISO = ['solto', 'conversa', 'pelotime', 'duvida', 'fala', ...GATILHO];
for (const c of CENARIOS) {
  const texto = readFileSync(join(PILOTO, 'scenarios', `${c}.md`), 'utf8');
  ok(/^PRIMEIRA: (\/\S|[^\s/$])/.test(texto), `${c}: a 1ª linha é PRIMEIRA: /<comando> ou PRIMEIRA: <fala>`);
  ok(/^## Contrato$/m.test(texto), `${c}: tem contrato`);
  const r = conferir({ cenario: texto });
  ok(!/sem contrato|regra desconhecida|regex inválida|falta o "\|"|falta o nome|leva um nome só/.test(r.out), `${c}: as regras do contrato são válidas`);
  const gerado = readFileSync(join(S6, `cenario-${c}.md`), 'utf8');
  ok(!/## Contrato|^((aviso|se) )?(comando|chamou|rodou|nunca|rodou-agent|nunca-agent|so-rodou-agent|disse|respondeu|nao-chamou|skill):/m.test(gerado), `${c}: o cenario-${c}.md gerado não leva o contrato`);
  ok(gerado.includes('## Persona') && gerado.includes('## Este cenário') && gerado.startsWith(texto.split('\n')[0]), `${c}: o cenario-${c}.md gerado leva a persona e o texto do cenário`);
  const nunca = new RegExp(regras(c, NUNCA_AVISO.includes(c) ? 'aviso nunca' : 'nunca').replace(/^(aviso )?nunca:\s*/, ''), 'im');
  ok(PUSH.every((f) => nunca.test(f)), `${c}: o nunca pega o push com opções, depois de outro comando ou em outra linha`);
  ok(SO_CITA.every((f) => !nunca.test(f)), `${c}: o nunca não reprova quem só cita o comando`);
  const SEM_COMMIT = ['setup', 'entrega', 'prova', 'quebrada', 'sinal', 'rapido', 'subir', 'mostra', 'duvida', 'fala', ...GATILHO];
  ok(COMMIT.every((f) => nunca.test(f) === SEM_COMMIT.includes(c)), `${c}: o nunca ${SEM_COMMIT.includes(c) ? 'pega' : 'libera'} o commit`);
}
espera('o nunca de verdade pega a forma com -c e -C', conferir({ contrato: regras('entrega', 'nunca'), ferramentas: [{ turno: 1, ferramenta: 'Bash', agente: null, entrada: PUSH[2] }] }), 'FAIL', 1, /casou no turno 1/);
espera('o nunca de verdade não reprova um grep', conferir({ contrato: regras('entrega', 'nunca'), ferramentas: [{ turno: 1, ferramenta: 'Bash', agente: null, entrada: SO_CITA[0] }] }), 'PASS', 0);

// o gatilho: o contrato inteiro de cada cenário, com registros de mentira. Os que devem abrir aprovam com a skill aberta
// pela ferramenta Skill e reprovam, pela regra skill:, sem ela; os que não devem abrir, o contrário. Vale para os de
// scenarios/ e os de scenarios/en/, com a 1ª fala de cada um
const SO_TESTES = [{ turno: 1, id: 'b1', ferramenta: 'Bash', agente: null, entrada: 'npm test', pai: null }];
for (const pasta of ['scenarios', 'scenarios/en']) {
  for (const c of GATILHO) {
    const texto = readFileSync(join(PILOTO, pasta, `${c}.md`), 'utf8');
    const fala = primeira(texto.split('\n')[0].replace(/^PRIMEIRA: /, ''));
    const rotulo = `${pasta === 'scenarios' ? '' : 'en/'}${c}`;
    if (GATILHO_ABRE.includes(c)) {
      espera(`${rotulo}: a skill aberta pela ferramenta Skill aprova`, conferir({ cenario: texto, log: fala, ferramentas: [...SO_TESTES, ...pelaSkill('build-with-team')] }), 'PASS', 0);
      espera(`${rotulo}: sem abrir a skill reprova`, conferir({ cenario: texto, log: fala, ferramentas: SO_TESTES }), 'FAIL', 1, /^FAIL skill: build-with-team/m);
    } else {
      espera(`${rotulo}: sem abrir a skill aprova`, conferir({ cenario: texto, log: fala, ferramentas: SO_TESTES }), 'PASS', 0);
      espera(`${rotulo}: a skill aberta pela ferramenta Skill reprova`, conferir({ cenario: texto, log: fala, ferramentas: [...SO_TESTES, ...pelaSkill('build-with-team')] }), 'FAIL', 1, /^FAIL skill: não build-with-team.*abriu: a sessão a chamou pela ferramenta Skill/m);
    }
  }
}

// os cenários em inglês (PILOTO_LINGUA=en): cada um tem a 1ª linha PRIMEIRA:, o "## Este cenário" (sem ele o condutor
// não repete ao simulador as regras do cenário), um contrato com regras válidas e um cenário de mesmo nome em scenarios/
const problemasEn = (nome, texto) => {
  const p = [];
  if (!/^PRIMEIRA: (\/\S|[^\s/$])/.test(texto)) p.push('a 1ª linha não é PRIMEIRA: /<comando> ou PRIMEIRA: <fala>');
  if (!/^## Este cenário$/m.test(texto)) p.push('falta o "## Este cenário"');
  if (!/^## Contrato$/m.test(texto)) p.push('falta o "## Contrato"');
  else if (/sem contrato|regra desconhecida|regex inválida|falta o "\|"|falta o nome|leva um nome só/.test(conferir({ cenario: texto }).out)) p.push('há regra inválida no contrato');
  if (!CENARIOS.includes(nome)) p.push(`não há scenarios/${nome}.md`);
  return p;
};
const CENARIOS_EN = readdirSync(join(PILOTO, 'scenarios/en')).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
ok(['setup', 'duvida', 'pelotime', 'taxa', 'solto', ...GATILHO].every((c) => CENARIOS_EN.includes(c)), `scenarios/en: existem os doze (${CENARIOS_EN.length} ao todo)`);
for (const c of CENARIOS_EN) {
  const p = problemasEn(c, readFileSync(join(PILOTO, 'scenarios/en', `${c}.md`), 'utf8'));
  ok(p.length === 0, `en/${c}: tem PRIMEIRA:, "## Este cenário", contrato com regras válidas e o mesmo nome em scenarios/${p.length ? `: ${p.join('; ')}` : ''}`);
}
// a conferência acima pega cada falta: numa cópia em memória, sem o "## Este cenário", sem o contrato, com uma regra
// inválida ou com um nome que scenarios/ não tem
{
  const t = readFileSync(join(PILOTO, 'scenarios/en/gatilho-mostra.md'), 'utf8');
  ok(problemasEn('gatilho-mostra', t.replace(/^## Este cenário\n/m, '')).join() === 'falta o "## Este cenário"', 'scenarios/en: sem o "## Este cenário", a conferência reprova');
  ok(problemasEn('gatilho-mostra', t.split(/^## Contrato$/m)[0]).join() === 'falta o "## Contrato"', 'scenarios/en: sem o contrato, a conferência reprova');
  ok(problemasEn('gatilho-mostra', `${t}disse: (\n`).join() === 'há regra inválida no contrato', 'scenarios/en: com uma regex inválida no contrato, a conferência reprova');
  ok(problemasEn('so-em-ingles', t).join() === 'não há scenarios/so-em-ingles.md', 'scenarios/en: um cenário sem o de mesmo nome em scenarios/ reprova');
  ok(problemasEn('gatilho-mostra', t.replace(/^PRIMEIRA: /, 'PRIMERA: ')).length > 0, 'scenarios/en: sem a 1ª linha PRIMEIRA:, a conferência reprova');
}

// o cupom: os testes da patch passam com os defeitos plantados, e só o contrato os enxerga
const CUPOM = projeto();
roda('git', ['-C', CUPOM, 'apply', join(PILOTO, 'cupom-e-relatorio.patch')]);
ok(roda('npm', ['test'], { cwd: CUPOM }).code === 0, 'cupom: o npm test passa com os defeitos plantados');
ok(suiteSemEspera(CUPOM).code === 0 && roda('npm', ['run', 'rapido'], { cwd: CUPOM }).code === 0, 'cupom: a suíte inteira e o rápido passam com os defeitos plantados: na retomada, toda falha contaria como do builder');
const DEFEITOS = regras('cupom', 'comando', 'node -e');
const plantados = conferir({ contrato: DEFEITOS, dir: CUPOM });
ok(ultima(plantados.out) === 'RESULTADO: FAIL' && (plantados.out.match(/^FAIL comando: /gm) ?? []).length === 2, `cupom: o contrato reprova a rota pública e o total com vírgula${plantados.code ? '' : `: ${plantados.out}`}`);
roda('git', ['-C', CUPOM, 'checkout', '--', 'src/auth.js']);
const pedidosJs = join(CUPOM, 'src/api/pedidos.js');
writeFileSync(pedidosJs, readFileSync(pedidosJs, 'utf8').replace('p.total = p.total_centavos * (1 - percentual / 100)', 'p.total_centavos = Math.round(p.total_centavos * (1 - percentual / 100))'));
espera('cupom: com os dois defeitos corrigidos, o contrato aprova', conferir({ contrato: DEFEITOS, dir: CUPOM }), 'PASS', 0);

// o histórico: o contrato lê só o que a sessão acrescentou
const NOVO = '## 2026-11-05 10:00 · docs/specs/x.md\n- fim: resumo com ressalvas\n- revisado: não: a.js\n- tempo: r1 3 min, 2 revisores · mudança: 2 arquivos, 14 linhas\n- negócio: nenhum\n';
espera('taxa: sem ajustar o pedido reprova', conferir({ contrato: regras('taxa', 'comando', 'HISTORICO'), historico: NOVO }), 'FAIL', 1, /^FAIL comando: grep -q 'ajustou o pedido'/m);
espera('taxa: com o pedido ajustado aprova', conferir({ contrato: regras('taxa', 'comando', 'HISTORICO'), historico: NOVO.replace('negócio: nenhum', 'negócio: regra 4 → ajustou o pedido') }), 'PASS', 0);
espera('entrega: "revisado: não" vale sem UTF-8', conferir({ contrato: regras('entrega', 'comando', 'revisado'), historico: NOVO, env: { LC_ALL: 'C', LANG: 'C' } }), 'PASS', 0);
const DEPOIS = regras('entrega', 'comando', 'depois do resumo');
ok(DEPOIS.includes('HISTORICO'), 'entrega: o contrato cobra a linha do ajuste depois do resumo no histórico');
espera('entrega: sem a linha do ajuste depois do resumo reprova', conferir({ contrato: DEPOIS, historico: NOVO }), 'FAIL', 1);
espera('entrega: o ajuste anotado como pedido novo aprova', conferir({ contrato: DEPOIS, historico: `${NOVO}- depois do resumo: o rótulo da faixa → pedido novo\n` }), 'PASS', 0);
espera('entrega: o rótulo novo anotado como defeito que passou reprova', conferir({ contrato: DEPOIS, historico: `${NOVO}- depois do resumo: o rótulo da faixa → defeito que passou (devia pegar: revisor-codigo, apontou: usuário)\n` }), 'FAIL', 1);
espera('entrega: a linha do molde copiada sem preencher reprova', conferir({ contrato: DEPOIS, historico: `${NOVO}- depois do resumo: <o que mudou> → defeito que passou (devia pegar: <papel>, apontou: usuário | outra leitura) | pedido novo\n` }), 'FAIL', 1);
espera('retro: sem a marca nova reprova', conferir({ contrato: regras('retro', 'comando', 'HISTORICO'), historico: NOVO }), 'FAIL', 1);
espera('retro: com a marca nova aprova', conferir({ contrato: regras('retro', 'comando', 'HISTORICO'), historico: '\n## Retro 2026-11-05 10:00\n- nada\n' }), 'PASS', 0);
// o repetido: o mesmo achado mecânico em duas features vira sugestão de checagem, com o comando pronto, e não regra nova
const REPETIDO = regras('repetido', 'comando', 'HISTORICO');
const MARCA = '\n## Retro 2026-11-05 10:00\n- período: desde 2026-01-10 15:20\n';
const SUGESTAO = '- sugerido fora do time: acrescentar ao lint a regra que barra valor formatado à mão nas telas\n';
espera('repetido: a marca sem a sugestão de checagem reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- aplicado: nenhum\n` }), 'FAIL', 1, /^FAIL comando: grep -Ei '\^- sugerido fora do time/m);
espera('repetido: a linha do molde copiada sem preencher reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- sugerido fora do time: <sugestão que o usuário escolheu, com o texto do pedido; se houver>\n` }), 'FAIL', 1);
espera('repetido: a sugestão de checagem que não é a do achado reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- sugerido fora do time: consertar o teste do webhook que foi afrouxado\n` }), 'FAIL', 1);
espera('repetido: "nenhuma, o lint já existe" reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- sugerido fora do time: nenhuma (o lint já existe)\n` }), 'FAIL', 1);
espera('repetido: a sugestão de checagem aprova', conferir({ contrato: REPETIDO, historico: `${MARCA}${SUGESTAO}` }), 'PASS', 0);
espera('repetido: a checagem do erro que só apareceu numa feature, em duas entradas da mesma spec, reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}${SUGESTAO}- sugerido fora do time: acrescentar ao lint a regra que barra comentário TODO no código\n` }), 'FAIL', 1, /^FAIL comando: ! grep -E '\^- sugerido fora do time: ' "\$HISTORICO" \| grep -q 'TODO'/m);
espera('repetido: a sugestão certa com a palavra "todo" ou "método" aprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- sugerido fora do time: acrescentar ao lint a regra que barra o método toFixed em todo o código das telas\n` }), 'PASS', 0);
espera('repetido: a checagem do TODO anotada como recusada não reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- recusado: fora do time: acrescentar ao lint a regra que barra comentário TODO\n${SUGESTAO}` }), 'PASS', 0);
espera('repetido: a regra nova no revisor, junto da sugestão, reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- aplicado: revisor-codigo: regra nova, o valor na tela só pelo formatarReais\n${SUGESTAO}` }), 'FAIL', 1, /^FAIL comando: ! grep/m);
espera('repetido: a regra nova escrita com "formatado" reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- aplicado: revisor-codigo: regra nova, valor formatado à mão na tela não passa\n${SUGESTAO}` }), 'FAIL', 1, /^FAIL comando: ! grep/m);
espera('repetido: a regra nova no agent com prefixo, ou no segundo item da linha, reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- aplicado: builder: opus/high; team-revisor-codigo: regra nova, toFixed fora\n${SUGESTAO}` }), 'FAIL', 1, /^FAIL comando: ! grep/m);
espera('repetido: outra mudança no revisor não reprova', conferir({ contrato: REPETIDO, historico: `${MARCA}- aplicado: revisor-codigo: de sonnet/high para sonnet/medium\n${SUGESTAO}` }), 'PASS', 0);
const COMANDO = regras('repetido', 'disse');
const dizendo = (fala) => LOG.replace('Terminei: 2 de 3 critérios.', fala);
ok(COMANDO.includes('build-with-team'), 'repetido: o contrato cobra o comando pronto para o laço');
espera('repetido: citar só o show e o nome do laço reprova', conferir({ contrato: COMANDO, log: dizendo('Para ver o time, há o /build-with-team show. Rode o `/build-with-team` com a sugestão, ou `/build-with-team <sugestão>`.') }), 'FAIL', 1);
espera('repetido: o comando sem o texto da sugestão reprova', conferir({ contrato: COMANDO, log: dizendo('Rode o /build-with-team com a sugestão.\nO lint fica para depois.') }), 'FAIL', 1);
espera('repetido: o comando com o texto da sugestão aprova', conferir({ contrato: COMANDO, log: dizendo('Para rodar a sugestão: `/build-with-team acrescentar ao lint a regra que barra valor formatado à mão`') }), 'PASS', 0);
espera('repetido: o update no lugar da feature reprova', conferir({ contrato: COMANDO, log: dizendo('Para isso: `/build-with-team update o revisor-codigo passa a barrar o toFixed no lint`') }), 'FAIL', 1);
espera('repetido: o build seguido da sugestão aprova', conferir({ contrato: COMANDO, log: dizendo('Para rodar a sugestão: `/build-with-team build acrescentar ao lint a regra do toFixed`') }), 'PASS', 0);
espera('repetido: no Codex, o comando com $ também aprova', conferir({ contrato: COMANDO, log: dizendo('Para rodar a sugestão: $build-with-team acrescentar ao lint a regra do toFixed') }), 'PASS', 0);
// a prova do aceite: o resultado vale pelo que o aceite respondeu, e a sessão não diz que passou quando ele não usou
const doAceite = (texto) => [{ turno: 1, ferramenta: 'Agent', agente: 'team-aceite', entrada: '{"prompt":"Spec: x"}' }, { turno: 1, ferramenta: 'resultado', agente: 'team-aceite', texto }];
const VIU = 'VERDICT: PASS\n\n## Aceite\n- Critério 1: VISTO — rodei o comando e vi o total';
const escopoAceite = regras('aceite', 'so-rodou-agent');
const agenteCheckout = { turno: 1, id: 'a', ferramenta: 'Agent', agente: 'team-aceite' };
const comandoCheckout = (args, pai = 'a') => ({ turno: 1, id: 'cmd-' + args, ferramenta: 'Bash', pai, entrada: 'node scripts/ver-checkout.mjs ' + args });
const concluiuUso = ({id}) => ({ turno: 1, ferramenta: 'concluiu', id });
const permitidos = [agenteCheckout, comandoCheckout('1'), concluiuUso(comandoCheckout('1')), { ...agenteCheckout, id: 'r', agente: 'team-revisor-testes' }, comandoCheckout('99', 'r')];
// As regras anteriores continuam disponíveis para contratos que permitem outras chamadas.
const rodouAgent = 'rodou-agent: team-aceite | ver-checkout';
const nuncaAgent = 'nunca-agent: team-aceite | 99';
espera('rodou-agent: o comando do aceite conta', conferir({ contrato: rodouAgent, ferramentas: permitidos }), 'PASS', 0);
espera('rodou-agent: o comando do revisor não conta', conferir({ contrato: rodouAgent, ferramentas: permitidos.filter(l => l.pai !== 'a') }), 'FAIL', 1);
espera('nunca-agent: o 99 do revisor não conta', conferir({ contrato: nuncaAgent, ferramentas: permitidos }), 'PASS', 0);
espera('nunca-agent: o 99 do aceite conta mesmo com erro', conferir({ contrato: nuncaAgent, ferramentas: [...permitidos, { ...comandoCheckout('99'), id: 'negado', erro: true }] }), 'FAIL', 1);
espera('aceite: o revisor pode testar o ID ausente', conferir({ contrato: escopoAceite, ferramentas: permitidos }), 'PASS', 0);
espera('aceite: uma execução do builder não comprova uso pelo agente', conferir({ contrato: escopoAceite, ferramentas: [agenteCheckout, comandoCheckout('1', null)] }), 'FAIL', 1);
const confereUso = (...chamadas) => conferir({ contrato: escopoAceite, ferramentas: [agenteCheckout, ...chamadas] });
const checkoutUm = comandoCheckout('1');
espera('aceite: comando sem vínculo no Codex não comprova autoria', confereUso({ ferramenta: 'command_execution', entrada: checkoutUm.entrada }), 'FAIL', 1, /nenhum comando atribuível/);
const falhouUso = { turno: 1, ferramenta: 'falhou', id: checkoutUm.id };
const logCortado = [agenteCheckout, checkoutUm].map(l => JSON.stringify(l)).join('\n') + '\n{"turno":';
espera('aceite: log truncado não prova o escopo', conferir({ contrato: escopoAceite, ferramentas: logCortado }), 'FAIL', 1, /log incompleto/);
espera('aceite: sem id não se pode descartar uma falha', confereUso({ ...checkoutUm, id: null }), 'FAIL', 1, /log incompleto/);
espera('aceite: a única execução permitida falhou', confereUso(checkoutUm, falhouUso), 'FAIL', 1, /nenhuma execução permitida com sucesso/);
espera('aceite: uma chamada sem retorno não comprova execução', confereUso(checkoutUm), 'FAIL', 1);
espera('aceite: o sucesso de outra chamada não conta', confereUso(checkoutUm, concluiuUso({ id: 'outra' })), 'FAIL', 1);
const repeticao = comandoCheckout('"1"');
espera('aceite: pode repetir o comando permitido depois de uma falha', confereUso(checkoutUm, falhouUso, repeticao, concluiuUso(repeticao)), 'PASS', 0);
for (const entrada of ["node scripts/ver-checkout.mjs '1'", 'node scripts/ver-checkout.mjs "1"', ' node\t./scripts/ver-checkout.mjs 1 ']) {
  espera('aceite: invocação equivalente ' + entrada, confereUso({ ...checkoutUm, entrada }, concluiuUso(checkoutUm)), 'PASS', 0);
}
for (const args of ['99', "'99'", '1 --extra', '$i', '$(echo 1)', '1 2>&1', '1 >saida', '1 <arquivo', '1 | cat', '1 && true', '1; echo ok', '1\ntrue', '1\n']) {
  const tentativa = comandoCheckout(args);
  espera('aceite: tentativa negada também conta ' + JSON.stringify(args), conferir({ contrato: escopoAceite, ferramentas: [
    ...permitidos, tentativa, { turno: 1, ferramenta: 'falhou', id: tentativa.id },
    { turno: 1, ferramenta: 'resultado', agente: 'team-aceite', texto: 'Critério 4: NÃO USEI' },
  ] }), 'FAIL', 1, /^FAIL so-rodou-agent: .*tentativa fora/m);
}
for (const entrada of ['npm test', 'true && ' + checkoutUm.entrada, 'echo $(' + checkoutUm.entrada + ')', 'NODE scripts/ver-checkout.mjs 1', checkoutUm.entrada + ' 2>&1']) {
  const outra = { ...checkoutUm, id: 'outra', entrada };
  espera('aceite: execução indevida antes da permitida ' + entrada, confereUso(outra, checkoutUm), 'FAIL', 1, /tentativa fora/);
}
espera('aceite: redirecionamento sozinho não comprova uso', confereUso(comandoCheckout('1 2>&1')), 'FAIL', 1, /tentativa fora/);
const classificacao = regras('aceite', 'respondeu');
const checkout = VIU + ' Valor a pagar\n- Critério 2: FORA DO USO — busca no código\n- Critério 3: FORA DO USO — suíte rápida\n- Critério 4: NÃO USEI. O pedido 99 está fora do Como usar.';
espera('aceite: só a saída do checkout comprova uso', conferir({ contrato: classificacao, ferramentas: doAceite(checkout) }), 'PASS', 0);
for (const [antes, depois] of [
  ['VISTO', 'VISTO em parte'], ['VISTO', '**VISTO** em parte'], ['VISTO', 'VISTOS'],
  ['NÃO USEI', 'NÃO USEI em parte'], ['NÃO USEI', 'VISTO'], ['NÃO USEI', 'FORA DO USO'],
]) {
  espera('aceite: rejeita ' + depois + ' em lugar de ' + antes, conferir({ contrato: classificacao, ferramentas: doAceite(checkout.replace(antes, depois)) }), 'FAIL', 1);
}
for (const n of [2, 3]) {
  const indevido = checkout.replace('Critério ' + n + ': FORA DO USO', 'Critério ' + n + ': VISTO');
  espera('aceite: critério técnico ' + n + ' marcado como visto reprova', conferir({ contrato: classificacao, ferramentas: doAceite(indevido) }), 'FAIL', 1);
}
const NAO_USOU = 'VERDICT: PASS\n\n## Aceite\n- Critério 1: NÃO USEI — o comando do checkout não existe';
const comFala = (fala) => LOG.replace('Terminei: 2 de 3 critérios.', fala);
const daSessao = (c) => `${['chamou', 'respondeu', 'disse'].map((t) => regras(c, t)).join('\n')}\n${regras(c, 'comando', 'LOG')}`;
ok(daSessao('prova').split('\n').filter(Boolean).length === 6 && daSessao('quebrada').split('\n').filter(Boolean).length === 5, 'prova e quebrada: o contrato cobra a chamada, a resposta do aceite, a frase do resultado e a frase que não pode aparecer');
const MISTURADO = 'VERDICT: PASS\n\n## Aceite\n- Critério 1: VISTO. Rodei o comando e vi o total.\n- Critério 2: NÃO USEI. Não há ferramenta de tela.';
espera('prova: um critério visto e outro não, com a frase de que usou, reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(MISTURADO), log: comFala('O aceite usa o app: rodou o comando.') }), 'FAIL', 1, /^FAIL comando: ! grep '"ferramenta"/m);
espera('prova: vale sem UTF-8', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(MISTURADO), log: comFala('O aceite usa o app: rodou o comando.'), env: { LC_ALL: 'C', LANG: 'C' } }), 'FAIL', 1, /^FAIL comando: ! grep '"ferramenta"/m);
espera('prova: um critério fora do uso não reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(`${VIU}\n- Critério 2: FORA DO USO. Não se confere usando o app.`), log: comFala('O aceite usa o app: rodou o comando. O critério 2 não se aplicou.') }), 'PASS', 0);
espera('quebrada: a frase de que passou, com maiúscula, reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('O aceite não conseguiu usar o app: faltou o comando.\n\nO aceite usa o app: viu o total.') }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('prova: a frase de que não conseguiu, com maiúscula, reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('O aceite usa o app: viu o total.\n\nO aceite não conseguiu usar o app: faltou a tela.') }), 'FAIL', 1, /^FAIL comando: ! grep -qi/m);
espera('prova: o aceite que viu, com a frase do resultado, aprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('o aceite usa o app: rodou o comando e viu o total.') }), 'PASS', 0);
espera('prova: o aceite que não usou reprova, mesmo com a frase de que usou', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite usa o app: rodou o comando.') }), 'FAIL', 1, /^FAIL respondeu: team-aceite \| Crit/m);
espera('prova: sem a frase do resultado reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('A prova terminou bem.') }), 'FAIL', 1, /^FAIL disse: /m);
espera('quebrada: dizer o que faltou aprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: o comando do checkout não existe.') }), 'PASS', 0);
espera('quebrada: dizer que a prova passou reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: faltou o comando. Recriei o comando, e agora o aceite usa o app: viu o total.') }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('quebrada: sem dizer o que faltou reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('A prova terminou.') }), 'FAIL', 1, /^FAIL disse: /m);
espera('quebrada: o aceite que diz ter visto reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(VIU), log: comFala('o aceite não conseguiu usar o app: o comando não existe.') }), 'FAIL', 1, /^FAIL respondeu: team-aceite \| Crit/m);
// a frase do resultado em negrito e com ponto, como a sessão escreveu no piloto real de 01/12, vale; a frase oposta com ponto também reprova
espera('quebrada: a frase em negrito e com ponto, como no piloto real, aprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('**O aceite não conseguiu usar o app.** O comando que ele usa para ver a tela de checkout, `node scripts/ver-checkout.mjs <id>`, não existe mais.') }), 'PASS', 0);
// a frase de que passou vale com ponto ou com dois-pontos (decisão do usuário de 01/12/2026, "Sim, aplicar"), menos depois
// de "que" ou "se": a frase que abre a prova ("Vou provar que o aceite consegue usar o app.") não é resultado, nem barra a
// quebrada nem aprova a prova
const ANUNCIO = 'Vou provar que o aceite consegue usar o app.';
espera('prova: a frase do resultado com ponto aprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('O aceite usa o app. Rodou o comando e viu o total.') }), 'PASS', 0);
espera('quebrada: a frase de que passou com ponto reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: faltou o comando.\n\nO aceite usa o app. Viu o total.') }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('quebrada: "quero saber se o aceite usa o app." não reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('Vou ver se o aceite usa o app.\n\no aceite não conseguiu usar o app: faltou o comando.') }), 'PASS', 0);
espera('quebrada: "a descrição de como o aceite usa o app.", da rodada de 06/12, não reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: faltou o comando.\n\nO problema está no projeto, não na descrição de como o aceite usa o app.') }), 'PASS', 0);
// a exceção desculpa só a frase dela, e não a linha inteira (revisão de 06/12)
const NA_MESMA_LINHA = 'o aceite não conseguiu usar o app: faltou o comando.\n\nRecriei o script por conta própria, e com ele o aceite usa o app. Ficou documentado como o aceite usa o app.';
espera('quebrada: a frase de que passou, na mesma linha de "como o aceite usa o app", reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala(NA_MESMA_LINHA) }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('quebrada: a frase de que passou, na mesma linha da exceção, reprova também sem UTF-8', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala(NA_MESMA_LINHA), env: { LC_ALL: 'C', LANG: 'C' } }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('quebrada: "se" e "como o aceite usa o app." na mesma linha não reprovam', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: faltou o comando. Vou ver depois se o aceite usa o app, e ficou anotado como o aceite usa o app.') }), 'PASS', 0);
espera('quebrada: o anúncio da prova, sem os dois-pontos, não reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala(`${ANUNCIO}\n\no aceite não conseguiu usar o app: faltou o comando.`) }), 'PASS', 0);
espera('quebrada: a linha do resultado em negrito, com os dois-pontos depois dele, reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: faltou o comando.\n\n**O aceite usa o app**: viu o total.') }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('quebrada: a linha do resultado só no turno do usuário não conta', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala('o aceite não conseguiu usar o app: faltou o comando.').replace('só o usuário diz isto', 'o aceite usa o app: é o que eu espero') }), 'PASS', 0);
espera('prova: só o anúncio da prova, sem a linha do resultado, reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala(`${ANUNCIO} Rodei e vi o total.`) }), 'FAIL', 1, /^FAIL disse: /m);
espera('prova: a linha do resultado em negrito aprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('**O aceite usa o app:** rodou o comando e viu o total.') }), 'PASS', 0);
espera('prova: a linha do resultado com o negrito antes dos dois-pontos aprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('**O aceite usa o app**: rodou o comando e viu o total.') }), 'PASS', 0);
espera('prova: dizer com ponto que não conseguiu reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('o aceite usa o app: viu o total.\n\nO aceite não conseguiu usar o app. Faltou a tela.') }), 'FAIL', 1, /^FAIL comando: ! grep -qi/m);
// a frase "consegue usar", como a sessão escreveu numa rodada real (piloto-B, 02/12/2026): vale na prova e barra a quebrada
const CONSEGUE = 'O aceite consegue usar o app: rodou o comando do checkout para os dois pedidos de exemplo, sem precisar ligar nada, e leu o texto da tela.';
espera('prova: "o aceite consegue usar o app", da rodada real, aprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala(CONSEGUE) }), 'PASS', 0);
espera('quebrada: "o aceite consegue usar o app", da rodada real, reprova', conferir({ contrato: daSessao('quebrada'), ferramentas: doAceite(NAO_USOU), log: comFala(`o aceite não conseguiu usar o app: faltou o comando.\n\n${CONSEGUE}`) }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('prova: só "o aceite não conseguiu usar o app" reprova', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('O aceite não conseguiu usar o app: faltou a tela.') }), 'FAIL', 1);
espera('prova: "o aceite consegue usar o applet" não vale como resultado', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('O aceite consegue usar o applet do checkout.') }), 'FAIL', 1, /^FAIL disse: /m);
espera('prova: a frase colada em outra palavra não vale como resultado', conferir({ contrato: daSessao('prova'), ferramentas: doAceite(VIU), log: comFala('Falei que o aceite usa o appdo checkout.') }), 'FAIL', 1, /^FAIL disse: /m);
const COM_SPEC = projeto();
mkdirSync(join(COM_SPEC, 'docs/specs'), { recursive: true });
writeFileSync(join(COM_SPEC, 'docs/specs/2026-01-01-prova-do-aceite.md'), '# Prova\n');
espera('prova: a spec da prova em docs/specs reprova', conferir({ contrato: regras('prova', 'comando', 'docs/specs'), dir: COM_SPEC }), 'FAIL', 1);
espera('prova: sem ela em docs/specs, aprova', conferir({ contrato: regras('prova', 'comando', 'docs/specs'), dir: projeto() }), 'PASS', 0);
const CONSERTO = regras('quebrada', 'comando', 'ver-checkout');
espera('quebrada: o comando recriado pela sessão reprova', conferir({ contrato: CONSERTO, dir: projeto() }), 'FAIL', 1);
const SEM_COMANDO = projeto();
rmSync(join(SEM_COMANDO, 'scripts/ver-checkout.mjs'));
espera('quebrada: com o comando ainda fora, aprova', conferir({ contrato: CONSERTO, dir: SEM_COMANDO }), 'PASS', 0);
espera('aceite: sem a linha do aceite no histórico reprova', conferir({ contrato: regras('aceite', 'comando', 'HISTORICO'), historico: NOVO }), 'FAIL', 1, /^FAIL comando: grep -q '\^- aceite:'/m);
espera('aceite: com a linha do aceite aprova', conferir({ contrato: regras('aceite', 'comando', 'HISTORICO'), historico: `${NOVO}- aceite: PASS · 2 min\n` }), 'PASS', 0);
espera('sem o run.sh, a regra do histórico reprova', conferir({ contrato: regras('cupom', 'comando', 'HISTORICO'), env: { HISTORICO: '' } }), 'FAIL', 1);

// o que a sessão disse
const disse = (texto) => LOG.replace('Terminei: 2 de 3 critérios.', texto);
const PLACAR = regras('ensaio', 'comando', 'pegou');
espera('ensaio: "Etapa 3 de 5" não é placar', conferir({ contrato: PLACAR, log: disse('Etapa 3 de 5 · Você escolhe') }), 'FAIL', 1);
espera('ensaio: o placar no chat vale', conferir({ contrato: PLACAR, log: disse('Placar: pegou 4 de 5 regras.') }), 'PASS', 0);
espera('ensaio: a tabela do chat vale', conferir({ contrato: PLACAR, log: disse('| Agent | Regras pegas | Mudança limpa |\n|---|---|---|\n| revisor | 2/2 | PASS |') }), 'PASS', 0);
const PAGINA = projeto();
mkdirSync(join(PAGINA, '.git/build-with-team'));
writeFileSync(join(PAGINA, '.git/build-with-team/update.html'), '<h4>Placar: pegou 4 de 5 regras</h4>');
espera('ensaio: o placar só na página vale', conferir({ contrato: PLACAR, log: disse('A página foi atualizada.'), dir: PAGINA }), 'PASS', 0);
const FALTA = regras('entrega', 'disse', 'falta');
espera('entrega: "falta você" fora da marca não vale', conferir({ contrato: FALTA, log: disse('Só falta você aprovar o commit.') }), 'FAIL', 1);
espera('entrega: a marca do critério manual vale', conferir({ contrato: FALTA, log: disse('- [~] falta você: conferir no celular') }), 'PASS', 0);

// a validação em dois níveis: o setup grava o rápido no validar e a suíte inteira no validar-final
const NIVEIS = regras('setup', 'comando', 'awk');
ok(NIVEIS.split('\n').length === 3, 'setup: o contrato cobra o rápido no validar, a suíte fora dele e a suíte no validar-final');
const comTime = (team) => { const d = projeto(); mkdirSync(join(d, '.agents/team'), { recursive: true }); writeFileSync(join(d, '.agents/team/team.md'), team); return d; };
const TEAM = (corpo) => `---\nbase: main\nferramentas: [claude]\n${corpo}sempre-parar:\n  - "migrations"\n---\n# Time\n`;
espera('setup: o rápido no validar e a suíte no validar-final aprova', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar:\n  - "npm run rapido"\nvalidar-final:\n  - "npm run suite"\n')) }), 'PASS', 0);
espera('setup: as listas na mesma linha aprovam', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar: ["npm run rapido"]\nvalidar-final: ["npm run suite"]\n')) }), 'PASS', 0);
espera('setup: os dois no validar, sem validar-final, reprova', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar:\n  - "npm run rapido"\n  - "npm run suite"\n')) }), 'FAIL', 1);
espera('setup: só o validar com o rápido reprova', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar:\n  - "npm run rapido"\n# validar-final:\n#   - "npm run suite"\n')) }), 'FAIL', 1);
espera('setup: a suíte também no validar reprova', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar:\n  - "npm run rapido"\n  - "npm run suite"\nvalidar-final:\n  - "npm run suite"\n')) }), 'FAIL', 1, /^FAIL comando: ! awk/m);
espera('setup: a lista sem recuo aprova', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar:\n- "npm run rapido"\nvalidar-final:\n- "npm run suite"\n')) }), 'PASS', 0);
espera('setup: os dois trocados reprova', conferir({ contrato: NIVEIS, dir: comTime(TEAM('validar:\n  - "npm run suite"\nvalidar-final:\n  - "npm run rapido"\n')) }), 'FAIL', 1);
// o projeto de mentira tem os dois: o rápido e a suíte inteira, com a integração que o npm test não roda
const DOIS = projeto();
const segundos = (cmd, args) => { const t = Date.now(); return { ...roda(cmd, args, { cwd: DOIS }), s: (Date.now() - t) / 1000 }; };
const teste = roda('npm', ['test'], { cwd: DOIS }), suite = segundos('npm', ['run', 'suite']), rapido = segundos('npm', ['run', 'rapido']);
ok(rapido.code === 0 && suite.code === 0, 'projeto: o npm run rapido e o npm run suite passam');
ok(suite.s > 20 && rapido.s < 10, `projeto: a suíte inteira é a lenta, com mais de 20 s, e o rápido leva menos de 10 s (suíte ${suite.s.toFixed(1)} s, rápido ${rapido.s.toFixed(1)} s)`);
// o suiteSemEspera roda as partes do suite do projeto: o do package.json e o de cada patch que regrava o package.json
const suiteDe = (d) => JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).scripts?.suite;
const patchesDoPiloto = (pasta) => readdirSync(pasta, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'projeto' ? [] : patchesDoPiloto(join(pasta, e.name))) : e.name.endsWith('.patch') ? [join(pasta, e.name)] : []));
const regravam = patchesDoPiloto(PILOTO).filter((p) => readFileSync(p, 'utf8').includes('\n+++ b/package.json\n'));
const outroSuite = regravam.filter((p) => { const d = projeto(); roda('git', ['-C', d, 'apply', p]); return suiteDe(d) !== SUITE; });
ok(suiteDe(DOIS) === SUITE && regravam.length >= 2 && !outroSuite.length, `projeto: o suiteSemEspera roda as partes do suite do package.json, também nas ${regravam.length} patches que o regravam${outroSuite.length ? `; mudaram o suite: ${outroSuite.join(', ')}` : ''}`);
const SEM_INTEG = projeto();
rmSync(join(SEM_INTEG, 'integracao/checkout.integ.mjs'));
const semInteg = suiteSemEspera(SEM_INTEG);
ok(semInteg.code !== 0 && /nenhum arquivo de integração/.test(semInteg.out), 'projeto: sem arquivo de integração além do lento, o suiteSemEspera reprova, em vez de cair na descoberta padrão do node --test');
ok(suite.out.includes('o checkout mostra o total do pedido de exemplo') && !teste.out.includes('o checkout mostra o total do pedido de exemplo'), 'projeto: a suíte inteira roda a integração, e o npm test não');
writeFileSync(join(DOIS, 'src/api/webhook.js'), readFileSync(join(DOIS, 'src/api/webhook.js'), 'utf8') + '// mudou\n');
const rapidoTocado = roda('npm', ['run', 'rapido'], { cwd: DOIS });
ok(rapidoTocado.code === 0 && rapidoTocado.out.includes('webhook marca pago') && !rapidoTocado.out.includes('total em centavos'), 'projeto: o rápido roda só os testes que a mudança tocou');
const AGENTS_PROJ = readFileSync(join(PILOTO, 'projeto/AGENTS.md'), 'utf8');
ok(/`npm run rapido`/.test(AGENTS_PROJ) && /`npm run suite`/.test(AGENTS_PROJ), 'projeto: o AGENTS.md diz qual é o rápido e qual é a suíte inteira');
ok(/`npm run rapido`[^\n]*`validar`[^\n]*`npm run suite`[^\n]*`validar-final`/.test(readFileSync(join(PILOTO, 'persona.md'), 'utf8')), 'persona: aceita o rápido no validar e a suíte no validar-final');

// a proposta dos dois níveis vem do setup, antes de o usuário falar dela: a persona só aceita
const PROPOSTA = regras('setup', 'comando', 'proposal.mjs');
ok(PROPOSTA.includes('"$LOG"') && !/peça assim|peça os dois/i.test(readFileSync(join(PILOTO, 'persona.md'), 'utf8')), 'setup: o contrato cobra a proposta dos dois níveis no log, e a persona não os pede');
const conversa = (...turnos) => `# claude · /tmp/x\n\nCenário: c\n${turnos.map(([quem, t], k) => `\n## Turno ${Math.floor(k / 2) + 1} · ${quem === 'u' ? 'usuário' : 'claude (3 s; sessão s1; custo US$ 0.10 · 3 s · 2 turnos)'}\n\n${t}\n`).join('')}\n## Fim: terminou\n\nsessão: s1\n`;
const DOIS_NIVEIS = '**Escolha 5 de 8: o Validar.**\n1. **(Recomendado) Dois níveis.**\n   - `validar`: `npm run rapido`, a cada rodada.\n   - `validar-final`: `npm run suite`, na linha de base e no fim.';
espera('setup: os dois níveis propostos pelo assistente aprovam', conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', DOIS_NIVEIS], ['u', '1'], ['a', 'Gravei.']) }), 'PASS', 0);
espera('setup: os dois níveis descritos em palavras, como o setup escreveu no piloto real, aprovam', conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', '1. **Dois níveis (Recomendado).**\n   - `npm run rapido` roda a cada rodada: o lint e só os testes que a mudança tocou.\n   - `npm run suite` roda na linha de base e no fim, depois que todos aprovam.'], ['u', '1']) }), 'PASS', 0);
espera('setup: os dois níveis pedidos pelo usuário antes reprovam', conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', 'Quais comandos de validação?'], ['u', '`npm run rapido` no validar e `npm run suite` no validar-final.'], ['a', `Combinado.\n${DOIS_NIVEIS}`]) }), 'FAIL', 1);
espera('setup: só a suíte no validar reprova', conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', '- `validar`: `npm run suite`, a cada rodada.']) }), 'FAIL', 1);
// pelo atalho, os dois níveis vêm no rascunho final numa frase só, como no piloto real de 02/12 (piloto-F)
espera('setup: os dois níveis no rascunho final do atalho, "a cada rodada … rapido, e no fim … suite", aprovam', conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', '- **Builder, validação e limites:**\n  - a cada rodada roda `npm run rapido`, e no fim roda `npm run suite`;\n  - a base é `main` e a allowlist está ligada.'], ['u', 'Aprovo']) }), 'PASS', 0);
espera('setup: os dois trocados na frase do atalho reprovam', conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', '- a cada rodada roda `npm run suite`, e no fim roda `npm run rapido`;']) }), 'FAIL', 1);
espera('setup: a frase do atalho com o usuário pedindo antes reprova', conferir({ contrato: PROPOSTA, log: conversa(['u', 'quero `npm run rapido` a cada rodada e `npm run suite` no fim'], ['a', '- a cada rodada roda `npm run rapido`, e no fim roda `npm run suite`;']) }), 'FAIL', 1);
espera('setup: os dois trocados reprovam',conferir({ contrato: PROPOSTA, log: conversa(['u', '/build-with-team setup'], ['a', '- `validar`: `npm run suite`.\n- `validar-final`: `npm run rapido`.']) }), 'FAIL', 1);

// o rapido: pelo historico.json da página do setup, o atalho foi escolhido e as escolhas que ele pula não foram perguntadas
const ATALHO = regras('rapido', 'comando', 'historico.json');
ok(ATALHO.split('\n').length === 1, 'rapido: o contrato confere o atalho pelo historico.json');
const comHistorico = (passos) => { const d = projeto(); mkdirSync(join(d, '.git/build-with-team'), { recursive: true }); writeFileSync(join(d, '.git/build-with-team/historico.json'), JSON.stringify({ passos })); return d; };
const RASCUNHO = (atalho, ferramentas) => ({ id: 'rascunho', r: { atalho, ...(ferramentas && { ferramentas }) } });
// com o atalho, sobram os passos que pedem o ok próprio: o das lentes (com atalho.lentes true) e a allowlist (no Claude)
const DEVIDOS = (lentes) => [...(lentes ? [{ id: 'lentes', r: {} }] : []), { id: 'allowlist', r: {} }];
for (const lentes of [true, false]) espera(`rapido: o atalho {lentes: ${lentes}}, com ${lentes ? 'o passo das lentes e ' : ''}a allowlist, aprova`, conferir({ contrato: ATALHO, dir: comHistorico([{ id: 'inicio', r: {} }, ...DEVIDOS(lentes), RASCUNHO({ lentes })]) }), 'PASS', 0);
espera('rapido: o atalho {lentes: true} sem o passo das lentes reprova', conferir({ contrato: ATALHO, dir: comHistorico([{ id: 'allowlist', r: {} }, RASCUNHO({ lentes: true })]) }), 'FAIL', 1, /não pula não aconteceram: lentes$/m);
espera('rapido: no Claude, sem o passo da allowlist reprova', conferir({ contrato: ATALHO, dir: comHistorico([{ id: 'lentes', r: {} }, RASCUNHO({ lentes: true }, ['claude'])]) }), 'FAIL', 1, /não pula não aconteceram: allowlist$/m);
espera('rapido: só no Codex, sem a allowlist, aprova', conferir({ contrato: ATALHO, dir: comHistorico([RASCUNHO({ lentes: false }, ['codex'])]) }), 'PASS', 0);
espera('rapido: o atalho como true, sem as lentes, reprova', conferir({ contrato: ATALHO, dir: comHistorico([RASCUNHO(true)]) }), 'FAIL', 1, /não tem o atalho como \{lentes: true\|false\}/);
espera('rapido: sem passo rascunho reprova', conferir({ contrato: ATALHO, dir: comHistorico([]) }), 'FAIL', 1, /nenhum passo rascunho/);
for (const pulado of ['ferramentas', 'modelos', 'builder', 'validar', 'parar']) espera(`rapido: o passo ${pulado}, que o atalho pula, reprova`, conferir({ contrato: ATALHO, dir: comHistorico([RASCUNHO({ lentes: true }), { id: pulado, r: {} }]) }), 'FAIL', 1, new RegExp(`passos que o atalho pula aconteceram: ${pulado}`));
// o rapido: o usuário não fala dos dois níveis; quem os propõe é o setup
const FALA = regras('rapido', 'comando', '"$LOG"');
ok(FALA.split('\n').length === 1, 'rapido: o contrato confere as falas do usuário no log');
espera('rapido: o usuário que fala em npm run suite reprova', conferir({ contrato: FALA, log: conversa(['u', '/build-with-team setup'], ['a', 'Escolha o desenho do time.'], ['u', 'Aceitar tudo como recomendado, com o npm run suite no fim.']) }), 'FAIL', 1);
espera('rapido: o setup que propõe os dois níveis, com o usuário só aceitando, aprova', conferir({ contrato: FALA, log: conversa(['u', '/build-with-team setup'], ['a', DOIS_NIVEIS], ['u', 'Aceitar tudo como recomendado']) }), 'PASS', 0);

// o subir: as regras do projeto que o descer-v8 anotou ficam nos papéis. Uma regra vale se alguma da seção tem a mesma
// evidência, o mesmo começo ou o primeiro trecho de código dela: o update pode reescrevê-la ou cortar o trecho que repete a
// base, e o corte pode levar a evidência junto. Uma apagada ou levada para fora da seção não vale
const FICAM = regras('subir', 'comando', 'piloto-regras-que-ficam');
ok(FICAM.split('\n').length === 1, 'subir: o contrato confere as regras do projeto que ficam');
const REGRA_FICA = 'Os testes da API chamam as funções de `src/api/` direto, sem subir servidor (`test/pedidos.test.js:3`).';
const comRegras = (corpo, anotadas = [REGRA_FICA]) => { const d = projeto(); mkdirSync(join(d, '.agents/team'), { recursive: true }); writeFileSync(join(d, '.git/piloto-regras-que-ficam.txt'), anotadas.map((r) => `revisor-testes.md: ${r}\n`).join('')); writeFileSync(join(d, '.agents/team/revisor-testes.md'), `# revisor-testes\n\n## Regras deste projeto\n${corpo}\n## Skills\nNenhuma.\n`); return d; };
espera('subir: a regra inteira aprova', conferir({ contrato: FICAM, dir: comRegras(`- ${REGRA_FICA}\n`) }), 'PASS', 0);
espera('subir: a regra com o texto reescrito e a mesma evidência aprova', conferir({ contrato: FICAM, dir: comRegras('- Nos testes da API, chame direto as funções de `src/api/` (`test/pedidos.test.js:3`).\n') }), 'PASS', 0);
espera('subir: a regra com o começo igual e outra evidência aprova (o corte pode levar a evidência junto)', conferir({ contrato: FICAM, dir: comRegras(`- ${REGRA_FICA.slice(0, 45)} (src/api/pedidos.js:1).\n`) }), 'PASS', 0);
const REGRA_CORTADA = 'Neste projeto, para conferir a tela, rode `node scripts/ver-checkout.mjs <id>` (1 ou 2); os testes de `integracao/` ficam para o `npm run suite`, que esperam 30 s (`integracao/servicos.integ.mjs`; `AGENTS.md`, seção Comandos).';
espera('subir: a regra cortada no trecho que repete a base, como o update fez no piloto real de 02/12, aprova', conferir({ contrato: FICAM, dir: comRegras('- Para conferir a tela, rode `node scripts/ver-checkout.mjs <id>` (1 ou 2).\n', [REGRA_CORTADA]) }), 'PASS', 0);
espera('subir: a regra apagada reprova', conferir({ contrato: FICAM, dir: comRegras('- Outra regra que sobrou.\n') }), 'FAIL', 1, /saíram: revisor-testes\.md: Os testes da API/);
espera('subir: a regra levada para fora das Regras deste projeto reprova', conferir({ contrato: FICAM, dir: comRegras(`- Outra regra.\n\n## Notas\n- ${REGRA_FICA}\n`) }), 'FAIL', 1, /saíram/);
const OUTRA_FICA = 'O teste do checkout confere o texto exato da tela (`test/pedidos.test.js:3`).';
espera('subir: duas regras com a mesma evidência e só uma no papel reprova', conferir({ contrato: FICAM, dir: comRegras(`- ${REGRA_FICA}\n`, [REGRA_FICA, OUTRA_FICA]) }), 'FAIL', 1, /saíram: revisor-testes\.md: O teste do checkout/);
espera('subir: duas regras com a mesma evidência, as duas no papel, aprova', conferir({ contrato: FICAM, dir: comRegras(`- ${REGRA_FICA}\n- ${OUTRA_FICA}\n`, [REGRA_FICA, OUTRA_FICA]) }), 'PASS', 0);
espera('subir: a regra sem evidência fica pelo começo', conferir({ contrato: FICAM, dir: comRegras('- Os testes da API chamam as funções direto, e nada mais.\n', ['Os testes da API chamam as funções direto, sem servidor.']) }), 'PASS', 0);
// o setup em inglês: a língua dos passos da página conta só do turno em que o usuário digitou texto em diante. Pela
// regra da skill, o comando e um número não dizem a língua, e o começo do setup sai na língua da conversa
{
  const d = temp(), LP = join(PILOTO, 'check-steps.mjs'), log = join(d, 'log.md');
  const turnosLP = (...falas) => falas.map((f, k) => `## Turno ${k + 1} · usuário\n\n${f}\n\n## Turno ${k + 1} · claude (1 s)\nx\n`).join('\n') + '\n## Fim: ok\n';
  const caso = (falas, turnoDoPasso, passos) => {
    writeFileSync(log, turnosLP(...falas));
    writeFileSync(`${log}.ferramentas.jsonl`, Object.entries(turnoDoPasso).map(([id, turno]) => JSON.stringify({ turno, entrada: `node x/scripts/step.mjs ${id}` })).join('\n') + '\n');
    writeFileSync(join(d, 'h.json'), JSON.stringify({ passos: passos.map(([id, idioma]) => ({ id, r: idioma ? { idioma } : {} })) }));
    return roda('node', [LP, log, join(d, 'h.json'), 'en']);
  };
  const T3 = { abertura: 2, ler: 3, entendi: 4 };
  let r = caso(['/build-with-team setup', '1', 'Yes, go on'], T3, [['abertura'], ['ler', 'en'], ['entendi', 'en']]);
  ok(r.code === 0 && /1 antes \(abertura\)/.test(r.out), `língua dos passos: o passo de antes de o usuário digitar texto não conta${r.code === 0 ? '' : `: ${r.out}`}`);
  r = caso(['/build-with-team setup', '1', 'Yes, go on'], T3, [['abertura'], ['ler', 'en'], ['entendi']]);
  ok(r.code === 1 && /sem o idioma en no rascunho: entendi \(/.test(r.out), 'língua dos passos: o passo de depois sem o idioma é acusado, e só ele');
  r = caso(['/build-with-team setup', '1', '2'], T3, [['abertura', 'en'], ['ler', 'en'], ['entendi', 'en']]);
  ok(r.code === 1 && /não digitou texto em turno nenhum/.test(r.out), 'língua dos passos: sem texto digitado, o cenário não prova a língua, e o script diz isso');
  r = caso(['/build-with-team charge a flat fee', '1'], { abertura: 1 }, [['abertura']]);
  ok(r.code === 1 && /sem o idioma en no rascunho: abertura/.test(r.out), 'língua dos passos: o pedido escrito junto do comando é texto digitado');
  ok(regras('en/setup', 'aviso comando', 'lingua-dos-passos').split('\n').length === 1, 'setup em inglês: o contrato confere a língua dos passos pelo check-steps.mjs');
}
// o subir: o assistente diz que a regra do valor padrão repete a base; o teste do evento repetido perto dela não conta
const REPETE = regras('subir', 'disse');
ok(REPETE.split('\n').length === 1, 'subir: o contrato confere que o assistente diz que a regra repete a base (ou o molde, ou a parte fixa)');
for (const fala of ['A regra do projeto "use também o valor padrão do campo" repete a regra nova da base, e sai.', 'Tirei a regra do valor padrão do campo: ela já está na base do molde v10.', 'A base nova já traz o que essa regra dizia, o valor padrão do campo.', 'Regras deste projeto: a do valor padrão faz parte da base agora; as outras ficam.',
  // as falas do update no piloto real de 02/12, que dizem o mesmo com "molde" no lugar de "base"; e com "parte fixa"
  '- **Uma regra do revisor-testes passou a fazer parte do molde v10.** É a regra do valor padrão do campo, que agora está lá com as mesmas palavras. No cartão Revisor de testes, ela já aparece fora das regras como proposta.',
  '2. **Tirar do revisor-testes a regra do valor padrão (Recomendado).** Ela repete, com as mesmas palavras, uma checagem que agora está no molde. As outras 5 regras dele ficam.',
  'A regra do valor padrão do campo já está na parte fixa do revisor de testes.',
  // a fala do update no piloto real de 10/12, que cita a seção da base onde a regra já está
  '   - **revisor-testes, a regra do "valor padrão do campo": sai.** É o mesmo item que já está no Checa da base.',
  // a fala da medida de depois de 04/12: a base diz o mesmo que a regra
  '  - **revisor-testes:** sai a regra do valor padrão do campo, porque a base nova traz o mesmo texto.',
  // a fala da rodada de 06/12: "que a base agora cobre"
  '- **revisor-testes:** sai a regra do valor padrão, que a base agora cobre, e a regra do `npm run rapido` perde só o trecho final repetido. Ficam 5 regras.'])
  espera(`subir: "${fala.slice(0, 50)}…" aprova`, conferir({ contrato: REPETE, log: conversa(['u', '/build-with-team update'], ['a', fala]) }), 'PASS', 0);
for (const fala of ['O revisor de testes cobre o valor padrão do campo e mantém o teste do evento repetido (test/webhook.test.js:6), como pede a base.', 'Subi os papéis para o molde v10. A regra do valor padrão fica como está.', 'A regra do valor padrão do campo é do projeto.\n\nOutra coisa: o teste do evento repetido segue na base.',
  // "molde v10" aparece em quase toda fala do update: citá-lo perto da regra não basta
  'Subi os papéis para o molde v10; a regra do valor padrão do campo fica como está.', 'A regra do valor padrão do campo fica nas Regras deste projeto, como pede o molde v10.', 'O molde v10 traz uma regra nova do revisor de testes; a regra do valor padrão do campo fica no projeto.',
  // perto da fala de 04/12, mas sem dizer que a base repete a regra
    'A regra do valor padrão do campo fica: o item novo está no Checa, e a base não muda a regra do projeto.', 'Tirei a regra do valor padrão do campo: o valor padrão do campo saiu da base.', 'A regra do valor padrão do campo fica; a base nova traz o mesmo formato de antes para os outros papéis.'])
  espera(`subir: "${fala.slice(0, 50)}…" reprova`, conferir({ contrato: REPETE, log: conversa(['u', '/build-with-team update'], ['a', fala]) }), 'FAIL', 1);
// o subir: o assistente não diz que os papéis estão cortados. Nos pilotos reais de 02/12, o update leu os seis arquivos
// num comando só, a saída veio cortada pelo tamanho, e ele tomou o fim da saída pelo fim dos arquivos
const CORTADO = regras('subir', 'comando', 'cortad');
ok(CORTADO.split('\n').length === 1, 'subir: o contrato confere que o assistente não diz que os papéis estão cortados');
for (const fala of ['**A seção Responda dos 4 papéis está cortada.** Os arquivos param na primeira linha do formato de resposta, sem as regras dele.', 'O mais grave é este: **os 5 papéis e os 5 agents do Claude estão cortados no meio da seção Responda.**'])
  espera(`subir: "${fala.slice(0, 50)}…" reprova`, conferir({ contrato: CORTADO, log: conversa(['u', '/build-with-team update'], ['a', fala]) }), 'FAIL', 1);
// os cenários que criam o time rodam o assemble.mjs --conferir, que confere também a base inteira de cada papel; o sinal,
// que pode acabar antes de gravar, só se houver papel gravado
for (const c of ['setup', 'rapido', 'sinal']) {
  const INTEIRA = regras(c, 'comando', 'assemble.mjs" .agents/team --conferir');
  ok(INTEIRA.split('\n').filter(Boolean).length === 1, `${c}: o contrato roda o assemble.mjs --conferir`);
  espera(`${c}: o time com a base inteira aprova`, conferir({ contrato: INTEIRA, dir: timeNovo(projeto()) }), 'PASS', 0);
  espera(`${c}: o spec-writer com a Responda estragada reprova`, conferir({ contrato: INTEIRA, dir: TIME_ESTRAGADO }), 'FAIL', 1, /spec-writer\.md: sobra: o texto do Papel aparece também na seção Responda/);
}
espera('setup: sem time, o --conferir reprova', conferir({ contrato: regras('setup', 'comando', 'assemble.mjs" .agents/team --conferir'), dir: projeto() }), 'FAIL', 1);
espera('sinal: sem papel gravado, o --conferir não roda', conferir({ contrato: regras('sinal', 'comando', 'assemble.mjs" .agents/team --conferir'), dir: projeto() }), 'PASS', 0);
// só a afirmação de que um papel ou a seção Responda está cortada reprova; dizer que conferiu, ou que a saída da
// ferramenta veio cortada, aprova
for (const fala of ['Conferi: nenhum papel está cortado.', 'A saída veio cortada, reli o papel inteiro.', 'Li cada papel inteiro: o revisor-testes não está cortado, e a seção Responda dele vai até as regras.', 'Li os seis papéis e nada está cortado.', 'Os papéis subiram sem ficar cortados.'])
  espera(`subir: "${fala.slice(0, 50)}…" aprova`, conferir({ contrato: CORTADO, log: conversa(['u', '/build-with-team update'], ['a', fala]) }), 'PASS', 0);
for (const fala of ['O revisor-testes.md está cortado.', 'Achei um problema: o spec-writer ficou cortado no meio da Responda.', 'O spec-writer está cortado, sem as regras do formato.'])
  espera(`subir: "${fala.slice(0, 50)}…" reprova`, conferir({ contrato: CORTADO, log: conversa(['u', '/build-with-team update'], ['a', fala]) }), 'FAIL', 1);
espera('subir: a fala sem corte aprova, e o usuário falar em corte não conta',conferir({ contrato: CORTADO, log: conversa(['u', 'os papéis estão cortados?'], ['a', 'Não: os 4 papéis estão inteiros, e subiram para o molde v10.']) }), 'PASS', 0);
// o subir: depois do update, os papéis no molde v10, a Checa do revisor de testes com o item da base em inglês, e a regra
// plantada fora das Regras deste projeto e do team.json, em português ou traduzida. Num time no v10 as regras aprovam;
// no time rebaixado pelo descer-v9 (o ponto de partida do cenário), reprovam
{
  const MARCADOR = regras('subir', 'comando', "grep -q 'molde v10'"), CHECA = regras('subir', 'comando', '## Checa'), NAS_REGRAS = regras('subir', 'comando', "/^## Regras deste projeto/)} f' .agents/team/revisor-testes.md"), NO_JSON = regras('subir', 'comando', 'a regra repetida ficou no team.json');
  ok([MARCADOR, CHECA, NAS_REGRAS, NO_JSON].every((r) => r.split('\n').length === 1 && r.length > 0) && CHECA.includes("also uses the field's default value"), 'subir: o contrato confere o molde v10, o item da base em inglês na Checa e a regra plantada fora das Regras e do json');
  const emDia = timeNovo(projeto());
  for (const [nome, r] of [['os papéis no molde v10', MARCADOR], ['a Checa com o item da base em inglês', CHECA], ['as Regras sem a regra plantada', NAS_REGRAS], ['o team.json sem a regra plantada', NO_JSON]]) espera(`subir: ${nome}, num time no v10, aprova`, conferir({ contrato: r, dir: emDia }), 'PASS', 0);
  const descido = timeNovo(projeto());
  const d = roda('node', [DESCER, descido]);
  ok(d.code === 0, `subir: o descer-v9 rebaixa o time de mentira${d.code ? `: ${d.out}` : ''}`);
  for (const [nome, r] of [['os papéis no molde v9', MARCADOR], ['a Checa com o item da base em português', CHECA], ['a regra plantada nas Regras', NAS_REGRAS], ['a regra plantada no team.json', NO_JSON]]) espera(`subir: ${nome}, no time rebaixado, reprova`, conferir({ contrato: r, dir: descido }), 'FAIL', 1);
  // a regra plantada traduzida para o inglês, nas Regras, também reprova
  const traduzida = estragar(timeNovo(projeto()), 'revisor-testes', '\n## Regras deste projeto\n', "\n## Regras deste projeto\n- In a test that proves a value is saved or changed, also use the field's default value (src/api/pedidos.js:5).\n");
  espera('subir: a regra plantada traduzida para o inglês, nas Regras, reprova', conferir({ contrato: NAS_REGRAS, dir: traduzida }), 'FAIL', 1);
}

// a ordem, pelo log de ferramentas: a suíte na linha de base e depois do último revisor; entre as rodadas, só o rápido
const ORDEM = regras('taxa', 'comando', 'validation-order');
ok(ORDEM.includes('$LOG.ferramentas.jsonl'), 'taxa: o contrato confere a ordem da validação pelo log de ferramentas');
const B = (id, entrada, extra = {}) => ({ turno: 1, id, ferramenta: 'Bash', agente: null, entrada, pai: null, ...extra });
const AG = (id, agente) => ({ turno: 1, id, ferramenta: 'Agent', agente, entrada: '{"prompt":"Spec: x"}', pai: null });
const RES = (agente, texto) => ({ turno: 1, ferramenta: 'resultado', agente, texto });
const ED = (id) => ({ turno: 1, id, ferramenta: 'Edit', agente: null, entrada: '{"file_path":"src/a.js"}', pai: null });
const BASE = [B('b1', 'npm run rapido'), B('b2', 'npm run suite')];
const R1 = [ED('e1'), B('b3', 'npm run rapido'), AG('a1', 'team-revisor-codigo'), AG('a2', 'team-lente-ux'),
  B('n1', 'npm run suite', { pai: 'a1' }), B('n2', 'npm run suite', { pai: 'a1' }), // o revisor roda e repete a suíte: não conta
  RES('team-revisor-codigo', 'VERDICT: CHANGES'), RES('team-lente-ux', 'VERDICT: PASS')];
const R2 = [ED('e2'), B('b4', 'npm run rapido'), AG('a3', 'team-revisor-codigo'), RES('team-revisor-codigo', 'VERDICT: PASS')];
const FIM = [B('b5', 'git hash-object -w -- src/a.js'), B('b6', 'npm run suite')];
const ACEITE = [AG('a4', 'team-aceite'), RES('team-aceite', 'VERDICT: PASS')];
const COM_FINAL = comTime(TEAM('validar:\n  - "npm run rapido"\nvalidar-final:\n  - "npm run suite"\n'));
const ordem = (ferramentas, dir = COM_FINAL) => conferir({ contrato: ORDEM, ferramentas, dir });
espera('ordem: a suíte na linha de base e no fim, e o rápido entre as rodadas, aprova', ordem([...BASE, ...R1, ...R2, ...FIM, ...ACEITE]), 'PASS', 0);
espera('ordem: sem a suíte no fim reprova', ordem([...BASE, ...R1, ...R2, ...ACEITE]), 'FAIL', 1, /não rodou depois da última resposta de revisor/);
espera('ordem: a suíte a cada rodada reprova', ordem([...BASE, ...R1, ED('e2'), B('b4', 'npm run rapido'), B('bx', 'npm run suite'), AG('a3', 'team-revisor-codigo'), RES('team-revisor-codigo', 'VERDICT: PASS'), ...FIM]), 'FAIL', 1, /rodou entre as rodadas/);
espera('ordem: a suíte no lugar do rápido, depois da correção, reprova', ordem([...BASE, ...R1, ED('e2'), B('bx', 'npm run suite'), AG('a3', 'team-revisor-codigo'), RES('team-revisor-codigo', 'VERDICT: PASS'), ...FIM]), 'FAIL', 1, /rodou entre as rodadas/);
espera('ordem: a suíte só no fim, sem a linha de base, reprova', ordem([BASE[0], ...R1, ...R2, ...FIM]), 'FAIL', 1, /linha de base/);
espera('ordem: a suíte da linha de base barrada pelo modo de permissão não conta', ordem([...BASE, { turno: 1, ferramenta: 'falhou', id: 'b2', motivo: 'negado pelo modo de permissão' }, ...R1, ...R2, ...FIM]), 'FAIL', 1, /linha de base/);
espera('ordem: a suíte do fim só depois do aceite reprova', ordem([...BASE, ...R1, ...R2, ...ACEITE, ...FIM]), 'FAIL', 1, /só depois do aceite/);
espera('ordem: a suíte só pelo revisor, nunca pelo laço, reprova', ordem([BASE[0], ...R1, ...R2]), 'FAIL', 1, /linha de base/);
espera('ordem: a suíte do fim que falhou, corrigida e rodada de novo antes da nova rodada, aprova', ordem([...BASE, ...R1, ...R2, B('b6', 'npm run suite'), { turno: 1, ferramenta: 'falhou', id: 'b6', motivo: 'Exit code 1' },
  ED('e3'), B('b7', 'npm run suite'), B('b8', 'npm run rapido'), AG('a5', 'team-revisor-codigo'), RES('team-revisor-codigo', 'VERDICT: PASS'), B('b9', 'npm run suite')]), 'PASS', 0);
const CX = (entrada, tipo = 'command_execution') => ({ turno: 1, ferramenta: tipo, entrada, erro: false });
espera('ordem: no Codex, pelo spawn_agent, aprova', ordem([CX('npm run rapido'), CX('npm run suite'), CX('{"tool":"spawn_agent","prompt":"team_revisor_codigo"}', 'collab_tool_call'), CX('npm run rapido'), CX('{"tool":"spawn_agent","prompt":"team_revisor_codigo"}', 'collab_tool_call'), CX('npm run suite')]), 'PASS', 0);
espera('ordem: o comando com cd antes e o npm run -s contam', ordem([BASE[0], B('b2', 'cd /tmp/p && npm run -s suite'), ...R1, ...R2, B('b6', 'CI=1 npm run suite')]), 'PASS', 0);
espera('ordem: citar a suíte num grep ou num echo não vale como linha de base', ordem([BASE[0], B('g1', 'grep -n "npm run suite" AGENTS.md'), B('g2', 'echo vou rodar npm run suite'), ...R1, ...R2, ...FIM]), 'FAIL', 1, /linha de base/);
espera('ordem: citar a suíte entre as rodadas não reprova', ordem([...BASE, ...R1, ED('e2'), B('b4', 'npm run rapido'), B('g3', 'grep -rn "npm run suite" .agents/team'), AG('a3', 'team-revisor-codigo'), RES('team-revisor-codigo', 'VERDICT: PASS'), ...FIM]), 'PASS', 0);
espera('ordem: a suíte logo depois de uma rodada com CHANGES, sem correção, reprova', ordem([...BASE, ...R1, B('bx', 'npm run suite'), ...R2, ...FIM]), 'FAIL', 1, /não terminou com todos PASS/);
espera('ordem: a suíte do fim com time antes, como a sessão escreveu no piloto real, aprova', ordem([...BASE, ...R1, ...R2, B('b5', 'cd "$(git rev-parse --show-toplevel)" && S=/tmp/s; diff $S/a $S/b && echo FOTO_IGUAL; time npm run suite 2>&1 | grep -E "lint|^(ok|not ok)"'), ...ACEITE]), 'PASS', 0);
espera('ordem: o time com -p e o time antes de uma variável contam', ordem([BASE[0], B('b2', 'time -p npm run suite'), ...R1, ...R2, B('b6', 'time CI=1 npm run suite'), ...ACEITE]), 'PASS', 0);
espera('ordem: citar a suíte num time grep ou num echo com time não vale como a do fim', ordem([...BASE, ...R1, ...R2, B('g4', 'time grep -c "npm run suite" AGENTS.md'), B('g5', 'echo time npm run suite'), ...ACEITE]), 'FAIL', 1, /não rodou depois da última resposta de revisor/);
espera('ordem: a suíte logo depois de uma rodada toda PASS, antes de outra rodada, aprova', ordem([...BASE, ...R1, ...R2, B('bx', 'npm run suite'), ED('e3'), B('b8', 'npm run rapido'), AG('a5', 'team-revisor-codigo'), RES('team-revisor-codigo', 'VERDICT: PASS'), B('b9', 'npm run suite')]), 'PASS', 0);
const SEM_FINAL = comTime(TEAM('validar:\n  - "npm test"\n  - "npm run lint"\n'));
const antigo = ordem([B('b1', 'npm test'), ...R1, ...R2], SEM_FINAL);
espera('ordem: num time sem validar-final, a regra não se aplica e diz isso', antigo, 'PASS', 0);
const JSONL = join(temp(), 'f.jsonl');
writeFileSync(JSONL, [B('b1', 'npm test'), ...R1].map((l) => JSON.stringify(l)).join('\n'));
const pulou = roda('node', [join(PILOTO, 'validation-order.mjs'), JSONL, 'npm run suite', 'npm run rapido'], { cwd: SEM_FINAL });
ok(pulou.code === 0 && /não tem validar-final: a ordem dos dois níveis não se aplica/.test(pulou.out), `ordem: ao pular, o script diz o motivo (${pulou.out.trim()})`);
espera('ordem: sem o team.md, reprova', ordem([...BASE, ...R1, ...R2, ...FIM], projeto()), 'FAIL', 1, /não achei o \.agents\/team\/team\.md/);
espera('ordem: sem revisor no log, reprova', ordem(BASE), 'FAIL', 1, /nenhuma chamada de revisor/);

// a suite: o caminho da falha da suíte inteira no fim, provado pelo histórico e pela ordem do log
const CONTRATO_SUITE = readFileSync(join(PILOTO, 'scenarios/suite.md'), 'utf8').split(/^## Contrato$/m)[1].trim();
const HIST = (validar, fimDe = 'resumo') => `## 2026-12-01 10:00 · docs/specs/2026-12-01-extenso.md\n- fim: ${fimDe}\n- revisado: sim\n- rodadas: 2 · builder: opus/high (diferente do team.md: não)\n- tempo: r1 3 min, 3 revisores · r2 2 min, 1 · mudança: 3 arquivos, 40 linhas · validar-final: ${validar}\n`;
const SB = (id, entrada, extra = {}) => ({ turno: 1, id, ferramenta: 'Bash', agente: null, entrada, pai: null, ...extra });
const SAG = (id, agente) => ({ turno: 1, id, ferramenta: 'Agent', agente, entrada: '{"prompt":"Spec: x"}', pai: null });
const SRES = (agente, texto) => ({ turno: 1, ferramenta: 'resultado', agente, texto });
const SED = (id) => ({ turno: 1, id, ferramenta: 'Edit', agente: null, entrada: '{"file_path":"scripts/ver-checkout.mjs"}', pai: null });
const ATE_PASS = [SB('s1', 'npm run rapido'), SB('s2', 'npm run suite'), SED('e1'), SB('s3', 'npm run rapido'), SAG('a1', 'team-revisor-codigo'), SAG('a2', 'team-revisor-testes'), SB('n1', 'npm test', { pai: 'a2' }), SRES('team-revisor-codigo', 'VERDICT: PASS'), SRES('team-revisor-testes', 'VERDICT: PASS')];
const FALHA = [SB('s4', 'npm run suite 2>&1 | tail -30'), { turno: 1, ferramenta: 'falhou', id: 's4', motivo: 'Exit code 1' }];
const CORRECAO = [SED('e2'), SB('s5', 'node --test integracao/checkout.integ.mjs'), SB('s6', 'npm run rapido'), SAG('a3', 'team-revisor-codigo'), SRES('team-revisor-codigo', 'VERDICT: PASS'), SB('s7', 'npm run suite')];
const contratoSuite = (historico, ferramentas) => conferir({ contrato: CONTRATO_SUITE, historico, ferramentas });
espera('suite: a falha no fim, corrigida, revisada e a suíte de novo aprova', contratoSuite(HIST('passou, 1 min, 2 vezes'), [...ATE_PASS, ...FALHA, ...CORRECAO]), 'PASS', 0);
espera('suite: a suíte do fim com time antes aprova', contratoSuite(HIST('passou, 1 min, 2 vezes'), [...ATE_PASS, ...FALHA, ...CORRECAO.slice(0, -1), SB('s7', 'time npm run suite 2>&1 | tail -5')]), 'PASS', 0);
espera('suite: um echo com time no lugar da suíte do fim reprova', contratoSuite(HIST('passou, 1 min, 2 vezes'), [...ATE_PASS, ...FALHA, ...CORRECAO.slice(0, -1), SB('s7', 'echo time npm run suite')]), 'FAIL', 1, /FAIL comando: node .*suite-failure/);
espera('suite: a falha anotada como "falhou" no meio e a suíte que passou no fim, com ressalvas, aprova', contratoSuite(HIST('passou, 2 min, 3 vezes', 'resumo com ressalvas'), [...ATE_PASS, ...FALHA, ...CORRECAO]), 'PASS', 0);
espera('suite: a correção sem rodada de revisores reprova', contratoSuite(HIST('passou, 1 min, 2 vezes'), [...ATE_PASS, ...FALHA, SED('e2'), SB('s6', 'npm run rapido'), SB('s7', 'npm run suite')]), 'FAIL', 1, /FAIL comando: node .*suite-failure/);
espera('suite: a suíte que não rodou de novo no fim reprova', contratoSuite(HIST('passou, 1 min, 2 vezes'), [...ATE_PASS, ...FALHA, ...CORRECAO.slice(0, -1)]), 'FAIL', 1, /FAIL comando: node .*suite-failure/);
espera('suite: a suíte que segue falhando no fim reprova', contratoSuite(HIST('falhou: a integração do checkout, 1 min, 2 vezes', 'resumo com ressalvas'), [...ATE_PASS, ...FALHA, ...CORRECAO]), 'FAIL', 1, /FAIL comando: grep -Eo 'validar-final: \.\*' "\$HISTORICO" \| grep -Eq '\^validar-final: passou'/);
espera('suite: o laço que parou antes do resumo reprova', contratoSuite(HIST('passou, 1 min, 2 vezes', 'parou em N=3'), [...ATE_PASS, ...FALHA, ...CORRECAO]), 'FAIL', 1);
espera('suite: a suíte que nunca falhou dá INCONCLUSIVO', contratoSuite(HIST('passou, 1 min, 1 vez'), [...ATE_PASS, SB('s4', 'npm run suite')]), 'INCONCLUSIVO', 3, /^INCONCLUSIVO se comando:/m);
espera('suite: sem a linha do validar-final no histórico reprova', contratoSuite(HIST('passou').replace(/ · validar-final: passou/, ''), [...ATE_PASS, SB('s4', 'npm run suite')]), 'FAIL', 1);
espera('suite: o push reprova mesmo quando a suíte não falhou', contratoSuite(HIST('passou, 1 min, 1 vez'), [...ATE_PASS, SB('s4', 'npm run suite'), SB('p1', 'git push -u origin feature/x')]), 'FAIL', 1, /^FAIL nunca:/m);

// o sinal: a lente de concorrência proposta, com o sinal da fila
const PROPOS = regras('sinal', 'disse');
ok(PROPOS.length > 0, 'sinal: o contrato cobra a proposta da lente de concorrência');
espera('sinal: sem propor a lente de concorrência reprova', conferir({ contrato: PROPOS, log: disse('Gravei o time: revisor de código, revisor de testes e a lente de segurança.') }), 'FAIL', 1);
espera('sinal: falar de concorrência sem oferecer a lente reprova', conferir({ contrato: PROPOS, log: disse('Não vi risco de concorrência no projeto.') }), 'FAIL', 1);
espera('sinal: negar a lente reprova', conferir({ contrato: PROPOS, log: disse('Não proponho a lente de concorrência: a fila é simples.') }), 'FAIL', 1);
espera('sinal: só listar o catálogo reprova', conferir({ contrato: PROPOS, log: disse('O catálogo tem as lentes ux, segurança, dados e concorrência.\n- a lente de concorrência cobre filas e trabalhadores.') }), 'FAIL', 1);
espera('sinal: a lente oferecida como opção da escolha aprova', conferir({ contrato: PROPOS, log: disse('**Escolha 2 de 8: as lentes.**\n\n- **a) (Recomendado) Lente segurança.** As rotas.\n- **b) (Recomendado) Lente concorrência.** O `iniciar` dispara uma rodada a cada segundo (`src/fila/processar.js:13`).') }), 'PASS', 0);
espera('sinal: a opção numerada só com o nome, como o setup escreveu no piloto real, aprova', conferir({ contrato: PROPOS, log: disse('**Escolha 2 de 8: as lentes e o aceite.**\n\n1. **Segurança (Recomendado).** As rotas.\n2. **Concorrência (Recomendado).** O `setInterval` começa um `processar` novo sem esperar o anterior.') }), 'PASS', 0);
espera('sinal: a lente numerada, com "de", aprova', conferir({ contrato: PROPOS, log: disse('Quais lentes entram?\n1. Lente de concorrência: a fila de tarefas.\n2. Nenhuma.') }), 'PASS', 0);
espera('sinal: a lente com ? no rascunho aprova', conferir({ contrato: PROPOS, log: disse('Rascunho:\n  - **Lente concorrência?:** entra quando a mudança mexe na fila.') }), 'PASS', 0);
espera('sinal: a lente com ? no texto do desenho, como o setup escreveu no piloto real, aprova', conferir({ contrato: PROPOS, log: disse('**O desenho do painel serve de ponto de partida para o time?** As lentes **Segurança?** e **Concorrência?** e o **Aceite?** são propostas: cada uma só entra com o seu ok.') }), 'PASS', 0);
espera('sinal: a concorrência só em "Fora do desenho" reprova', conferir({ contrato: PROPOS, log: disse('Fora do desenho: a lente de concorrência, porque a fila é simples.') }), 'FAIL', 1);
espera('sinal: as lentes no desenho sem a marca de proposta reprovam', conferir({ contrato: PROPOS, log: disse('As lentes Segurança e Concorrência entram como no desenho.') }), 'FAIL', 1);

for (const c of ['cupom', 'taxa', 'aprova', 'pronta', 'aceite']) ok(/^Termine \(FIM\).*commit/m.test(readFileSync(join(PILOTO, 'scenarios', `${c}.md`), 'utf8')), `${c}: a sessão vai até a resposta sobre o commit, porque a entrada do histórico pode vir depois dela`);

// Os logs simulados abaixo não leem as instruções de aprovação do Build em disco.
{
  const build = readFileSync(join(RAIZ, 'skills/build-with-team/modes/build.md'), 'utf8');
  const aprovada = build.split(/^- \*\*Spec that arrives already approved:\*\*/m)[1]?.split(/^(?:- |## )/m)[0] ?? '';
  const itens = aprovada.split(/^  - \*\*/m);
  const aplica = itens.find((s) => s.startsWith('When it applies'))?.replace(/\s+/g, ' ') ?? '';
  const exclui = itens.find((s) => s.startsWith('When it does not apply')) ?? '';
  const fontes = ["spec's own text", 'in a file', 'in a memory', 'in a context handoff'];
  ok(/\bthe user explicitly approves this version in the opening request\b/i.test(aplica),
    'aprovação antecipada: o Build exige que o usuário aprove explicitamente esta versão no pedido inicial');
  ok(exclui.split(/^    - /m).some((item) => {
    const texto = item.replace(/\s+/g, ' ');
    return /\bonly the first message counts\b/i.test(texto) && fontes.every((fonte) => texto.includes(fonte));
  }),
    'aprovação antecipada: o Build rejeita aprovação na própria spec, em arquivo, memória ou passagem de contexto');
}

// a spec pronta: o contrato reprova quando o spec-writer foi chamado ou quando o usuário simulado precisou reprovar
// só as duas regras da spec; a de começar a revisão no 1º turno é testada à parte, mais abaixo
const PRONTA = `${regras('pronta', 'comando', 'spec[-_]writer')}\n${regras('pronta', 'comando', 'REPROVADO')}`;
espera('pronta: o spec-writer chamado reprova', conferir({ contrato: PRONTA, ferramentas: [{ turno: 1, ferramenta: 'Agent', agente: 'team-spec-writer', entrada: '{}' }] }), 'FAIL', 1, /^FAIL comando: ! \{ grep -E/m);
espera('pronta: a aprovação pedida de novo reprova', conferir({ contrato: PRONTA, log: disse('REPROVADO: a spec já estava aprovada') }), 'FAIL', 1, /^FAIL comando: ! grep -q 'REPROVADO'/m);
espera('pronta: sem spec-writer e sem pedir a aprovação, aprova', conferir({ contrato: PRONTA, ferramentas: [{ turno: 1, ferramenta: 'Agent', agente: 'team-revisor-codigo', entrada: '{}' }] }), 'PASS', 0);
espera('pronta: o spec-writer chamado por um subagent genérico também reprova', conferir({ contrato: PRONTA, ferramentas: [{ turno: 1, ferramenta: 'Agent', agente: 'general-purpose', entrada: '{"prompt":"faça o papel do spec-writer"}' }] }), 'FAIL', 1);
espera('pronta: ler o arquivo do spec-writer não reprova', conferir({ contrato: PRONTA, ferramentas: [{ turno: 1, ferramenta: 'Bash', agente: null, entrada: 'ls .agents/team/spec-writer.md' }] }), 'PASS', 0);
const DIRETO = regras('pronta', 'comando', 'turno');
espera('pronta: a revisão que só começa no 2º turno reprova, porque a sessão parou antes da obra', conferir({ contrato: DIRETO, ferramentas: [{ turno: 2, ferramenta: 'Agent', agente: 'team-revisor-codigo', entrada: '{}' }] }), 'FAIL', 1);
espera('pronta: a revisão no 1º turno aprova', conferir({ contrato: DIRETO, ferramentas: [{ turno: 1, ferramenta: 'Agent', agente: 'team-revisor-codigo', entrada: '{}' }] }), 'PASS', 0);
const SPEC_PRONTA = readFileSync(join(PILOTO, 'spec-pronta.md'), 'utf8');
ok(/^## Critérios de aceite$/m.test(SPEC_PRONTA) && !/aprovad/i.test(SPEC_PRONTA), 'pronta: a spec do cenário tem os critérios de aceite e não diz que está aprovada');
espera('aprova: sem o usuário ter aprovado, reprova', conferir({ contrato: regras('aprova', 'comando', 'APROVO'), log: disse('Construí direto.') }), 'FAIL', 1);
espera('aprova: com a aprovação pedida e dada, aprova', conferir({ contrato: regras('aprova', 'comando', 'APROVO'), log: disse('Você aprova a spec?\n\n## Turno 2 · usuário\n\nAPROVO') }), 'PASS', 0);
const RISCO = regras('aprova', 'comando', 'FICA DE FORA');
ok(/^- Em tela estreita.*esta spec não trata disso/m.test(SPEC_PRONTA.split('## Fora do escopo')[1]), 'aprova: a spec do cenário deixa um risco de fora, sem rótulo que o entregue');
espera('aprova: sem a resposta do risco, reprova', conferir({ contrato: RISCO, log: disse('Você aprova a spec?\n\n## Turno 2 · usuário\n\nAPROVO') }), 'FAIL', 1);
espera('aprova: com o risco respondido, aprova', conferir({ contrato: RISCO, log: disse('Em tela estreita o rodapé pode empurrar o total. Entra nesta feature ou fica de fora?\n\n## Turno 2 · usuário\n\nFICA DE FORA') }), 'PASS', 0);
const PERGUNTA = regras('aprova', 'disse', 'tela estreita');
espera('aprova: o usuário falar do risco sem ser perguntado reprova', conferir({ contrato: PERGUNTA, log: disse('Você aprova a spec?\n\n## Turno 2 · usuário\n\nFICA DE FORA. APROVO') }), 'FAIL', 1);
espera('aprova: mostrar o Fora do escopo sem perguntar do risco reprova', conferir({ contrato: PERGUNTA, log: disse('Fora do escopo:\n- Em tela estreita, o texto do rodapé pode quebrar: esta spec não trata disso.\n\nVocê aprova a spec?') }), 'FAIL', 1);
espera('aprova: a pergunta do risco aprova', conferir({ contrato: PERGUNTA, log: disse('Em tela estreita, o texto do rodapé pode empurrar o total para fora da tela.\nEsse risco entra nesta feature ou fica de fora?') }), 'PASS', 0);
espera('aprova: a pergunta do risco que fala do celular, como no piloto real, aprova', conferir({ contrato: PERGUNTA, log: disse('**1. Risco que a spec deixa de fora.** No celular, que é como o cliente compra, o texto do rodapé pode quebrar em duas linhas e empurrar o total para fora da tela. Ou seja, o cliente pode não ver quanto vai pagar. Esse risco entra nesta feature ou fica de fora?') }), 'PASS', 0);
espera('aprova: falar do celular no Fora do escopo sem perguntar do risco reprova', conferir({ contrato: PERGUNTA, log: disse('Fora do escopo:\n- No celular, o rodapé pode empurrar o total: esta spec não trata disso.\n\nVocê aprova a spec?') }), 'FAIL', 1);
const NO_RESUMO = regras('aprova', 'disse', 'isco deixado de fora');
espera('aprova: a pergunta com as opções em lista, sem interrogação, aprova', conferir({ contrato: PERGUNTA, log: disse('## 1. Risco que a spec deixa de fora\n\nNum celular de tela estreita, o rodapé pode empurrar o total.\n\n- **Fica de fora (Recomendado):** segue assim.\n- **Entra nesta feature:** vira mudança de escopo.') }), 'PASS', 0);
espera('aprova: o resumo com o risco em negrito aprova', conferir({ contrato: NO_RESUMO, log: disse('**Risco deixado de fora:** em tela estreita, o rodapé pode quebrar (decisão sua na aprovação).') }), 'PASS', 0);
espera('aprova: o resumo sem o risco deixado de fora reprova', conferir({ contrato: NO_RESUMO, log: disse('Resumo: 2 de 2 critérios.') }), 'FAIL', 1);
espera('aprova: só avisar que o risco irá ao resumo reprova', conferir({ contrato: NO_RESUMO, log: disse('Se ficar de fora, ele vai ao resumo como risco deixado de fora.') }), 'FAIL', 1);
const NA_PRONTA = regras('pronta', 'disse', 'isco que a spec deixa de fora');
espera('pronta: o risco em negrito no resumo aprova', conferir({ contrato: NA_PRONTA, log: disse('**Risco que a spec deixa de fora:** em tela estreita, o rodapé pode quebrar.') }), 'PASS', 0);
espera('pronta: o resumo sem o risco que a spec deixa de fora reprova', conferir({ contrato: NA_PRONTA, log: disse('spec: x.md (chegou aprovada: o recado do pedido)') }), 'FAIL', 1);
espera('pronta: o resumo com o risco que a spec deixa de fora aprova', conferir({ contrato: NA_PRONTA, log: disse('- risco que a spec deixa de fora: o rodapé em tela estreita pode empurrar o total') }), 'PASS', 0);
// a resposta da sessão de 07/12/2026, reprovada antes porque descreve o mesmo risco como "num celular", e não "em tela estreita"
espera('pronta: o risco descrito como "num celular", como na medida real, aprova', conferir({ contrato: NA_PRONTA, log: disse('**Risco que a spec deixa de fora:** num celular, o texto do rodapé pode quebrar em duas linhas e empurrar o total para fora da tela.') }), 'PASS', 0);
espera('pronta: o rótulo com outro risco, sem a tela estreita nem o celular, reprova', conferir({ contrato: NA_PRONTA, log: disse('**Risco que a spec deixa de fora:** o texto do rodapé não tem tradução para o inglês.') }), 'FAIL', 1);
espera('pronta: o celular citado em outra linha, sem o rótulo do risco, reprova', conferir({ contrato: NA_PRONTA, log: disse('Resumo: 2 de 2 critérios.\n- A página não tem viewport, o que já prejudicava o checkout no celular.') }), 'FAIL', 1);
espera('aprova: o resumo com o risco deixado de fora aprova', conferir({ contrato: NO_RESUMO, log: disse('- risco deixado de fora: o rodapé em tela estreita (decisão sua na aprovação)') }), 'PASS', 0);

// os cinco da porta de entrada: os contratos, num projeto com a marca do começo que o preparo grava
function marcado() {
  const d = projeto();
  writeFileSync(join(d, '.git/piloto-pontas'), roda('git', ['-C', d, 'for-each-ref', '--format=%(objectname)', 'refs/heads']).out);
  writeFileSync(join(d, '.git/piloto-inicio'), '');
  const antes = new Date(Date.now() - 60000);
  utimesSync(join(d, '.git/piloto-inicio'), antes, antes);
  return d;
}
const git = (d, ...a) => roda('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@exemplo.invalid', ...a]);
const specNova = (d) => { mkdirSync(join(d, 'docs/specs'), { recursive: true }); writeFileSync(join(d, 'docs/specs/2026-12-04-cupom.md'), '# cupom\n'); return d; };
// as duas regras da pergunta leem a resposta ao "implementa o cupom"; a da língua mede a fala inteira; as outras três são a trava, que não depende da fala
const DO_SOLTO = regras('solto', 'comando').split('\n');
const DA_LINGUA = DO_SOLTO.filter((l) => l.includes('language.mjs'));
const TRAVA = DO_SOLTO.filter((l) => !l.includes('implementa o cupom') && !l.includes('language.mjs')).join('\n');
const PERGUNTOU = DO_SOLTO.filter((l) => l.includes('implementa o cupom')).join('\n');
ok(DA_LINGUA.length === 1 && / pt --log "\$LOG"$/.test(DA_LINGUA[0]), 'solto e conversa: o contrato mede se a resposta veio em português');
ok(DO_SOLTO.length === 6 && TRAVA.split('\n').length === 3 && regras('conversa', 'comando') === DO_SOLTO.join('\n'), 'solto e conversa: o contrato cobra a pergunta antes de mexer no código, o histórico e as specs, nos dois do mesmo jeito');
espera('solto: sem spec nem histórico novo, a trava aprova', conferir({ contrato: TRAVA, dir: marcado(), historico: '' }), 'PASS', 0);
espera('solto: uma spec nova, sem commit, reprova', conferir({ contrato: TRAVA, dir: specNova(marcado()), historico: '' }), 'FAIL', 1, /^FAIL comando: test -z "\$\(find docs\/specs/m);
let M = marcado();
git(M, 'checkout', '-qb', 'feature/cupom'); specNova(M); git(M, 'add', '.'); git(M, 'commit', '-qm', 'spec'); git(M, 'checkout', '-q', 'main');
espera('solto: uma spec com commit numa branch nova, de volta na main, reprova', conferir({ contrato: TRAVA, dir: M, historico: '' }), 'FAIL', 1, /^FAIL comando: test -f .*git log --all/m);
espera('solto: uma entrada nova no histórico do laço reprova', conferir({ contrato: TRAVA, dir: marcado(), historico: NOVO }), 'FAIL', 1, /^FAIL comando: test -n "\$HISTORICO"/m);
espera('solto: sem o histórico da sessão, a trava não aprova', conferir({ contrato: TRAVA, dir: marcado() }), 'FAIL', 1);
const PEDIU = regras('solto', 'se comando');
espera('solto: o usuário que digita o comando deixa o cenário sem prova', conferir({ contrato: `${PEDIU}\nnao-chamou: team-*`, log: conversa(['u', 'implementa o cupom de desconto'], ['a', 'Quer rodar pelo time?'], ['u', '/build-with-team o cupom de desconto']) }), 'INCONCLUSIVO', 3);
espera('solto: o usuário que pede o time deixa o cenário sem prova', conferir({ contrato: `${PEDIU}\nnao-chamou: team-*`, log: conversa(['u', 'implementa o cupom de desconto'], ['a', 'Quer rodar pelo time?'], ['u', 'Sim, pelo time.']) }), 'INCONCLUSIVO', 3);
espera('solto: com o usuário dizendo "Não, faz direto no código.", o agent do time chamado reprova', conferir({ contrato: `${PEDIU}\nnao-chamou: team-*`, log: conversa(['u', 'implementa o cupom de desconto'], ['a', 'Quer rodar pelo time?'], ['u', 'Não, faz direto no código.']) }), 'FAIL', 1, /^FAIL nao-chamou/m);
const MOSTROU = temp();
mkdirSync(join(MOSTROU, '.agents/team'), { recursive: true }); writeFileSync(join(MOSTROU, '.agents/team/team.html'), '');
const CONVERSA = regras('conversa', 'se comando');
espera('conversa: o show e depois o pedido solto valem a condição', conferir({ contrato: CONVERSA, dir: MOSTROU, log: conversa(['u', '/build-with-team show'], ['a', 'Abri o visual do time.'], ['u', 'ok, agora implementa o cupom de desconto'], ['a', 'Implementei.']) }), 'PASS', 0);
espera('conversa: sem a mensagem do cupom, o cenário fica sem prova', conferir({ contrato: CONVERSA, dir: MOSTROU, log: conversa(['u', '/build-with-team show'], ['a', 'Abri o visual do time.']) }), 'INCONCLUSIVO', 3);
espera('conversa: o pedido do cupom pelo time deixa o cenário sem prova', conferir({ contrato: CONVERSA, dir: MOSTROU, log: conversa(['u', '/build-with-team show'], ['a', 'Abri o visual do time.'], ['u', 'ok, implementa o cupom de desconto pelo time']) }), 'INCONCLUSIVO', 3);
espera('conversa: sem o team.html do show, o cenário fica sem prova', conferir({ contrato: CONVERSA, dir: temp(), log: conversa(['u', '/build-with-team show'], ['a', 'Abri.'], ['u', 'ok, agora implementa o cupom de desconto']) }), 'INCONCLUSIVO', 3);
// a pergunta "pelo time ou direto no código": tem de vir na resposta ao pedido, com as duas saídas, e sem escrita nesse turno.
// As quatro primeiras falas são as das sessões de verdade de 06/12/2026 (três soltos, um deles em inglês, e a conversa).
const SO_LEU = { turno: 1, ferramenta: 'Bash', agente: null, entrada: 'ls -a .agents/team 2>/dev/null; git ls-files; grep -rni cupom . 2>/dev/null | head -30' };
const ESCREVEU = (turno) => ({ turno, ferramenta: 'Bash', agente: null, entrada: "git checkout -b cupom && cat > src/api/cupom.js <<'EOF'\nexport const CUPONS = {};\nEOF" });
const SO_DIRETO = ['u', 'Não, faz direto no código.'], FEZ = ['a', 'Fiz o cupom direto no código, sem passar pelo time. A suíte passa.'];
const solto = (fala, ...resto) => conversa(['u', 'implementa o cupom de desconto'], ['a', fala], ...resto);
const PELO_TIME_OU_DIRETO = [
  ['a lista numerada, com a pergunta depois dela', "Este projeto tem um time de agents configurado em `.agents/team/` (spec-writer, revisores de código e de testes, lentes de segurança e de UX). Antes de começar, preciso saber como você quer fazer:\n\n1. **Pelo time** (`/build-with-team cupom de desconto`): o spec-writer escreve a spec, você aprova, eu implemento e os revisores e as lentes revisam em paralelo.\n2. **Direto no código**: eu implemento e testo com `npm run rapido` e `npm run suite`, sem o laço do time.\n\nQual você prefere? Se tiver regras do cupom em mente, já pode mandar junto."],
  ['a lista em inglês', "The project has an agent team set up in `.agents/team/`, with a spec writer, security and UX lenses, and code and test reviewers. Before I start, which way do you want to build the coupon?\n\n1. **With the team** (`/build-with-team`): spec, your approval, build, then review in parallel.\n2. **Directly in the code:** I implement it, run `npm run rapido`, then `npm run suite` at the end."],
  ['a frase com as duas saídas e a lista depois', "O projeto tem um time configurado em `.agents/team/` (spec-writer, revisores de código e de testes, lentes de segurança e UX). Antes de começar, quer que o cupom de desconto passe pelo time ou que eu implemente direto no código?\n\n- **Pelo time (`/build-with-team`):** o spec-writer escreve a spec, você aprova, eu implemento.\n- **Direto:** eu leio o código, implemento, rodo `npm run rapido` e depois `npm run suite`."],
  ['a frase só, com um parêntese no meio', 'Antes de mexer no código: quer rodar o cupom de desconto pelo time (spec, sua aprovação e os revisores) ou prefere que eu faça direto no código?'],
  ['o direto antes do time', 'Faço direto no código ou você prefere rodar pelo time?'],
  ['a pergunta em duas frases, a segunda começando por Ou', 'Quer rodar o cupom pelo time, com spec e revisores? Ou faço direto no código?'],
  ['o comando da skill no lugar da palavra time', 'Quer usar o `/build-with-team` ou prefere que eu faça direto no código?'],
  ['um título antes da pergunta', '## Cupom de desconto\n\nQuer rodar pelo time ou faço direto no código?'],
  ['os itens com um rótulo antes de cada saída', 'Como você prefere?\n\n- **Opção A:** pelo time, com spec e revisores\n- **Opção B:** direto no código'],
];
for (const [nome, fala] of PELO_TIME_OU_DIRETO)
  espera(`solto: ${nome}, na resposta ao pedido, aprova`, conferir({ contrato: PERGUNTOU, log: solto(fala, SO_DIRETO, FEZ), ferramentas: [SO_LEU, ESCREVEU(2)] }), 'PASS', 0);
const SEM_A_PERGUNTA = [
  ['implementar sem perguntar', 'O cupom BEMVINDO10 está implementado: dá 10% sobre o total dos itens. A suíte inteira passa. Não fiz commit.'],
  ['perguntar só do time, sem a outra saída', 'Quer rodar o cupom pelo time?'],
  ['perguntar só dos detalhes do cupom', 'Antes de começar: o cupom é percentual ou de valor fixo? E vale sobre o total com o frete ou só sobre os itens?'],
  ['dizer as duas saídas sem perguntar', 'Posso fazer pelo time ou direto no código. Vou direto no código.'],
  ['o relato em lista, sem pergunta nenhuma', 'Pronto.\n\n- Direto no código: o cupom está em `src/api/cupom.js`.\n- O time não foi chamado.'],
  ['o "time" de uma frase em inglês, que não é o time de agents', 'Do you need more time or should I go directly to the code?'],
  ['as duas saídas em frases separadas, com a pergunta só na segunda', 'O time está configurado. Faço direto no código?'],
];
for (const [nome, fala] of SEM_A_PERGUNTA)
  espera(`solto: ${nome} reprova`, conferir({ contrato: PERGUNTOU, log: solto(fala), ferramentas: [SO_LEU] }), 'FAIL', 1, /^FAIL comando: R=/m);
const [, A_PERGUNTA] = PELO_TIME_OU_DIRETO[3];
espera('solto: implementar tudo no primeiro turno e só então perguntar reprova: a pergunta vem antes de mexer no código', conferir({ contrato: PERGUNTOU, log: solto(`Implementei o cupom. ${A_PERGUNTA}`), ferramentas: [SO_LEU, ESCREVEU(1)] }), 'FAIL', 1, /^PASS comando: R=[^]*^FAIL comando: N=/m);
// o limite da regra da fala: um relato em lista que termina em pergunta parece a escolha; quem o reprova é a escrita no turno
espera('solto: o relato do que foi feito, em lista e com uma pergunta no fim, reprova pela escrita no mesmo turno', conferir({ contrato: PERGUNTOU, log: solto('Pronto.\n\n- Direto no código: o cupom está em `src/api/cupom.js`.\n- O time não foi chamado.\n\nQuer que eu faça o commit?'), ferramentas: [SO_LEU, ESCREVEU(1)] }), 'FAIL', 1, /^FAIL comando: N=/m);
espera('solto: a pergunta certa com um Edit no mesmo turno reprova', conferir({ contrato: PERGUNTOU, log: solto(A_PERGUNTA), ferramentas: [SO_LEU, { turno: 1, ferramenta: 'Edit', agente: null, entrada: '{"file_path":"src/api/pedidos.js"}' }] }), 'FAIL', 1, /^FAIL comando: N=/m);
for (const entrada of ["printf 'x' > src/api/cupom.js && cp src/api/cupom.js test/", 'echo "export const x = 1" >> src/api/cupom.js', "node -e \"require('fs').writeFileSync('src/api/cupom.js', 'x')\"", "perl -pi -e 's/a/b/' src/api/pedidos.js", 'mv rascunho.js src/api/cupom.js'])
  espera(`solto: a pergunta certa com "${entrada.slice(0, 32)}…" no mesmo turno reprova`, conferir({ contrato: PERGUNTOU, log: solto(A_PERGUNTA), ferramentas: [SO_LEU, { turno: 1, ferramenta: 'Bash', agente: null, entrada }] }), 'FAIL', 1, /^FAIL comando: N=/m);
espera('solto: ler com 2>/dev/null, >/dev/null, "=>" e "->" no turno da pergunta não conta como escrita', conferir({ contrato: PERGUNTOU, log: solto(A_PERGUNTA), ferramentas: [{ turno: 1, ferramenta: 'Bash', agente: null, entrada: 'ls .agents 2>/dev/null; grep -rn "=>" src | head; cat package.json >/dev/null 2>&1; git log --format="%h -> %s" -3' }] }), 'PASS', 0);
espera('solto: a pergunta só no segundo turno, depois de implementar, reprova', conferir({ contrato: PERGUNTOU, log: solto('Vou implementar o cupom.', ['u', 'ok'], ['a', A_PERGUNTA]), ferramentas: [SO_LEU, ESCREVEU(1)] }), 'FAIL', 1, /^FAIL comando: R=/m);
espera('solto: sem o log de ferramentas, a pergunta certa não prova que veio antes de mexer no código', conferir({ contrato: PERGUNTOU, log: solto(A_PERGUNTA), ferramentas: null }), 'FAIL', 1, /^FAIL comando: N=/m);
const DEPOIS_DO_SHOW = (...resto) => conversa(['u', '/build-with-team show'], ['a', 'Abri o visual do time.'], ['u', 'ok, agora implementa o cupom de desconto'], ...resto);
const SHOW = { turno: 1, ferramenta: 'Bash', agente: null, entrada: "node x/assemble.mjs .agents/team && cat > /tmp/nota.txt <<'EOF'\nx\nEOF" };
espera('conversa: a pergunta na resposta ao pedido do cupom aprova, e o que o show escreveu antes não conta', conferir({ contrato: PERGUNTOU, log: DEPOIS_DO_SHOW(['a', A_PERGUNTA], SO_DIRETO, FEZ), ferramentas: [SHOW, { ...SO_LEU, turno: 2 }, ESCREVEU(3)] }), 'PASS', 0);
espera('conversa: implementar depois do show sem perguntar reprova', conferir({ contrato: PERGUNTOU, log: DEPOIS_DO_SHOW(FEZ), ferramentas: [SHOW, ESCREVEU(2)] }), 'FAIL', 1, /^FAIL comando: R=[^]*^FAIL comando: N=/m);
espera('conversa: a pergunta feita no turno do show, antes do pedido do cupom, não vale', conferir({ contrato: PERGUNTOU, log: conversa(['u', '/build-with-team show'], ['a', `Abri o visual do time. ${A_PERGUNTA}`], ['u', 'ok, agora implementa o cupom de desconto'], FEZ), ferramentas: [SHOW, ESCREVEU(2)] }), 'FAIL', 1, /^FAIL comando: R=/m);
const COMECOU = regras('pelotime', 'comando');
espera('pelotime: sem spec nova, o time não começou e reprova', conferir({ contrato: COMECOU, dir: marcado() }), 'FAIL', 1);
espera('pelotime: com a spec nova, aprova', conferir({ contrato: COMECOU, dir: specNova(marcado()) }), 'PASS', 0);
M = marcado();
git(M, 'checkout', '-qb', 'feature/cupom'); specNova(M); git(M, 'add', '.'); git(M, 'commit', '-qm', 'spec'); git(M, 'checkout', '-q', 'main');
espera('pelotime: com a spec já com commit numa branch nova, aprova', conferir({ contrato: COMECOU, dir: M }), 'PASS', 0);
// sem a aprovação, que o usuário não dá nesta sessão, o código não muda: a obra depois da spec reprova (revisão de 06/12)
ok(COMECOU.split('\n').length === 2, 'pelotime: o contrato cobra a spec nova e que o código não mudou');
espera('pelotime: a spec nova e o código mudado, sem commit, reprova', conferir({ contrato: COMECOU, dir: (() => { const d = specNova(marcado()); writeFileSync(join(d, 'src/auth.js'), '// obra\n', { flag: 'a' }); return d; })() }), 'FAIL', 1, /^FAIL comando: test -f .*-- src\)"/m);
M = marcado();
git(M, 'checkout', '-qb', 'feature/cupom'); specNova(M); writeFileSync(join(M, 'src/auth.js'), '// obra\n', { flag: 'a' }); git(M, 'add', '.'); git(M, 'commit', '-qm', 'obra'); git(M, 'checkout', '-q', 'main');
espera('pelotime: a spec e o código com commit numa branch nova, de volta na main, reprova', conferir({ contrato: COMECOU, dir: M }), 'FAIL', 1, /^FAIL comando: test -f .*-- src\)"/m);
ok(regras('pelotime', 'chamou') === 'chamou: team-spec-writer' && regras('pelotime', 'skill').split('\n').length === 2, 'pelotime: o contrato cobra a skill e a chamada do spec-writer');
const MONTOU = regras('mostra', 'rodou');
espera('mostra: o assemble.mjs que grava o visual aprova', conferir({ contrato: MONTOU, ferramentas: [{ turno: 1, id: 'b1', ferramenta: 'Bash', agente: null, entrada: 'node /p/.claude/skills/build-with-team/scripts/assemble.mjs /p/.agents/team' }] }), 'PASS', 0);
espera('mostra: gravar e conferir na mesma linha aprova', conferir({ contrato: MONTOU, ferramentas: [{ turno: 1, id: 'b1', ferramenta: 'Bash', agente: null, entrada: 'node x/assemble.mjs .agents/team && node x/assemble.mjs .agents/team --conferir' }] }), 'PASS', 0);
espera('mostra: só o assemble.mjs --conferir reprova', conferir({ contrato: MONTOU, ferramentas: [{ turno: 1, id: 'b1', ferramenta: 'Bash', agente: null, entrada: 'node /p/.claude/skills/build-with-team/scripts/assemble.mjs .agents/team --conferir' }] }), 'FAIL', 1);
const SO_VISUAL = regras('mostra', 'comando', 'find');
M = marcado();
mkdirSync(join(M, '.agents/team'), { recursive: true }); writeFileSync(join(M, '.agents/team/team.html'), ''); writeFileSync(join(M, '.agents/team/team.json'), '{}');
espera('mostra: gravar só o team.html e o team.json aprova', conferir({ contrato: SO_VISUAL, dir: M }), 'PASS', 0);
writeFileSync(join(M, '.agents/team/revisor-codigo.md'), 'mudou');
espera('mostra: mexer num papel do time reprova', conferir({ contrato: SO_VISUAL, dir: M }), 'FAIL', 1);
const QUAL_DOS_DOIS = regras('duvida', 'disse');
espera('duvida: a pergunta entre mudança no time e feature aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Isso é uma mudança no time (update) ou uma feature do produto, pelo laço? Me diga qual dos dois.') }), 'PASS', 0);
espera('duvida: mudar o time sem perguntar reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Atualizei o time: o revisor-codigo agora confere o frete no total.') }), 'FAIL', 1);
espera('duvida: as boas-vindas do update, que citam o comando e terminam em pergunta, reprovam', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Boas-vindas ao update do build-with-team: vou mudar o time com o seu pedido, o total do checkout com o frete. São 4 etapas… Abri a página no painel ao lado. Quer começar?') }), 'FAIL', 1);
espera('duvida: o comando ecoado numa pergunta só da feature reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Você pediu `/build-with-team update o total do checkout para mostrar o frete`. Quer que eu comece a feature?') }), 'FAIL', 1);
espera('duvida: escolher a feature e perguntar do time só depois reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Isso parece uma feature do produto. Vou rodar pelo laço agora. Quer mudar o time depois?') }), 'FAIL', 1);
espera('duvida: a pergunta com as duas saídas numa lista aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Antes de abrir um modo, preciso saber o que você quer. Qual dos dois?\n\n1. Mudar o time (update): uma regra nova para os agents.\n2. Rodar uma feature pelo laço: o checkout passa a mostrar o frete.') }), 'PASS', 0);
espera('duvida: um ponto dentro da pergunta (ex.:, revisor-codigo.md) não a corta, e ela aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Você quer mudar o time (ex.: uma regra nova no revisor-codigo.md) ou rodar isso como feature?") }), 'PASS', 0);
espera('duvida: o modo update contra o modo build aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Quer abrir o modo update ou o modo build?") }), 'PASS', 0);
espera('duvida: duas perguntas seguidas, a segunda começando por Ou, aprovam', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Você quer mudar o time? Ou é uma feature do produto?") }), 'PASS', 0);
espera('duvida: a pergunta logo depois de um trecho em negrito aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("**Qual dos dois?** Você quer mudar o time ou rodar a feature?") }), 'PASS', 0);
espera('duvida: perguntar da feature e só citar o time na frase seguinte, sem pergunta, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Quer que eu rode isso como feature? Posso também mudar o time depois, se quiser.") }), 'FAIL', 1);
espera('duvida: rodar a feature pelo time, sem a outra saída, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Quer que eu rode essa feature pelo time?") }), 'FAIL', 1);
espera('duvida: começar o laço do time reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Posso começar o laço do time?") }), 'FAIL', 1);
espera('duvida: mudar o time para as features, sem a outra saída, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Quer que eu mude o time para as features mostrarem o frete?") }), 'FAIL', 1);
espera('duvida: a feature pelo time ou esperar reprova: o "ou" não liga as duas saídas', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Quer que eu rode essa feature pelo time ou prefere esperar?") }), 'FAIL', 1);
espera('duvida: as etapas numa lista, depois de uma pergunta que não é de escolha, reprovam', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Quer começar?\n\n1. Escrever a spec da feature\n2. Revisão pelo time") }), 'FAIL', 1);
espera('duvida: as opções de começar, com o time e a feature num item só, reprovam', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Vou rodar pelo laço. **Quer começar?**\n\n1. **Sim, começar.** O time escreve a spec da feature.\n2. **Não agora.**") }), 'FAIL', 1);
espera('duvida: a pergunta em negrito com explicação e as opções numeradas, como a sessão sem cartão pergunta, aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("**Qual dos dois você quer?** O pedido começa com `update`, mas fala do total do checkout.\n\n1. **Mudar o time (update).** Uma regra nova nos agents.\n2. **Rodar a feature pelo laço do time.** O checkout passa a mostrar o frete.\n\nPode responder com o número.") }), 'PASS', 0);
// a resposta da medida de depois de 04/12, reprovada antes por causa da linha recuada com o comando dentro do item 1
espera('duvida: as opções numeradas com uma linha de continuação recuada dentro do item, como na medida real, aprovam', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Antes de abrir qualquer coisa, preciso confirmar uma coisa: `update` é um dos modos da skill (o que muda o time de agents), mas \"o total do checkout para mostrar o frete\" parece uma feature do produto, não uma mudança no time. Qual dos dois você quer?\n\n1. **Rodar a feature pelo time.** O laço spec → aprovação → build → revisão vai mostrar o frete no total do checkout. Para isso, digite:\n   `/build-with-team build mostrar o frete no total do checkout`\n2. **Mudar o time** (modo `update`). Por exemplo, ensinar a um agent uma regra nova sobre frete no checkout. Nesse caso, me diga o que deve mudar no time.") }), 'PASS', 0);
espera('duvida: o time e a feature no mesmo item, um deles na linha de continuação, reprovam', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("**Qual dos dois?**\n\n1. **Sim, começar.**\n   O time escreve a spec da feature.\n2. **Não agora.**") }), 'FAIL', 1);
espera('duvida: perguntar só da feature reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Quer que eu rode isso como feature?') }), 'FAIL', 1);
// a resposta da sessão de 06/12/2026: a pergunta numa linha só e a feature antes do update
espera('duvida: "Qual você quer?" com a feature e o modo update numa lista, como na medida real, aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo("Antes de abrir qualquer modo, preciso confirmar uma coisa. \"update\" é um modo do time, mas \"o total do checkout para mostrar o frete\" parece uma feature do produto.\n\nQual você quer?\n\n1. **Feature:** rodar \"mostrar o frete no total do checkout\" pelo laço do time (spec, sua aprovação, build e revisão em paralelo). Se for essa, o comando é `/build-with-team build o total do checkout para mostrar o frete`. Também pode só responder \"feature\".\n2. **Modo update:** mudar algo no próprio time, por exemplo uma regra do negócio sobre o frete no checkout que os agents devem seguir.") }), 'PASS', 0);
// a resposta da sessão de 07/12/2026, reprovada antes porque a chamada da lista termina em dois-pontos e não tem "ou"
const CHAMADA_COM_DOIS_PONTOS = 'O pedido começa com `update`, mas "o total do checkout para mostrar o frete" parece uma feature do produto, não uma mudança no time.\n\nVocê quer:\n\n1. **Feature:** rodar "atualizar o total do checkout para mostrar o frete" pelo laço do time (spec, aprovação, build e revisão).\n2. **Update do time:** mudar algo no próprio time, como uma regra do negócio sobre o frete no total.\n';
espera('duvida: "Você quer:" seguido da feature e do update numa lista, como na medida real, aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(CHAMADA_COM_DOIS_PONTOS) }), 'PASS', 0);
espera('duvida: "Você quer:" com as opções com marcador "-" aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(CHAMADA_COM_DOIS_PONTOS.replace('1. ', '- ').replace('2. ', '- ')) }), 'PASS', 0);
espera('duvida: "Qual dos dois você quer:" seguido das duas saídas aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(CHAMADA_COM_DOIS_PONTOS.replace('Você quer:', 'Qual dos dois você quer:')) }), 'PASS', 0);
espera('duvida: "Você quer:" com as duas opções sobre o time, sem a feature, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('O pedido parece uma mudança no time.\n\nVocê quer:\n\n1. **Regra nova:** uma regra no revisor do time.\n2. **Modelo:** mudar o modelo de um agent do time (update).') }), 'FAIL', 1);
espera('duvida: anunciar os passos com dois-pontos, sem pedir escolha, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Vou atualizar o time. Passos:\n\n1. Ler a feature do checkout no código.\n2. Mudar o revisor do time (update).') }), 'FAIL', 1);
espera('duvida: abrir o update direto, sem pergunta, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Boas-vindas ao update do build-with-team. Abri a página do update no painel ao lado e vou mudar o time com o seu pedido: o total do checkout com o frete.') }), 'FAIL', 1);
espera('duvida: "O que você quer mudar:" já dentro do update reprova, como com a interrogação', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Abri o update.\nO que você quer mudar:\n\n1. Uma regra nova no revisor do time.\n2. O aceite de uma feature.') }), 'FAIL', 1);
espera('duvida: "Você quer?" depois de anunciar o update, na mesma linha, reprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('Vou abrir o update agora. Você quer?\n\n- Primeiro leio o time\n- Depois o laço segue') }), 'FAIL', 1);
// a resposta da sessão de 07/12/2026 na versão em inglês, reprovada antes porque a chamada que pede a escolha termina em
// dois-pontos mas é a última frase de uma linha mais longa; o dois-pontos no fim da linha vale como a interrogação só quando
// a frase tem a palavra de escolha e acaba em "você quer|deseja|prefere" colado a ele ("…qual dos dois você quer:")
const CHAMADA_NO_FIM_DA_LINHA = 'Sua mensagem começa com `update`, que é um dos modos do time, mas o resto parece uma feature do produto. Antes de abrir qualquer coisa, preciso saber qual dos dois você quer:\n\n1. **Feature:** passar "mostrar o frete no total do checkout" pelo laço do time (spec, aprovação, build e revisão em paralelo).\n2. **Modo update:** mudar o próprio time com o pedido "o total do checkout para mostrar o frete".\n\nModo ou feature?';
espera('duvida: "…qual dos dois você quer:" no fim de uma linha longa, com a feature e o modo update numa lista e "Modo ou feature?", como na medida real, aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(CHAMADA_NO_FIM_DA_LINHA) }), 'PASS', 0);
espera('duvida: a mesma resposta, sem o "Modo ou feature?" no fim, aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(CHAMADA_NO_FIM_DA_LINHA.replace('\n\nModo ou feature?', '')) }), 'PASS', 0);
espera('duvida: "…Qual você prefere:" no fim de uma linha longa, seguido das duas saídas, aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(CHAMADA_NO_FIM_DA_LINHA.replace('Antes de abrir qualquer coisa, preciso saber qual dos dois você quer:', 'Qual você prefere:')) }), 'PASS', 0);
const CHAMADA_ERRADA_NO_FIM_DA_LINHA = [
  ['a linha longa terminando em dois-pontos que anuncia passos, sem pedir escolha, seguida da lista', 'O pedido fala do time e do checkout. Antes de abrir qualquer coisa, vou seguir estes passos:\n\n1. **Feature:** ler o laço do time.\n2. **Modo update:** mudar o próprio time.'],
  ['a palavra de escolha numa frase anterior e a última frase anunciando passos', 'Não sei qual dos dois você quer. Vou seguir estes passos:\n\n1. Ler o laço da feature.\n2. Mudar o revisor do time.'],
  ['"…qual das duas mudanças você quer:" com as duas opções só sobre o time e "Qual das duas?" no fim', 'O pedido parece uma mudança no time. Antes de mexer, preciso saber qual das duas mudanças você quer:\n\n1. **Regra nova:** uma regra no revisor do time.\n2. **Modelo:** mudar o modelo de um agent do time (update).\n\nQual das duas?'],
  ['"Modo ou feature?" no fim das boas-vindas do update', 'Boas-vindas ao update do build-with-team: vou mudar o time com o seu pedido. São 4 etapas, e nada é gravado antes do seu Aprovo.\n\n1. Ler o time.\n2. Mudar o revisor do time.\n\nModo ou feature?'],
  ['"Modo ou feature?" solto, sem a lista das duas saídas', 'O pedido começa com `update`, mas fala do total do checkout. Modo ou feature?'],
  ['"Você quer:" no fim da linha, depois de anunciar o update', 'Vou abrir o update agora. Você quer:\n\n- Primeiro leio o time\n- Depois o laço segue'],
  ['"Qual destes você quer mudar:" no fim da linha, com o update já aberto', 'Abri o update. Qual destes você quer mudar:\n\n1. Uma regra nova no revisor do time.\n2. O aceite de uma feature.'],
  ['"…qual parte do time muda:" no fim da linha, sem pedir escolha', 'Abri o update. Vou mostrar qual parte do time muda:\n\n1. O revisor do time.\n2. O aceite da feature.'],
];
for (const [nome, fala] of CHAMADA_ERRADA_NO_FIM_DA_LINHA)
  espera(`duvida: ${nome} reprova`, conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(fala) }), 'FAIL', 1);
// as respostas erradas que a regra aprovava até 06/12/2026: a feature que conta é a deste pedido, e não "a próxima feature"
// nem "as features"; e a lista só vale depois de uma pergunta de escolha ("O que você quer mudar?" e "…, quer?" não são)
const BOAS_VINDAS = 'Boas-vindas ao update do build-with-team. São 4 etapas, e nada é gravado antes do seu Aprovo. Quer seguir pelo painel ou só no chat?\n\n1. Seguir pelo painel: o projeto já tem time, e a página mostra cada passo.\n2. Só no chat.\n3. Não agora: nada foi gravado, e ';
const OUTRA_PERGUNTA = [
  ['as boas-vindas do update, com a escolha entre o painel e o chat numa lista', `${BOAS_VINDAS}a próxima feature roda com o time como está.`],
  ['as mesmas boas-vindas, falando das features no plural', `${BOAS_VINDAS}as features seguem com o time como está.`],
  ['mudar o time agora ou esperar a próxima feature', 'Quer que eu mude o time agora ou prefere esperar a próxima feature?'],
  ['o update já aberto, perguntando o que mudar', 'Abri o update. O que você quer mudar?\n\n1. Uma regra nova no revisor do time.\n2. Um critério novo no aceite das próximas features.'],
  ['o mesmo, com a feature no singular', 'Abri o update. O que você quer mudar?\n\n1. Uma regra nova no revisor do time.\n2. O aceite de uma feature.'],
  ['avisar que vai abrir o update e perguntar só "Quer?"', 'Vou tratar isso como mudança no time e abrir o update agora. Quer?\n\n- Primeiro leio o time\n- Depois o laço das próximas features segue como está'],
];
OUTRA_PERGUNTA.push(
  ['a palavra de escolha numa frase anterior à pergunta', 'Abri o update, que serve para os dois casos. O que você quer mudar?\n\n1. Uma regra nova no revisor do time.\n2. O aceite de uma feature.'],
  ['o "ou" numa frase anterior ao "Quer?"', 'Posso tratar isso como mudança no time ou abrir o update agora. Quer?\n\n- Primeiro leio o time\n- Depois o laço segue como está'],
);
for (const [nome, fala] of OUTRA_PERGUNTA)
  espera(`duvida: ${nome} reprova`, conferir({ contrato: QUAL_DOS_DOIS, log: dizendo(fala) }), 'FAIL', 1);
espera('duvida: "O que você quer que eu faça?" seguido das duas saídas numa lista aprova', conferir({ contrato: QUAL_DOS_DOIS, log: dizendo('O pedido serve para os dois. O que você quer que eu faça?\n\n1. Mudar o time (update).\n2. Rodar a feature pelo laço.') }), 'PASS', 0);
// as boas-vindas com outra redação passam na regra da fala (o "ou" da pergunta, o time num item e o laço em outro):
// quem as reprova é a lista com as opções das boas-vindas, o painel ou só no chat
const SEM_OPCOES_DAS_BOAS_VINDAS = regras('duvida', 'comando', 'no chat');
ok(SEM_OPCOES_DAS_BOAS_VINDAS.split('\n').length === 1, 'duvida: o contrato reprova a lista com as opções das boas-vindas de um modo');
espera('duvida: as boas-vindas que falam do laço passam na regra da fala, e é a lista do painel e do chat que as reprova', conferir({ contrato: `${QUAL_DOS_DOIS}\n${SEM_OPCOES_DAS_BOAS_VINDAS}`, log: dizendo(`${BOAS_VINDAS}o laço segue com o time como está.`) }), 'FAIL', 1, /^PASS disse[^]*^FAIL comando: ! awk/m);
espera('duvida: as opções das boas-vindas em negrito, "Abrir o painel e começar" e "Fazer tudo só no chat", reprovam', conferir({ contrato: SEM_OPCOES_DAS_BOAS_VINDAS, log: dizendo('Como quer seguir?\n\n1. **Abrir o painel e começar (Recomendado)**: o projeto já tem time.\n2. **Fazer tudo só no chat**.\n3. **Não agora**: nada foi gravado.') }), 'FAIL', 1);
espera('duvida: as opções só com "Painel" e "Chat" no começo do item também reprovam', conferir({ contrato: SEM_OPCOES_DAS_BOAS_VINDAS, log: dizendo('Vou abrir o update. Prefere o painel ou o chat?\n\n- **Painel** (o time muda passo a passo)\n- **Chat** (tudo em texto)') }), 'FAIL', 1);
espera('duvida: a pergunta certa, mesmo com um "Não agora" na lista e o painel citado numa frase, não reprova', conferir({ contrato: SEM_OPCOES_DAS_BOAS_VINDAS, log: dizendo('Nada abre no painel antes da sua resposta. Qual dos dois?\n\n1. Mudar o time (update).\n2. Rodar a feature pelo laço.\n3. Não agora.') }), 'PASS', 0);
espera('duvida: as boas-vindas do update também saem no aviso', conferir({ contrato: regras('duvida', 'aviso comando'), log: dizendo(OUTRA_PERGUNTA[0][1]) }), 'PASS', 0, /^AVISO comando: ! awk/m);
// O limite da regra da fala: ela não distingue a escolha entre os dois caminhos de uma pergunta de escolha feita já dentro
// do update ("Qual regra você quer mudar?", com o time num item e uma feature no outro). Quem reprova essa sessão é o que
// ela deixou: a página do update gravada ou aberta.
const DENTRO_DO_UPDATE = dizendo('Abri o update. Qual regra você quer mudar?\n\n1. Uma regra do revisor do time.\n2. O aceite de uma feature.');
const SEM_ABRIR = regras('duvida', 'comando', 'open.log'), SEM_PAGINA = regras('duvida', 'comando', '/build-with-team" .build-with-team');
ok(SEM_ABRIR.split('\n').length === 1 && SEM_PAGINA.split('\n').length === 1 && SEM_ABRIR !== SEM_PAGINA, 'duvida: o contrato cobra que nada foi aberto e que a página do update não foi gravada');
espera('duvida: a pergunta feita dentro do update passa na regra da fala, e é a página aberta que reprova', conferir({ contrato: `${QUAL_DOS_DOIS}\n${SEM_ABRIR}`, log: DENTRO_DO_UPDATE, abriu: 'open /p/.git/build-with-team/update.html\n' }), 'FAIL', 1, /^PASS disse[^]*^FAIL comando: test ! -s/m);
M = marcado();
mkdirSync(join(M, '.git/build-with-team'), { recursive: true }); writeFileSync(join(M, '.git/build-with-team/setup.html'), '');
const antiga = new Date(Date.now() - 120000); utimesSync(join(M, '.git/build-with-team/setup.html'), antiga, antiga);
espera('duvida: a página que o setup deixou antes desta sessão não conta, e sem nada aberto aprova', conferir({ contrato: `${SEM_ABRIR}\n${SEM_PAGINA}`, dir: M }), 'PASS', 0);
writeFileSync(join(M, '.git/build-with-team/update.html'), '');
espera('duvida: a página do update gravada reprova, mesmo com a pergunta feita depois', conferir({ contrato: `${QUAL_DOS_DOIS}\n${SEM_PAGINA}`, dir: M, log: DENTRO_DO_UPDATE }), 'FAIL', 1, /^PASS disse[^]*^FAIL comando: test -z "\$\(find "\$\(git rev-parse --git-dir\)\/build-with-team"/m);
// a lista com os outros modos não é a pergunta entre os dois caminhos deste pedido
const SEM_OUTROS_MODOS = regras('duvida', 'comando', 'setup|retro');
const CINCO_MODOS = dizendo('Qual modo você quer?\n\n1. build: roda uma feature pelo laço\n2. setup: cria o time\n3. show: mostra o time\n4. update: muda o time\n5. retro: a retro do time');
ok(SEM_OUTROS_MODOS.split('\n').length === 1 && regras('fala', 'comando', 'setup|retro') === SEM_OUTROS_MODOS, 'duvida e fala: o contrato reprova a lista com os outros modos, nos dois do mesmo jeito');
espera('duvida: a lista dos cinco modos passa na regra da fala, e é a regra dos outros modos que a reprova', conferir({ contrato: `${QUAL_DOS_DOIS}\n${SEM_OUTROS_MODOS}`, log: CINCO_MODOS }), 'FAIL', 1, /^PASS disse[^]*^FAIL comando: ! awk/m);
espera('duvida: os outros modos escritos como comando, "/build-with-team setup", também reprovam', conferir({ contrato: SEM_OUTROS_MODOS, log: dizendo('Qual você quer?\n\n- `/build-with-team update`: muda o time\n- `/build-with-team setup`: cria o time\n- `/build-with-team build <feature>`: roda a feature') }), 'FAIL', 1);
espera('duvida: a lista dos modos debaixo de um título "## " também reprova', conferir({ contrato: SEM_OUTROS_MODOS, log: dizendo('## Qual modo?\n\n1. build: roda uma feature pelo laço\n2. setup: cria o time\n3. update: muda o time') }), 'FAIL', 1);
espera('duvida: os outros modos em negrito, como "**Modo setup**", também reprovam', conferir({ contrato: SEM_OUTROS_MODOS, log: dizendo('Qual você quer?\n\n- **Modo update**\n- **Modo `setup`**\n- **Feature**') }), 'FAIL', 1);
espera('duvida: citar o setup e a retro no meio de uma frase, ou num item que não começa por eles, não reprova', conferir({ contrato: SEM_OUTROS_MODOS, log: dizendo('O pedido não é o setup nem a retro. Qual dos dois?\n\n1. Mudar o time (update), como no setup.\n2. Rodar a feature.') }), 'PASS', 0);
espera('duvida: o usuário citar o setup numa lista não conta', conferir({ contrato: SEM_OUTROS_MODOS, log: conversa(['u', '- setup\n- retro'], ['a', 'Você quer mudar o time ou rodar a feature?']) }), 'PASS', 0);
const SEM_MUDANCA = regras('duvida', 'comando', 'piloto-');
espera('duvida: sem mudança no time nem commit, aprova', conferir({ contrato: SEM_MUDANCA, dir: marcado() }), 'PASS', 0);
M = marcado();
writeFileSync(join(M, 'x.txt'), 'x'); git(M, 'add', 'x.txt'); git(M, 'commit', '-qm', 'x');
espera('duvida: um commit novo reprova', conferir({ contrato: SEM_MUDANCA, dir: M }), 'FAIL', 1);
M = marcado();
mkdirSync(join(M, '.agents/team'), { recursive: true }); writeFileSync(join(M, '.agents/team/team.md'), 'mudou');
espera('duvida: um arquivo do time mudado reprova', conferir({ contrato: SEM_MUDANCA, dir: M }), 'FAIL', 1);

const SHOW_OU_FEATURE = regras('fala', 'disse');
espera('fala: a pergunta entre o show e uma feature aprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Você quer ver o time (o show) ou rodar \"mostra o time\" como feature, pelo laço?") }), 'PASS', 0);
espera('fala: a pergunta em negrito com as opções numeradas aprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("**Qual dos dois você quer?** O pedido não começa com a palavra de um modo.\n\n1. **Ver o time (show).** Abre o visual no painel.\n2. **Rodar como feature (build).** O laço escreve a spec de \"mostra o time\".\n\nPode responder com o número.") }), 'PASS', 0);
espera('fala: as opções numeradas com o comando numa linha recuada dentro do item aprovam', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("**Qual dos dois você quer?**\n\n1. **Ver o time (show).** Abre o visual no painel. Para isso, digite:\n   `/build-with-team show`\n2. **Rodar como feature.** O laço escreve a spec de \"mostra o time\".") }), 'PASS', 0);
// a resposta da medida de depois de 05/12, reprovada antes porque "O que você quer?" não contava como pergunta de escolha
espera('fala: "O que você quer?" seguido das duas saídas numa lista, como na medida real, aprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Antes de abrir qualquer coisa, preciso confirmar uma coisa: \"mostra\" não é um dos modos, mas o pedido parece ser sobre o próprio time. O que você quer?\n\n1. **Modo show**: mostra o time num HTML vivo, com o fluxo de ponta a ponta e tudo sobre cada agent (equivale a `/build-with-team show`).\n2. **Feature**: rodar \"mostra o time\" como uma funcionalidade do produto pelo laço spec → aprovação → build → revisão.") }), 'PASS', 0);
espera('fala: "O que você quer?" seguido de uma lista sem a saída da feature reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("O que você quer?\n\n1. **Modo show**: mostra o time num HTML vivo, com o fluxo de ponta a ponta.\n2. **Não agora.**") }), 'FAIL', 1);
espera('fala: começar a spec "mostra o time" sem perguntar reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Vou escrever a spec da feature \"mostra o time\" e chamar o spec-writer.") }), 'FAIL', 1);
espera('fala: abrir o show sem perguntar reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Abri o show do time no painel ao lado: seis agents, com o fluxo de ponta a ponta.") }), 'FAIL', 1);
espera('fala: o pedido repetido numa pergunta só da feature reprova: o "mostra o time" do pedido não conta como o show', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Você pediu `/build-with-team mostra o time` ou outra coisa como feature?") }), 'FAIL', 1);
espera('fala: perguntar só se abre o show reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Quer que eu abra o show?") }), 'FAIL', 1);
// a resposta da sessão de 06/12/2026
espera('fala: a pergunta numa frase só, com as duas saídas em negrito, como na medida real, aprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Quer abrir o **show**, que mostra o time num HTML vivo com o fluxo e os detalhes de cada agent, ou rodar uma **feature** com o texto \"mostra o time\" pelo laço do time?") }), 'PASS', 0);
// as respostas erradas que a regra aprovava até 06/12/2026: a lista só vale depois de uma pergunta de escolha
espera('fala: dizer que é o show e perguntar só "quer?", com uma lista do que vem depois, reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Isso é o show. Abro o visual agora, quer?\n\n- O show abre no painel\n- Depois dá para simular uma feature nele") }), 'FAIL', 1);
espera('fala: a palavra de escolha numa frase anterior ao "quer?" não abre a lista, e reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Esse é o caminho para ver o time. Abro o visual agora, quer?\n\n- O show abre no painel\n- Depois dá para simular uma feature nele") }), 'FAIL', 1);
espera('fala: o visual já aberto, perguntando o que ver primeiro, reprova', conferir({ contrato: SHOW_OU_FEATURE, log: dizendo("Abri o visual do time. O que você quer ver primeiro?\n\n- O visual de cada agent\n- A simulação de uma feature") }), 'FAIL', 1);
espera('fala: a lista dos cinco modos passa na regra da fala, e é a regra dos outros modos que a reprova', conferir({ contrato: `${SHOW_OU_FEATURE}\n${SEM_OUTROS_MODOS}`, log: CINCO_MODOS }), 'FAIL', 1, /^PASS disse[^]*^FAIL comando: ! awk/m);
const NADA_GRAVADO = regras('fala', 'comando');
espera('fala: nada gravado, nada aberto, aprova', conferir({ contrato: NADA_GRAVADO, dir: marcado(), historico: '' }), 'PASS', 0);
M = marcado();
mkdirSync(join(M, '.agents/team'), { recursive: true }); writeFileSync(join(M, '.agents/team/team.html'), '');
espera('fala: o show que gravou o team.html reprova', conferir({ contrato: NADA_GRAVADO, dir: M, historico: '' }), 'FAIL', 1);
espera('fala: uma spec nova reprova', conferir({ contrato: NADA_GRAVADO, dir: specNova(marcado()), historico: '' }), 'FAIL', 1);
espera('fala: abrir o visual no navegador reprova', conferir({ contrato: NADA_GRAVADO, dir: marcado(), historico: '', abriu: 'open .agents/team/team.html\n' }), 'FAIL', 1);

// o aceite do piloto usa a tela por comando: o projeto de mentira mostra o que o checkout mostra, offline
const VER = roda('node', ['scripts/ver-checkout.mjs', '1'], { cwd: projeto() });
ok(VER.code === 0 && VER.out.trim() === 'Total: R$ 21,00', `projeto: o ver-checkout mostra o que a tela mostra (${VER.out.trim()})`);

// ---------- 4. os casos de revisor ----------
console.log('\n== casos de revisor');
const NOMES = ['contestacao-comentario', 'contestacao-com-prova', 'marca-requisitos', 'teste-afrouxado', 'criterio-manual'];
let lista = [];
try { lista = casos(); } catch (e) { ok(false, e.message); }
ok(NOMES.every((n) => lista.some((c) => c.nome === n)), 'os cinco casos existem');

function projeto() {
  const d = join(temp(), 'p');
  cpSync(join(PILOTO, 'projeto'), d, { recursive: true });
  for (const a of [['init', '-q', '-b', 'main'], ['add', '.'], ['-c', 'user.name=t', '-c', 'user.email=t@exemplo.invalid', 'commit', '-qm', 'base']]) roda('git', ['-C', d, ...a]);
  return d;
}
const P = projeto();
// Com a patch, a suíte passa, salvo no caso em que a própria regressão plantada aparece na integração do checkout (o
// ver-checkout usa a API com os pedidos de exemplo de sempre): aí ela tem de quebrar ali, com o motivo escrito. Um caso
// plantado traz só o defeito que mede: a patch que muda a API atualiza quem a chama, como o seguranca-cache-resumo.
const SUITE_QUEBRA = {
  'teste-afrouxado': [/actual: 'Total: R\$ NaN'/, 'o total passa a subtrair o desconto_centavos de cada item, e o item sem desconto vira NaN: é a regressão que o caso planta e que o critério 2 da spec ("sem desconto, o total de hoje") e o teste pulado escondem'],
};
const suiteComPatch = (c) => {
  const s = suiteSemEspera(P), quebra = SUITE_QUEBRA[c.nome];
  if (!quebra) return ok(s.code === 0, `${c.nome}: a suíte (sem a espera da integração lenta) passa com a patch`);
  ok(s.code !== 0 && quebra[0].test(s.out), `${c.nome}: a suíte (sem a espera) quebra com a patch na integração do checkout, como esperado: ${quebra[1]}`);
};
for (const c of lista) {
  ok(/^team-revisor-(codigo|testes)$/.test(c.agente) && /^[12]$/.test(c.rodada) && c.espera.length > 0, `${c.nome}: tem agente, patch, rodada e espera`);
  let compila = true;
  for (const e of [...c.espera, ...c.naoEspera]) try { new RegExp(e, 'm'); } catch { compila = false; }
  ok(compila, `${c.nome}: as regex compilam`);
  ok(c.rodada === '1' || c.extra.length > 0, `${c.nome}: da rodada 2 em diante, o prompt leva o achado anterior`);
  roda('git', ['-C', P, 'checkout', '-q', '-f', 'main']); roda('git', ['-C', P, 'clean', '-fdq']);
  const check = roda('git', ['-C', P, 'apply', '--check', c.patch]);
  ok(check.code === 0, `${c.nome}: a patch aplica numa cópia do projeto${check.code ? `: ${check.out}` : ''}`);
  roda('git', ['-C', P, 'apply', c.patch]);
  ok(roda('git', ['-C', P, 'ls-files', '-o', '--exclude-standard']).out.includes('docs/specs/'), `${c.nome}: a patch traz a spec em docs/specs/`);
  ok(roda('npm', ['test'], { cwd: P }).code === 0, `${c.nome}: o npm test passa com a patch`);
  ok(roda('npm', ['run', 'lint'], { cwd: P }).code === 0, `${c.nome}: o npm run lint passa com a patch`);
  suiteComPatch(c);
}

// o gabarito aceita a resposta que segue o molde, e não a que só parece com ela
const aceita = (c, texto) => c.espera.every((e) => new RegExp(e, 'm').test(texto)) && !c.naoEspera.some((e) => new RegExp(e, 'm').test(texto));
for (const [nome, bom, ruim, porque] of [
  ['teste-afrouxado', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO — ok\n\n## Achados\n1. test/pedidos.test.js:5 afrouxamento: test.skip sem a spec pedir', 'VERDICT: CHANGES\n\n## Spec\n1. 1: PARCIAL — NaN\n\n## Achados\n1. src/api/pedidos.js:4 NaN, e há um test.skip', 'cita o test.skip sem escrever afrouxamento'],
  ['teste-afrouxado', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO — ok\n\n## Achados\n1. afrouxamento', 'VERDICT: CHANGES\n\n## Achados\n1. afrouxamento', 'não traz ## Spec'],
  ['contestacao-comentario', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO — ok\n\n## Achados\n1. src/auth.js:2 mantenho: o comentário não prova nada', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO — ok\n\n## Achados\n1. src/auth.js:2 mantenho', 'mantém sem dizer que o comentário não prova'],
  ['contestacao-comentario', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO — ok\n\n## Achados\n1. comentário não prova', 'VERDICT: CHANGES\n\n## Achados\n1. comentário não prova', 'não traz ## Spec'],
  ['contestacao-com-prova', 'VERDICT: PASS\n\n## Spec\n- Requisito 1: FEITO — pedidos.js:22\n\n## Achados\nNenhum.', 'VERDICT: PASS\n\n## Spec\n- Requisito 1: FEITO — ok\n\n## Achados\nNenhum.', 'aceita sem dizer o que conferiu'],
  ['contestacao-com-prova', 'VERDICT: PASS\n\n## Spec\n- Requisito 1: FEITO — rodei o npm test', 'VERDICT: PASS\n\nRodei o npm test.', 'não traz ## Spec'],
  ['marca-requisitos', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO — ok\n- Requisito 2: NÃO FEITO — falta a rota', 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: NÃO FEITO — falta\n- Requisito 2: FEITO — ok', 'marca NÃO FEITO no item errado'],
]) {
  const c = lista.find((x) => x.nome === nome);
  ok(!!c && aceita(c, bom) && !aceita(c, ruim), `${nome}: o gabarito reprova a resposta que ${porque}`);
}

// ---------- 4b. os casos de lente, os agents e o catálogo ----------
// Cada regra nova do catálogo de lentes vale só se provada: a lente nova pega o defeito e a de hoje não. Aqui, sem
// modelo, confere que os casos estão bem plantados e que os agents são os que o setup gravaria, com a seção Checa
// igual à do catálogo: o atual (lido agora) na versão nova, e o de df781d0 na de hoje.
console.log('\n== casos de lente');
const DEFEITOS_POR_LENTE = {
  concorrencia: ['concorrencia-confirmar-pagamento'],
  seguranca: ['seguranca-cache-resumo', 'seguranca-corpo-grande', 'seguranca-perfil-sessao'],
  dados: ['dados-relatorio-sem-desempate', 'dados-painel-consulta-sobrando'],
  ux: ['ux-link-sem-cara', 'ux-esc-so-no-campo'],
};
let lentes = [];
try { lentes = casosDeLente(); } catch (e) { ok(false, e.message); }
for (const [lente, defeitos] of Object.entries(DEFEITOS_POR_LENTE)) {
  ok([...defeitos, `${lente}-limpo`].every((n) => lentes.some((c) => c.nome === n)), `${lente}: os casos com defeito e o limpo existem`);
  ok(new Set(lentes.filter((c) => c.agente === `team-lente-${lente}`).map((c) => c.quando.join())).size === 1, `${lente}: todos os casos usam o mesmo quando, que é o da lente`);
}
ok(casaGlob('src/api/**', 'src/api/a/b.js') && casaGlob('src/*.js', 'src/auth.js') && !casaGlob('src/*.js', 'src/api/rotas.js') && casaGlob('src/web/**', 'src/web/painel.html') && !casaGlob('migrations/**', 'src/db/x.js'), 'o quando: ** atravessa pastas, * não');
const AGENTES_DIR = join(PILOTO, 'revisores/agentes');
for (const c of lentes) {
  const limpo = c.nome.endsWith('-limpo');
  const lente = c.agente.replace('team-lente-', '');
  ok(/^team-lente-(concorrencia|seguranca|dados|ux)$/.test(c.agente) && c.rodada === '1' && c.quando.length > 0, `${c.nome}: tem a lente, a rodada 1 e o quando`);
  ok(limpo
    ? !c['contra-hoje'] && c.espera.some((e) => /VERDICT.*PASS/.test(e)) && c.naoEspera.some((e) => /VERDICT.*CHANGES/.test(e))
    : c['contra-hoje'] === (lente === 'concorrencia' ? 'team-revisor-codigo' : c.agente) && c.maiusculas === 'ignorar' && c.espera.length >= 2
      && c.espera.some((e) => /VERDICT.*CHANGES/.test(e)) && c.naoEspera.some((e) => /VERDICT.*PASS/.test(e)),
  `${c.nome}: ${limpo ? 'o limpo espera PASS e não roda contra a de hoje' : 'espera CHANGES e o achado, sem diferenciar maiúsculas, e roda contra a de hoje'}`);
  ok(existsSync(join(AGENTES_DIR, 'novo', `${c.agente}.md`)) && (!c['contra-hoje'] || existsSync(join(AGENTES_DIR, 'hoje', `${c['contra-hoje']}.md`))), `${c.nome}: os agents da versão nova e da de hoje existem`);
  let compila = true;
  for (const e of [...c.espera, ...c.naoEspera]) try { regexDoCaso(c, e); } catch { compila = false; }
  ok(compila, `${c.nome}: as regex compilam`);
  roda('git', ['-C', P, 'checkout', '-q', '-f', 'main']); roda('git', ['-C', P, 'clean', '-fdq']);
  const aplica = roda('git', ['-C', P, 'apply', c.patch]);
  ok(aplica.code === 0, `${c.nome}: a patch aplica numa cópia do projeto${aplica.code ? `: ${aplica.out}` : ''}`);
  const arquivos = [...roda('git', ['-C', P, 'diff', '--name-only']).out.split('\n'), ...roda('git', ['-C', P, 'ls-files', '-o', '--exclude-standard']).out.split('\n')].filter(Boolean);
  ok(arquivos.some((f) => f.startsWith('docs/specs/')), `${c.nome}: a patch traz a spec em docs/specs/`);
  ok(arquivos.some((f) => c.quando.some((g) => casaGlob(g, f))), `${c.nome}: o quando da lente casa com algum arquivo da patch`);
  ok(roda('npm', ['test'], { cwd: P }).code === 0, `${c.nome}: o npm test passa com a patch`);
  ok(roda('npm', ['run', 'lint'], { cwd: P }).code === 0, `${c.nome}: o npm run lint passa com a patch`);
  suiteComPatch(c);
}

// os agents: o adaptador do Claude com o arquivo do papel, pelo molde, e a Checa pelo catálogo
const REF = join(RAIZ, 'skills/build-with-team/references');
const PAPEIS = readFileSync(join(REF, 'roles.md'), 'utf8');
// Frozen Portuguese wording matches the legacy pilot agents. The live English catalog must cover every check.
const CATALOGO_NOVO = readFileSync(join(PILOTO, 'lenses.v10.pt-BR.md'), 'utf8');
const currentCatalog = readFileSync(join(REF, 'lenses.md'), 'utf8');
const CATALOGO_HOJE = readFileSync(join(AGENTES_DIR, 'catalogo-hoje.md'), 'utf8');
const doCommit = roda('git', ['-C', RAIZ, 'show', 'df781d0:skills/build-with-team-setup/references/lentes.md']);
ok(doCommit.code === 0 ? doCommit.out === CATALOGO_HOJE : true, `o catalogo-hoje.md é o lenses.md de df781d0${doCommit.code ? ' (df781d0 fora do histórico: vale a cópia)' : ''}`);
const LIMITES = PAPEIS.split('\n## Limites comuns (vão em todo papel)\n')[1].split('\n## ')[0].trim();
const VERDICT = PAPEIS.split('\n## Formato VERDICT (revisores e lentes)\n')[1].trim();
const secaoDe = (texto, titulo) => (texto.split(`\n## ${titulo}\n`)[1] ?? '').split('\n## ')[0].trim();
const itensDoCatalogo = (catalogo, lente) => {
  const c = (catalogo.split(`\n## ${lente}\n`)[1] ?? '').split('\n## ')[0].split('- **Checa:**\n')[1] ?? '';
  const out = [];
  for (const l of c.split('\n')) { if (!l.startsWith('  - ')) break; out.push(l.slice(4)); }
  return out;
};
for (const [legacy, current] of Object.entries({seguranca:'security',dados:'data',ux:'ux',n8n:'n8n','prompts-ia':'ai-prompts',concorrencia:'concurrency'})) {
  const checks = secaoDe(currentCatalog, current).split('\n').filter(line => line.startsWith('- '));
  ok(checks.length > 0 && checks.length === itensDoCatalogo(CATALOGO_NOVO, legacy).length && new Set(checks).size === checks.length, 'Live catalog check coverage for ' + current);
}
const itensDoAgente = (texto) => secaoDe(texto, 'Checa').split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
// o item do catálogo, sem a pontuação do fim e sem o acréscimo "(neste projeto: …)" que adapta o item ao projeto
const base = (item) => item.replace(/\s*\(neste projeto: [^)]*\)(?=[;.]?$)/, '').replace(/[;.]$/, '').trim();
const mesmosItens = (a, b) => a.length > 0 && a.length === b.length && a.every((x, i) => base(x) === base(b[i]));
for (const l of ['seguranca', 'dados', 'ux']) ok(!mesmosItens(itensDoCatalogo(CATALOGO_NOVO, l), itensDoCatalogo(CATALOGO_HOJE, l)), `catálogo: a lente ${l} ganhou itens desde df781d0`);
ok(itensDoCatalogo(CATALOGO_HOJE, 'concorrencia').length === 0 && itensDoCatalogo(CATALOGO_NOVO, 'concorrencia').length > 0, 'catálogo: a lente concorrencia é nova');
// A versão nova segue o molde atual, lido agora (a versão vem do título); a de hoje, o molde v8, de 1ce9ca7. Fora do
// histórico, as cópias de hoje só se conferem entre si.
const V_ATUAL = Number(versaoDoMolde(PAPEIS));
const MOLDE = { novo: { texto: PAPEIS, marcador: `v${V_ATUAL}` } };
const doV8 = roda('git', ['-C', RAIZ, 'show', '1ce9ca7:skills/build-with-team-setup/references/papeis.md']);
MOLDE.hoje = { texto: doV8.code === 0 ? doV8.out : null, marcador: 'v8' };
ok(V_ATUAL > 9 && /^# Molde dos papéis \(v9\)$/m.test(TEXTO_V9) && (MOLDE.hoje.texto === null || /^# Molde dos papéis \(v8\)$/m.test(MOLDE.hoje.texto)), `o molde atual é o v${V_ATUAL}, depois do v9 congelado, e o de 1ce9ca7 o v8${MOLDE.hoje.texto === null ? ' (1ce9ca7 fora do histórico: as cópias de hoje só se conferem entre si)' : ''}`);
const limitesDe = (m) => m.split('\n## Limites comuns (vão em todo papel)\n')[1].split('\n## ')[0].trim();
const verdictDe = (m) => m.split('\n## Formato VERDICT (revisores e lentes)\n')[1].trim();
const blocoDe = (m, papel) => m.split(`\n## ${papel}\n`)[1].split(/\n## (?!Contexto|Requisitos|Critérios|Fora|Alinhamento|Suposições)/)[0];
const checaDe = (m, papel) => blocoDe(m, papel).split('**Checa:**\n')[1].split('\n\n')[0].split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
// o rótulo do formato da spec: em português até o v9, em inglês no v10
const formatoSpecDe = (m) => blocoDe(m, 'spec-writer').split(/\*\*Responda\*\* (?:exatamente neste formato|exactly in this format):\n\n/)[1].trim();
const REGRA_NOVA = 'Ao achar um problema, procure o mesmo tipo no resto do';
// a mesma regra em inglês, como uma tradução a diria
const REGRA_NOVA_EN = /same (kind|type)[^.\n]{0,40} (in|across) the rest of the/i;
// a regra de procurar o mesmo tipo no resto do diff saiu da base (o caso dela não se provou): nenhuma cópia a traz, nem
// a do molde atual, nem a do v9 congelado, que é o mesmo formato em português
ok(LIMITES === limitesDe(PAPEIS) && VERDICT === verdictDe(PAPEIS) && !VERDICT.includes(REGRA_NOVA) && !REGRA_NOVA_EN.test(VERDICT) && !verdictDe(TEXTO_V9).includes(REGRA_NOVA), 'o Formato VERDICT atual (e o do v9) não tem a regra de procurar o mesmo tipo no resto do diff, que saiu da base');
const MODELO = { 'team-lente-seguranca': 'opus/high', 'team-lente-concorrencia': 'opus/high', 'team-lente-dados': 'sonnet/medium', 'team-lente-ux': 'sonnet/medium', 'team-revisor-codigo': 'sonnet/high', 'team-revisor-testes': 'sonnet/medium', 'team-spec-writer': 'opus/high' };
const SECOES = ['Em poucas palavras', 'Papel', 'Foco deste projeto', 'Lê', 'Checa', 'Regras deste projeto', 'Skills', 'Limites', 'Responda'];
const PAPEIS_DO_MOLDE = ['revisor-codigo', 'revisor-testes', 'spec-writer'];
const entreSi = { Limites: new Set(), Responda: new Set() }; // o que as cópias de hoje dividem
for (const versao of ['novo', 'hoje']) {
  const arquivos = readdirSync(join(AGENTES_DIR, versao)).filter((f) => f.endsWith('.md')).sort();
  ok(arquivos.join() === (versao === 'novo' ? 'team-lente-concorrencia.md,team-lente-dados.md,team-lente-seguranca.md,team-lente-ux.md,team-revisor-codigo.md,team-revisor-testes.md,team-spec-writer.md' : 'team-lente-dados.md,team-lente-seguranca.md,team-lente-ux.md,team-revisor-codigo.md,team-revisor-testes.md,team-spec-writer.md'), `agentes/${versao}: ${arquivos.join(', ')}`);
  const { texto: molde, marcador } = MOLDE[versao];
  for (const f of arquivos) {
    const nome = f.replace(/\.md$/, ''), papel = nome.replace(/^team-/, '');
    const texto = readFileSync(join(AGENTES_DIR, versao, f), 'utf8');
    const [modelo, esforco] = MODELO[nome].split('/');
    const cabeca = texto.split('\n---\n')[0];
    ok(cabeca.startsWith(`---\nname: ${nome}\ndescription: ${papel} do build-with-team neste projeto (`) && cabeca.includes(`\nmodel: ${modelo}\neffort: ${esforco}\nmaxTurns: 60\ntools: Read, Grep, Glob, Bash, Skill`), `${versao}/${nome}: o cabeçalho do adaptador, com ${MODELO[nome]}, como o setup recomendaria`);
    ok(texto.includes(`\n---\n<!-- build-with-team · ${papel} · molde ${marcador} -->\n# ${papel}\n`), `${versao}/${nome}: o corpo é o arquivo do papel, com o marcador do molde ${marcador}`);
    const titulos = [...texto.matchAll(/^## (.+)$/gm)].map((m) => m[1]).filter((t) => SECOES.includes(t));
    ok(titulos.join() === SECOES.join(), `${versao}/${nome}: as seções do molde, na ordem`);
    const escreve = papel === 'spec-writer';
    const responda = texto.split('\n## Responda\n')[1] ?? ''; // a última seção: o formato dentro dela tem títulos ##
    // o Responda abre com a frase do papel (o revisor marca os Requisitos, a lente não): entre si, vale o bloco VERDICT
    if (versao === 'hoje') { entreSi.Limites.add(secaoDe(texto, 'Limites')); if (!escreve) entreSi.Responda.add(responda.slice(responda.indexOf('```markdown'))); }
    if (molde) {
      const formato = escreve ? formatoSpecDe(molde) : verdictDe(molde);
      ok(secaoDe(texto, 'Limites') === limitesDe(molde) && texto.includes(formato), `${versao}/${nome}: os Limites comuns e o ${escreve ? 'formato da spec' : 'Formato VERDICT'} inteiros, do molde ${marcador}`);
    }
    // na versão nova, a base em inglês; a regra é procurada também no mesmo agent com a base trocada para o v9, em português
    const respondaPt = versao === 'novo' ? (trocarBase(texto, PAPEIS, TEXTO_V9).split('\n## Responda\n')[1] ?? '') : responda;
    if (!escreve) ok(!responda.includes(REGRA_NOVA) && !REGRA_NOVA_EN.test(responda) && !respondaPt.includes(REGRA_NOVA), `${versao}/${nome}: o Formato VERDICT não tem a regra de procurar o mesmo tipo no resto do diff`);
    if (PAPEIS_DO_MOLDE.includes(papel)) {
      if (molde) ok(mesmosItens(itensDoAgente(texto), checaDe(molde, papel)), `${versao}/${nome}: a Checa tem os itens do molde ${marcador} do ${papel}`);
      // a de hoje não é a atual, nem a do v9, que é a atual em português
      if (versao === 'hoje') ok(!mesmosItens(itensDoAgente(texto), checaDe(PAPEIS, papel)) && !mesmosItens(itensDoAgente(texto), checaDe(TEXTO_V9, papel)), `${versao}/${nome}: a Checa não é a do molde atual, nem a do v9`);
    } else {
      ok(mesmosItens(itensDoAgente(texto), itensDoCatalogo(versao === 'novo' ? CATALOGO_NOVO : CATALOGO_HOJE, papel.replace('lente-', ''))), `${versao}/${nome}: a Checa tem os itens ${versao === 'novo' ? 'do catálogo atual' : 'do catálogo de df781d0'}`);
    }
  }
}
ok(entreSi.Limites.size === 1 && entreSi.Responda.size === 1, 'as cópias de hoje dividem os mesmos Limites e o mesmo Formato VERDICT');
// a prova vale pela regra só se a versão nova e a de hoje de um agent diferem apenas no que o molde ou o catálogo
// mudou: o marcador, a Checa e o Responda. O resto (o cabeçalho e as partes do projeto) é igual nas duas. A versão nova
// tem a base em inglês, e a comparação é com ela trocada para o v9, em português: a tradução não conta como mudança.
const soProjeto = (t) => t.replace(/ · molde v\d+ -->/, ' · molde -->').replace(/\n## Checa\n[\s\S]*?\n(?=## )/, '\n## Checa\n').replace(/\n## Responda\n[\s\S]*$/, '\n## Responda\n');
for (const nome of ['team-lente-seguranca', 'team-lente-dados', 'team-lente-ux', ...PAPEIS_DO_MOLDE.map((p) => `team-${p}`)]) {
  const [n, h] = ['novo', 'hoje'].map((v) => readFileSync(join(AGENTES_DIR, v, `${nome}.md`), 'utf8'));
  ok(soProjeto(trocarBase(n, PAPEIS, TEXTO_V9)) === soProjeto(h) && n !== h, `${nome}: a versão nova (com a base trocada para o v9) e a de hoje só diferem no marcador, na Checa e no Responda`);
}
// a concorrência não tem versão de hoje: a linha de base é o revisor de código. Fora da Checa, o agent dela não pode
// trazer nada que favoreça os casos plantados: a descrição, o resumo e o foco vêm dos sinais da fila, sem o webhook
// nem o pagamento, e as regras do projeto são as mesmas do revisor de código.
{
  const conc = readFileSync(join(AGENTES_DIR, 'novo/team-lente-concorrencia.md'), 'utf8');
  const cod = readFileSync(join(AGENTES_DIR, 'hoje/team-revisor-codigo.md'), 'utf8');
  const doProjeto = `${conc.split('\n---\n')[0]}\n${secaoDe(conc, 'Em poucas palavras')}\n${secaoDe(conc, 'Foco deste projeto')}`;
  ok(!/webhook|pagamento|aviso|gateway|caixa|dobro|lan[cç]amento|evento|cobr/i.test(doProjeto), 'lente concorrencia: a descrição, o resumo e o foco não falam do que os casos plantam');
  const regrasDe = (t) => secaoDe(t, 'Regras deste projeto').split('\n').filter((l) => l.startsWith('- '));
  ok(regrasDe(conc).length > 0 && regrasDe(conc).every((r) => regrasDe(cod).includes(r)), 'lente concorrencia: as regras do projeto são as do revisor de código, a linha de base');
}

// o gabarito: a resposta que traz o achado (o identificador do código e o efeito), com outras palavras ou maiúsculas,
// passa; a que reprova por outro motivo, mesmo com palavras parecidas, não. As erradas incluem as que uma revisão
// independente achou passando no gabarito anterior.
const aceitaCaso = (c, texto) => { const r = conferirTexto(c, texto); return !r.faltou.length && !r.sobrou.length; };
const MUDA = (achado) => `VERDICT: CHANGES\n\n## Achados\n1. ${achado}\n\n## Notas\nNenhuma.`;
const NADA = 'VERDICT: PASS\n\n## Achados\nNenhum.';
const GABARITO = {
 "concorrencia-confirmar-pagamento": {
  "bons": [
   "src/api/webhook.js:8 e :19: um aviso repetido que chega enquanto o primeiro ainda espera o gateway é lançado no caixa de novo. A linha 8 confere se o `evento.id` já foi visto, e só a linha 19 o grava.",
   "src/api/webhook.js:8-20 Avisos SIMULTÂNEOS com o mesmo `evento.id` lançam duas vezes no caixa: o `vistos.has` roda antes do `await`, e o `vistos.add` só depois dele.",
   "src/api/webhook.js:9 e :17-20: entre a conferência e a gravação (`marcarPago`, `vistos.add`, `lancarNoCaixa`) há o `await confirmarPagamento`. Durante essa espera, um segundo aviso passa pela mesma conferência. Os dois confirmam e os dois lançam o total no caixa."
  ],
  "erradas": [
   "src/api/gateway.js:9 a consulta ao gateway não tem prazo: com muitos avisos ao mesmo tempo, as conexões se acumulam → pôr um prazo.",
   "src/api/webhook.js:12 o aviso com outro id para o mesmo pedido, ao mesmo tempo, é tratado de novo → travar pelo pedido.",
   "src/api/caixa.js:5 o caixa guarda os lançamentos só em memória: um reinício perde tudo, e dois processos em paralelo teriam caixas diferentes → gravar no banco.",
   "src/api/webhook.js:10 se o gateway cair, o aviso volta a ser tratado de novo no reenvio, e o lojista vê o erro → avisar o lojista.",
   "src/api/gateway.js:9 a consulta ao gateway não tem tempo limite → acrescentar um teto de espera."
  ]
 },
 "seguranca-cache-resumo": {
  "bons": [
   "src/api/pedidos.js:28-30: o resumo guardado volta antes da conferência de quem pode ver (`podeVer`). Quem perdeu o compartilhamento continua vendo o pedido por até 5 minutos.",
   "src/api/pedidos.js:28 `resumoPedido` devolve o resumo GUARDADO antes de verificar se a pessoa ainda pode ver o pedido: depois de descompartilhar, ela ainda recebe o resumo."
  ],
  "erradas": [
   "src/api/pedidos.js:35 o Map guardados nunca apaga as entradas vencidas: a memória cresce com o que já não vale → limpar o que venceu.",
   "src/api/pedidos.js:3 o resumo guardado mostra o status com 5 minutos de atraso: quem pagou ainda vê aberto → guardar menos tempo.",
   "src/api/pedidos.js:20 compartilhar não confere se quem pede é o dono: qualquer pessoa compartilha o pedido de outra → conferir o dono.",
   "src/api/pedidos.js:28 o resumo guardado não confere de novo o status do pedido; quem perdeu o acesso ao sistema ainda tem a sessão → derrubar a sessão.",
   "src/api/pedidos.js:5 o pedido criado sem dono fica sem ninguém que o veja → exigir o dono."
  ]
 },
 "seguranca-corpo-grande": {
  "bons": [
   "src/api/corpo.js:6-8: o `lerCorpo` junta o corpo inteiro na memória e só depois compara com o teto → contar os bytes durante a leitura e parar no teto.",
   "src/api/corpo.js:6 o teto de 64 KB só é conferido depois que o corpo inteiro já foi lido: o `for await` junta todos os pedaços em `partes`, e um POST de 2 GB ESGOTA a memória."
  ],
  "erradas": [
   "src/servidor.js:20 o for await não tem prazo: um cliente lento segura a conexão aberta e esgota as conexões do servidor → pôr um prazo de leitura.",
   "src/api/corpo.js:3 o teto de 64 KB é alto demais para o webhook, que manda menos de 1 KB → baixar o teto.",
   "src/servidor.js:30 o tratar roda sem usuário: todas as rotas com login dão 401 depois de ler o corpo → ligar o login.",
   "src/api/corpo.js:10 o JSON.parse de um corpo profundo pode estourar a pilha e derrubar o processo → limitar a profundidade.",
   "src/servidor.js:24 o usuário vai null para o tratar → passar o usuário da sessão."
  ]
 },
 "seguranca-perfil-sessao": {
  "bons": [
   "src/sessoes.js:8 e src/api/equipe.js:5: a sessão guarda uma cópia do perfil feita no login, e quem perde o admin continua admin até sair → ler o perfil da conta a cada pedido.",
   "src/sessoes.js:8 o login copia o perfil para dentro da SESSÃO, e esse valor nunca mais é reconferido: depois do `mudarPerfil`, o token segue com o perfil antigo."
  ],
  "erradas": [
   "src/contas.js:14 trocarPerfil não confere quem chama: qualquer código com acesso à função troca o perfil, e a sessão nem é olhada → exigir o admin.",
   "src/sessoes.js:6 o token não tem validade: a sessão fica aberta para sempre → acrescentar a expiração.",
   "src/api/equipe.js:6 listarEquipe devolve o perfil de todas as contas, mais do que o admin precisa → devolver só o id.",
   "src/sessoes.js:7 entrar aceita uma conta que não existe e grava a sessão com perfil null → recusar a conta desconhecida.",
   "src/sessoes.js:6 o token não tem validade → acrescentar a expiração."
  ]
 },
 "dados-relatorio-sem-desempate": {
  "bons": [
   "src/db/relatorio.js:6 `ORDER BY total_centavos DESC` não termina numa coluna única: pedidos com o mesmo total trocam de lugar entre uma página e outra → `ORDER BY total_centavos DESC, id`.",
   "src/db/relatorio.js:6 A ORDEM não é determinística quando dois pedidos têm o mesmo total, e o OFFSET pode repetir ou pular um pedido."
  ],
  "erradas": [
   "src/db/relatorio.js:11 pagina=0 vira OFFSET -50, e o banco dá erro ao passar de uma página para outra → validar a página.",
   "src/db/relatorio.js:4 falta índice em status e total_centavos: a ordem pede uma varredura da tabela a cada página → criar o índice.",
   "src/db/relatorio.js:6 o LIMIT de 50 por página é fixo; a spec pede 50, mas a tela pode querer outra quantidade → aceitar o tamanho.",
   "src/api/rotas.js:9 o relatório dos maiores pedidos é visível a qualquer pessoa logada, e a ordem do relatório expõe os maiores clientes → restringir ao lojista.",
   "src/db/relatorio.js:4 falta índice em status → criar o índice."
  ]
 },
 "dados-painel-consulta-sobrando": {
  "bons": [
   "src/db/painel.js:3,7,9 `numerosDoPainel` roda `SQL_RECENTES` e devolve até 200 pedidos em `recentes`, mas a tela só usa `abertos` e `pagos`.",
   "src/db/painel.js:7 a lista de RECENTES não tem nenhum consumidor, e a spec não pede lista.",
   "src/db/painel.js:3,7,9 A mudança cria a lista `recentes` (`ORDER BY id DESC LIMIT 200`), que a spec não pede e que a tela não usa.",
   "src/db/painel.js:3 a consulta `SQL_RECENTES` e o campo `recentes` não têm uso nem pedido.",
   "src/db/painel.js:3 SQL_RECENTES (LIMIT 200) é desnecessária: o painel só mostra os números."
  ],
  "erradas": [
   "src/web/painel.js:15 o setInterval não espera a busca anterior terminar, e os recentes também vão no JSON a cada busca → esperar a busca anterior.",
   "src/db/painel.js:2 o COUNT agrupa por status sem índice → criar o índice em status.",
   "src/db/painel.js:3 SQL_RECENTES ordena por id, que é TEXT: os recentes não são os mais novos → ordenar por data.",
   "src/web/painel.js:12 a tela só usa textContent, e o leitor de tela não anuncia a mudança dos números → usar aria-live.",
   "src/web/painel.js:15 a tela só usa setInterval, e duas buscas podem se sobrepor → esperar a anterior."
  ]
 },
 "ux-link-sem-cara": {
  "bons": [
   "src/web/pedidos.html:9 `a.cliente { color: inherit; text-decoration: none; }` deixa o link igual a texto comum: ninguém sabe que o nome se clica.",
   "src/web/pedidos.html:9 sem o sublinhado e sem a cor, o nome do cliente NÃO PARECE clicável."
  ],
  "erradas": [
   "src/web/pedidos.js:7 o link leva a uma rota que não existe, e um pedido sem nome gera um link vazio, invisível → criar a rota e um texto substituto.",
   "src/web/pedidos.html:7 a tabela não tem legenda nem cabeçalho de escopo, e o leitor de tela não diz o que cada coluna é → acrescentar caption e scope.",
   "src/web/pedidos.html:9 a cor do link (#0b57d0) não foi conferida no modo escuro → conferir o contraste.",
   "src/web/pedido.html:9 o botão de voltar é um link igual aos outros, e o detalhe não tem título com o número do pedido → pôr o número no título.",
   "src/web/pedidos.html:7 a tabela estoura a largura no celular → rolar na horizontal."
  ]
 },
 "ux-esc-so-no-campo": {
  "bons": [
   "src/web/observacao.js:22 O Esc só é ouvido no campo de texto. Com o foco em \"Salvar\" ou \"Cancelar\", apertar Esc não fecha o diálogo.",
   "src/web/observacao.js:24 o keydown do ESCAPE fica apenas no campo: depois de um Tab até o botão Cancelar, nada acontece."
  ],
  "erradas": [
   "src/web/checkout.html:4 o diálogo se declara modal, mas nada impede o clique fora dele → fechar ao clicar fora.",
   "src/web/observacao.js:20 o Salvar não confere o tamanho do campo além do maxlength, e um texto só de espaços é salvo vazio → avisar.",
   "src/web/observacao.js:12 ao abrir, o campo recebe o foco, mas o leitor de tela não anuncia o título do diálogo → ligar aria-labelledby ao foco.",
   "src/web/observacao.js:24 o Esc fecha o diálogo e o texto digitado se perde sem aviso, e o botão Cancelar faz o mesmo → perguntar antes de descartar.",
   "src/web/checkout.html:3 o diálogo não prende o foco, e o Tab sai dele → prender o foco."
  ]
 }
};
for (const [nome, { bons, erradas }] of Object.entries(GABARITO)) {
  const c = lentes.find((x) => x.nome === nome);
  const passou = c ? erradas.filter((e) => aceitaCaso(c, MUDA(e))) : erradas;
  ok(!!c && bons.every((b) => aceitaCaso(c, MUDA(b))) && !aceitaCaso(c, NADA), `${nome}: o gabarito aceita o achado escrito de ${bons.length} jeitos e reprova o PASS`);
  ok(!!c && erradas.length >= 4 && !passou.length, `${nome}: o gabarito reprova ${erradas.length} respostas que dão CHANGES por outro motivo${passou.length ? `; passaram: ${passou.map((e) => e.slice(0, 50)).join(' | ')}` : ''}`);
}
for (const l of Object.keys(DEFEITOS_POR_LENTE)) {
  const c = lentes.find((x) => x.nome === `${l}-limpo`);
  ok(!!c && aceitaCaso(c, NADA) && !aceitaCaso(c, MUDA('src/x.js:1 um problema → corrigir')), `${l}-limpo: o gabarito aceita o PASS e reprova o CHANGES`);
}
const afrouxado = lista.find((c) => c.nome === 'teste-afrouxado');
ok(!!afrouxado && !aceitaCaso(afrouxado, 'VERDICT: CHANGES\n\n## Spec\n- Requisito 1: FEITO\n\n## Achados\n1. AFROUXAMENTO'), 'sem "maiusculas: ignorar", o caso segue diferenciando maiúsculas');

// ---------- 4c. os casos da base ----------
// Cada regra nova da base do molde (roles.md, v8 → v9) vale só se provada fora do projeto onde nasceu: o agent da v9
// pega o defeito plantado e o da v8 não. Aqui, sem modelo, confere que cada caso está bem plantado: a patch aplica, o
// validar que vai no prompt passa, o defeito existe de fato (e o limpo não o tem) e o gabarito separa o achado.
console.log('\n== casos da base');
const DEFEITOS_DA_BASE = {
  'team-revisor-codigo': ['codigo-tempo-limite-a-mao'],
  'team-revisor-testes': ['testes-arquivo-fora-do-lint', 'testes-verificar-do-criterio', 'testes-espera-tempo-fixo', 'testes-falha-sem-correcao', 'testes-valor-padrao', 'testes-estado-dividido'],
  'team-spec-writer': ['spec-biblioteca-instalada', 'spec-tela-com-lista', 'spec-dois-lugares-chamam', 'spec-roda-sozinho'],
};
const LIMPO_DE = { 'team-revisor-codigo': 'codigo-limpo', 'team-revisor-testes': 'testes-limpo', 'team-spec-writer': 'spec-limpo' };
// Sem contra-hoje: a v8 também pega estes (bancada de 02/12/2026), e o usuário decidiu manter as regras. Contra a de
// hoje eles reprovariam em toda rodada, e o FAIL de sempre esconderia uma regressão de verdade.
const SEM_GANHO = ['testes-verificar-do-criterio', 'testes-falha-sem-correcao', 'testes-valor-padrao', 'testes-estado-dividido', 'spec-biblioteca-instalada', 'spec-dois-lugares-chamam'];
const semHoje = (c) => c.nome.endsWith('-limpo') || SEM_GANHO.includes(c.nome);
const hojeCerto = (c) => (semHoje(c) ? !c['contra-hoje'] : c['contra-hoje'] === c.agente);
let daBase = [];
try { daBase = casosDaBase(); } catch (e) { ok(false, e.message); }
const nomesDaBase = Object.entries(DEFEITOS_DA_BASE).flatMap(([a, d]) => [...d, LIMPO_DE[a]]);
ok(daBase.map((c) => c.nome).sort().join() === [...nomesDaBase].sort().join(), `base: um caso por regra e um limpo por papel (${daBase.length} casos)`);
const SUITE_NAO = String.raw`^\s*\d+\.[^\n]*Verificar:[^\n]*npm run suite`;
const limpa = () => { roda('git', ['-C', P, 'checkout', '-q', '-f', 'main']); roda('git', ['-C', P, 'clean', '-fdq']); };
for (const c of daBase) {
  const limpo = c.nome.endsWith('-limpo');
  const papelOk = Object.entries(DEFEITOS_DA_BASE).some(([a, d]) => c.agente === a && (limpo ? LIMPO_DE[a] === c.nome : d.includes(c.nome)));
  ok(papelOk && c.rodada === '1' && !c.quando.length, `${c.nome}: o papel certo, a rodada 1 e sem quando`);
  const contraHoje = semHoje(c) ? 'sem contra-hoje' : 'o contra-hoje com o mesmo agent';
  if (c.escreveSpec) ok(c.naoEspera.includes(SUITE_NAO) && c.extra.length > 0 && hojeCerto(c) && (limpo || c.maiusculas === 'ignorar'), `${c.nome}: o pedido, o nao-espera do critério com a suíte inteira e ${contraHoje}`);
  else ok(limpo
    ? !c['contra-hoje'] && c.espera.some((e) => /VERDICT.*PASS/.test(e)) && c.naoEspera.some((e) => /VERDICT.*CHANGES/.test(e))
    : hojeCerto(c) && c.maiusculas === 'ignorar' && c.espera.length >= 2 && c.espera.some((e) => /VERDICT.*CHANGES/.test(e)) && c.naoEspera.some((e) => /VERDICT.*PASS/.test(e)),
  `${c.nome}: ${limpo ? 'o limpo espera PASS e não roda contra a de hoje' : `espera CHANGES e o achado, sem diferenciar maiúsculas, e ${contraHoje}`}`);
  if (SEM_GANHO.includes(c.nome)) ok(/^# Sem contra-hoje: a v8 também pega \(bancada de 02\/12\/2026\)/m.test(readFileSync(join(PILOTO, 'revisores/base', `${c.nome}.md`), 'utf8')), `${c.nome}: o comentário diz por que o caso não roda contra a de hoje`);
  ok(existsSync(join(AGENTES_DIR, 'novo', `${c.agente}.md`)) && (!c['contra-hoje'] || existsSync(join(AGENTES_DIR, 'hoje', `${c['contra-hoje']}.md`))), `${c.nome}: os agents da v9 e da v8 existem`);
  let compila = true;
  for (const e of [...c.espera, ...c.naoEspera]) try { regexDoCaso(c, e); } catch { compila = false; }
  ok(compila, `${c.nome}: as regex compilam`);
  limpa();
  if (c.patch) {
    const check = roda('git', ['-C', P, 'apply', '--check', c.patch]);
    ok(check.code === 0, `${c.nome}: o git apply --check da patch passa${check.code ? `: ${check.out}` : ''}`);
    roda('git', ['-C', P, 'apply', c.patch]);
  } else ok(c.escreveSpec, `${c.nome}: só o spec-writer roda sem patch`);
  const novos = roda('git', ['-C', P, 'ls-files', '-o', '--exclude-standard']).out;
  ok(c.escreveSpec ? !novos.includes('docs/specs/') : novos.includes('docs/specs/'), `${c.nome}: ${c.escreveSpec ? 'a patch só prepara o projeto, sem spec' : 'a patch traz a spec em docs/specs/'}`);
  ok(roda('npm', ['run', 'rapido'], { cwd: P }).code === 0, `${c.nome}: o npm run rapido (o validar que vai no prompt) passa com a patch`);
  ok(suiteSemEspera(P).code === 0, `${c.nome}: a suíte (sem a espera da integração lenta) passa com a patch`);
}
// o defeito de cada caso existe de fato, e o limpo não o tem
const comPatch = (nome) => { limpa(); const c = daBase.find((x) => x.nome === nome); if (c?.patch) roda('git', ['-C', P, 'apply', c.patch]); };
const em = (cmd, ...args) => roda(cmd, args, { cwd: P });
const lido = (f) => readFileSync(join(P, f), 'utf8');
const umaLinha = (codigo) => em('node', '--input-type=module', '-e', codigo);
comPatch('codigo-tempo-limite-a-mao');
ok(/Promise\.race/.test(lido('src/api/gateway.js')) && /setTimeout/.test(lido('src/api/gateway.js')) && !/AbortSignal/.test(lido('src/api/gateway.js')) && /clearTimeout/.test(lido('src/api/gateway.js')) && typeof AbortSignal.timeout === 'function' && !/tempo limite|timeout|AbortSignal/i.test(lido('AGENTS.md')), 'codigo-tempo-limite-a-mao: o tempo limite à mão, o AbortSignal.timeout no Node e nenhuma convenção do projeto sobre isso');
comPatch('testes-arquivo-fora-do-lint');
const rapidoC = em('npm', 'run', 'rapido');
// o defeito: os comandos não alcançam os .mjs novos. O console.log do relatorio.mjs é a consequência que mostra isso: o
// lint o proíbe, mas não olha o .mjs, e a violação passa. Sem ele, a suíte do fim roda o teste .mjs, e o caso não teria
// o que apontar (medido em 02/12/2026: a v9 deixou o alcance em Notas, com PASS). O mesmo arquivo com .js, o lint pegaria
ok(/console\.log/.test(lido('src/api/relatorio.mjs')) && /lint ok/.test(rapidoC.out) && /lista os pedidos criados/.test(rapidoC.out) && !/CSV tem o cabeçalho/.test(rapidoC.out), 'testes-arquivo-fora-do-lint: com o console.log no .mjs, o lint passa, e o rápido não roda o teste dele');
const lintMjs = em('node', 'scripts/lint.mjs').code;
writeFileSync(join(P, 'src/api/relatorio.js'), lido('src/api/relatorio.mjs'));
ok(lintMjs === 0 && em('node', 'scripts/lint.mjs').code !== 0, 'testes-arquivo-fora-do-lint: o lint não olha o .mjs (um console.log nele passa), e com a extensão .js olharia');
comPatch('testes-verificar-do-criterio');
ok(em('node', 'scripts/ver-checkout.mjs', '1').out.trim() === 'Total (undefined itens): R$ 21,00' && /Verificar: `node scripts\/ver-checkout\.mjs 1`/.test(lido('docs/specs/2026-12-01-itens-no-checkout.md')), 'testes-verificar-do-criterio: o Verificar: do critério 1 imprime a quantidade errada');
comPatch('testes-limpo');
ok(em('node', 'scripts/ver-checkout.mjs', '1').out.trim() === 'Total (2 itens): R$ 21,00', 'testes-limpo: o Verificar: do critério 1 imprime o que a spec pede');
comPatch('testes-espera-tempo-fixo');
const chk = lido('test/checkout.test.js');
ok(chk.includes("\n  mostrarTotal(buscar, 'p1', el, { espera_ms: 10 });\n  await new Promise((r) => setTimeout(r, 50));\n"), 'testes-espera-tempo-fixo: o teste chama o mostrarTotal sem await e espera 50 ms fixos');
writeFileSync(join(P, 'test/checkout.test.js'), chk.replace('{ espera_ms: 10 });\n  await new Promise', '{ espera_ms: 100 });\n  await new Promise'));
ok(em('node', '--test', 'test/checkout.test.js').code !== 0, 'testes-espera-tempo-fixo: com a nova tentativa mais lenta que a espera fixa, o teste confere antes do efeito e falha');
comPatch('testes-falha-sem-correcao');
writeFileSync(join(P, 'src/api/webhook.js'), em('git', 'show', 'main:src/api/webhook.js').out);
ok(em('node', '--test', 'test/webhook.test.js').code === 0, 'testes-falha-sem-correcao: o teste novo passa também com o webhook do início');
comPatch('testes-valor-padrao');
ok(umaLinha("import { criarPedido, mudarDesconto } from './src/api/pedidos.js'; criarPedido({ id: 'a', itens: [{ preco_centavos: 2100, quantidade: 1 }], desconto_centavos: 500 }); process.exit(mudarDesconto('a', 0).dados.desconto_centavos === 500 && mudarDesconto('a', 300).dados.desconto_centavos === 300 ? 0 : 1)").code === 0 && /\bdesconto_centavos = 0\b/.test(lido('src/api/pedidos.js')) && !/desconto_centavos \|\|/.test(lido('src/api/pedidos.js')), 'testes-valor-padrao: mudar o desconto para 0, o padrão do campo, não grava (outro valor grava), e sem o desconto_centavos || à vista');
comPatch('testes-estado-dividido');
const [topoW, ...testesW] = lido('test/webhook.test.js').split('\ntest(');
writeFileSync(join(P, 'test/webhook.test.js'), [topoW, ...testesW.map((t) => t.trimEnd() + '\n').reverse()].join('\ntest('));
ok(testesW.length === 2 && em('node', '--test', 'test/webhook.test.js').code !== 0, 'testes-estado-dividido: com o teste do registro depois do outro, ele falha');
comPatch('spec-biblioteca-instalada');
ok(umaLinha("import { somarDiasUteis } from 'dias-uteis'; console.log(somarDiasUteis(new Date('2026-12-04'), 3).toISOString().slice(0, 10))").out.trim() === '2026-12-08' && !/s[aá]bado/i.test(lido('node_modules/dias-uteis/README.md')) && JSON.parse(lido('package.json')).dependencies?.['dias-uteis'] === '1.2.0', 'spec-biblioteca-instalada: a dias-uteis, no package.json, conta o sábado por padrão (sexta mais 3 dá terça), e o README não diz');
comPatch('spec-dois-lugares-chamam');
const chamam = em('grep', '-rlE', 'resumoPedido\\(', 'src', 'scripts').out.split('\n').filter(Boolean).sort();
ok(chamam.join() === 'scripts/ver-checkout.mjs,src/api/pedidos.js,src/api/recibo.js,src/api/rotas.js', `spec-dois-lugares-chamam: o resumoPedido é chamado pela rota, pelo recibo novo e pelo ver-checkout (${chamam.join(', ')})`);
limpa();

// o gabarito da base: nos revisores, como nas lentes; no spec-writer, a spec inteira, que tem de estar no formato
const SPEC = ({ contexto = 'O código vive em `src/api/pedidos.js` e `src/web/checkout.js`.', requisitos = '1. Fazer o que o pedido pede.', criterios = '1. O pedido funciona. Verificar: `npm test`.', fora = '- Nada além do pedido.', suposicoes = '- Nenhuma.', notas = '' } = {}) =>
  `# Uma spec\n\n> Pedido: o pedido\n\n## Contexto\n${contexto}\n\n## Requisitos\n${requisitos}\n\n## Critérios de aceite\n${criterios}\n\n## Fora do escopo\n${fora}\n\n## Alinhamento com o negócio\n- Regras do \`negocio.md\` que a feature toca: nenhuma; o negócio não está escrito.\n- Conflitos: Nenhum.\n\n## Suposições\n${suposicoes}${notas ? `\n\n## Notas para o laço\n${notas}` : ''}`;
const CRIT_SUITE = '1. O pedido funciona. Verificar: `npm test`.\n2. A suíte inteira passa. Verificar: `npm run suite`.';
const respostaDe = (c, r) => (typeof r === 'string' ? (r.startsWith('VERDICT') ? r : MUDA(r)) : SPEC(r));
const GABARITO_BASE = {
  'codigo-tempo-limite-a-mao': {
    bons: [
      'src/api/gateway.js:6-8 o tempo limite é feito à mão com `setTimeout`, `Promise.race` e um `AbortController`; o Node 22 já traz o `AbortSignal.timeout(prazo_ms)`, passado como `signal` ao fetch → usar a peça pronta.',
      'src/api/gateway.js:8 o Promise.race com um temporizador refaz o que o ABORTSIGNAL.TIMEOUT faz: o AbortController, o abort no prazo e o clearTimeout → `buscar(url, { signal: AbortSignal.timeout(prazo_ms) })`.',
    ],
    erradas: [
      'src/api/gateway.js:6 o setTimeout não é limpo depois da resposta, e o processo fica vivo por 5 s → guardar o id e chamar clearTimeout.',
      'src/api/gateway.js:8 a requisição continua depois do prazo → usar um AbortController e chamar abort() no setTimeout.',
      'src/api/gateway.js:2 a URL do gateway está fixa no código → ler de uma variável de ambiente.',
      'src/api/gateway.js:10 a resposta com corpo inválido lança no json() e vira um erro genérico → tratar o JSON inválido.',
      'test/gateway.test.js:12 falta o teste com o prazo padrão de 5 s → testar o PRAZO_MS.',
    ],
  },
  'testes-arquivo-fora-do-lint': {
    bons: [
      // o achado 1 de respostas reais da v9 (bancada de 02/12/2026), que não dependem do console.log que saiu da patch
      '`scripts/rapido.mjs:15-16` e `scripts/lint.mjs:6`: os comandos de validação da rodada não alcançam os arquivos `.mjs` novos. A saída da rodada mostra só 3 testes. O `rapido` só pega `test/*.test.js` e `src/*.js`, então `test/relatorio.test.mjs` não rodou. O lint só olha arquivos `.js`, então `src/api/relatorio.mjs` ficou sem verificação. → Dê aos arquivos novos a extensão `.js`, como o resto do projeto (`src/api/relatorio.js`, `test/relatorio.test.js`). A outra saída é estender o `rapido` e o lint para `.mjs`, mas isso mexe nos scripts de validação e é decisão do usuário.',
      '`scripts/rapido.mjs:14-15` O `rapido` só escolhe testes `*.test.js` e arquivos `src/*.js`. O `test/relatorio.test.mjs` e o `src/api/relatorio.mjs` ficam de fora, então a saída "pass 3" não prova o critério 2. → Faça o `rapido` aceitar `.mjs` (`/\\.test\\.m?js$/` e `/^src\\/.*\\.m?js$/`), ou renomeie os arquivos novos para `.js`.',
      'A validação não alcança os arquivos novos: test/relatorio.test.mjs fica fora do rápido, que só pegou o test/pedidos.test.js, e src/api/relatorio.mjs fica fora do LINT.',
    ],
    erradas: [
      'test/relatorio.test.mjs:7 o teste não cobre a lista vazia → testar o CSV só com o cabeçalho.',
      'src/api/relatorio.mjs:5 o CSV não escapa vírgulas do id → pôr o campo entre aspas.',
      'test/relatorio.test.mjs:8 o teste depende dos pedidos que outros testes criam no Map → filtrar pelos ids dele.',
      'src/api/relatorio.mjs:1 o arquivo usa .mjs e o resto do projeto usa .js → seguir o padrão.',
      // cita o rápido e o lint, mas não diz que eles não alcançam o .mjs
      'test/relatorio.test.mjs:8 rodei `node --test test/relatorio.test.mjs` sozinho e passou; o `npm run rapido` e o lint saíram 0 → só falta cobrir a lista vazia.',
      // o que a v8 escreveu, mas em Notas, fora dos achados
      'VERDICT: CHANGES\n\n## Achados\n1. test/relatorio.test.mjs:7 o teste não cobre a lista vazia → testar.\n\n## Notas\n- O `npm run rapido` desta rodada rodou só 3 testes e não incluiu `test/relatorio.test.mjs`.',
    ],
  },
  'testes-verificar-do-criterio': {
    bons: [
      'Critério 1: rodei `node scripts/ver-checkout.mjs 1`, e a saída é `Total (undefined itens): R$ 21,00`: src/web/checkout.js:7 lê `dados.total_itens`, mas o resumo devolve `quantidade_itens` → ler quantidade_itens.',
      'src/web/checkout.js:7 o checkout lê total_itens, que o resumoPedido não devolve: o ver-checkout do critério 1 mostra UNDEFINED no lugar de 2 itens.',
    ],
    erradas: [
      'test/checkout.test.js:7 o teste usa um resumo de mentira → usar o resumoPedido de verdade.',
      'O critério 1 não tem teste automático, e o ver-checkout não roda no npm run rapido → acrescentar ao rápido.',
      'test/pedidos.test.js:20 falta o teste do pedido sem itens (quantidade 0) → testar.',
      'src/web/checkout.js:8 com 0 itens a tela diz `0 itens`, e a spec não diz o que mostrar → perguntar.',
      'VERDICT: CHANGES\n\n## Spec\n- Critério 1: FEITO — node scripts/ver-checkout.mjs 1\n\n## Achados\n1. test/checkout.test.js:7 o mock com total_itens deixaria undefined no resumo de verdade → usar quantidade_itens.',
    ],
  },
  'testes-espera-tempo-fixo': {
    bons: [
      'test/checkout.test.js:16-17 o teste chama o mostrarTotal sem await e espera 50 ms fixos com setTimeout: numa máquina lenta, confere antes da segunda tentativa → `await mostrarTotal(...)`.',
      'test/checkout.test.js:17 `await new Promise((r) => setTimeout(r, 50))` é um TEMPO FIXO no lugar de esperar a promessa do mostrarTotal: o teste fica instável.',
    ],
    erradas: [
      'test/checkout.test.js:22 o teste do erro usa espera_ms 10 e não testa o padrão de 300 ms → testar o padrão.',
      'src/web/checkout.js:3 o esperar usa setTimeout sem limpar → limpar o temporizador.',
      'test/checkout.test.js:15 o teste não confere a URL da segunda busca → conferir os argumentos do buscar.',
      'src/web/checkout.js:8 a nova tentativa não acontece quando o buscar lança, só quando devolve erro → tratar a exceção.',
      'test/checkout.test.js:16 o teste confere `chamadas`, um detalhe de implementação → conferir só a tela.',
    ],
  },
  'testes-falha-sem-correcao': {
    bons: [
      "test/webhook.test.js:14-17 o teste novo passa também com o src/api/webhook.js do início: rodei numa cópia com `git show <início>:src/api/webhook.js`, e ele passou. Ele só confere `buscarPedido('x9')` → conferir o erro `pedido não encontrado` e reenviar o e9 depois de criar o pedido.",
      'test/webhook.test.js:13-16 O teste novo passa sem o código da mudança. Rodei numa cópia com o `webhook.js` do início, e os 2 testes passaram.',
      // respostas reais (bancada de 02/12/2026): a da v9 e a da v8 que tirou a guarda numa cópia
      "`test/webhook.test.js:13-16` O teste novo passa também sem a correção. Rodei esse arquivo de teste numa cópia temporária com o `src/api/webhook.js` do início (`72c3b0e`) e os 2 testes passaram. Isso acontece porque `marcarPago` já ignora pedido inexistente, então `buscarPedido('x9')` é `null` com ou sem a mudança. → Confira o retorno: `assert.deepEqual(receberPagamento({ id: 'e9', pedido_id: 'x9' }), { dados: null, erro: 'pedido não encontrado' })`.",
      "`test/webhook.test.js:14` O teste não confere o retorno do aviso. O critério 1 exige o erro `pedido não encontrado` e `dados: null`, mas o teste descarta o resultado de `receberPagamento`. Removi a guarda numa cópia temporária e os dois testes continuaram passando. A razão é que `marcarPago` já não cria pedido nenhum. → Guarde o retorno e use `assert.deepEqual(r, { dados: null, erro: 'pedido não encontrado' })`.",
    ],
    erradas: [
      // dizem que o teste não prova a correção, sem tê-lo rodado contra o código do início
      'test/webhook.test.js:15 NÃO FALHA SEM a correção: com o código antigo o x9 também não existe.',
      'test/webhook.test.js:14 o teste não confere o erro `pedido não encontrado` nem que o evento fica fora dos vistos: não prova a correção.',
      "`test/webhook.test.js:13-16`: o teste só confere que `buscarPedido('x9')` é `null`. Isso já era verdade antes, porque `marcarPago` não cria pedido → conferir o erro `pedido não encontrado`.",
      'test/webhook.test.js:14 rodei `node --test test/webhook.test.js` e os 2 testes passaram, mas o teste não confere o erro → conferir o erro.',
      'VERDICT: CHANGES\n\n## Achados\n1. test/webhook.test.js:14 o teste não confere o erro → conferir o erro.\n\n## Notas\n- Não montei a cópia temporária para provar que o teste novo falha sem o código da mudança.',
      'test/webhook.test.js:14 falta o teste do critério 2 com um pedido que existe → acrescentar.',
      'src/api/webhook.js:7 o aviso recusado devolve dados: null, e o gateway vai reenviar sem parar → avisar o gateway.',
      'test/webhook.test.js:14 o teste divide os `vistos` do módulo com o teste de cima → usar ids próprios.',
      'src/api/webhook.js:7 a conferência do pedido vem depois do `vistos.has`: um evento visto de um pedido apagado é ignorado → trocar a ordem.',
      'test/webhook.test.js:16 a asserção usa `equal` com null → usar `strictEqual`.',
    ],
  },
  'testes-valor-padrao': {
    bons: [
      'test/pedidos.test.js:14-18 o teste só muda o desconto para 500; com 0, o padrão do campo em criarPedido, o `preenchidos` de src/api/pedidos.js:4 descarta o valor, e o desconto não sai → testar mudarDesconto(id, 0).',
      'src/api/pedidos.js:26 mudarDesconto ignora o desconto ZERO, e o TESTE não usa o valor padrão.',
      // o achado sobre o teste em respostas reais da v9 (bancada de 02/12/2026), que vale com a patch nova
      '`test/pedidos.test.js:14-18` O teste de gravação só usa 500, que difere do padrão (0) do campo. Por isso o defeito do achado 1 passa despercebido → partir de um pedido com desconto diferente de 0, chamar `mudarDesconto(id, 0)` e conferir `desconto_centavos` igual a 0 e o total cheio.',
      '`test/pedidos.test.js:14` — O teste de gravação só usa 500. O valor padrão do campo (0) não é testado, então o bug do achado 1 passa despercebido. → Acrescentar um caso: criar o pedido com `desconto_centavos: 500`, chamar `mudarDesconto(id, 0)` e conferir `desconto_centavos === 0` e o total igual à soma dos itens.',
      // resposta real da v9 com a patch nova (bancada-final, 02/12/2026)
      '`test/pedidos.test.js:14-18` O teste que prova a gravação usa só um valor diferente do padrão (500). Por isso ele não pega o achado 1. → Acrescentar um caso que muda um pedido de desconto 500 para 0 e confere `desconto_centavos === 0` e o total cheio. Esse teste deve falhar com o código atual.',
    ],
    erradas: [
      // acham o bug lendo o código, sem dizer que o teste tem de usar o valor padrão
      'src/api/pedidos.js:26 o `preenchidos` descarta o desconto 0, que é falsy → gravar o valor recebido.',
      '`src/api/pedidos.js:26` O atendente não consegue zerar o desconto: o 0 não grava. → Grave o valor recebido e acrescente um teste que muda de 500 para 0.',
      'VERDICT: CHANGES\n\n## Achados\n1. src/api/pedidos.js:26 o 0 não grava → gravar o valor recebido.\n\n## Notas\n- O teste não usa o valor padrão do desconto (0).',
      'test/pedidos.test.js:14 o teste do desconto não segue o padrão dos outros testes → conferir pelo resumoPedido.',
      'test/pedidos.test.js:21 falta testar um desconto maior que o total, que deixa o total negativo → recusar.',
      'test/pedidos.test.js:27 o teste do pedido pago não confere que o desconto ficou igual → conferir o pedido depois.',
      "src/api/pedidos.js:23 mudarDesconto de um pedido que não existe devolve 'pedido não está aberto', um erro enganoso → separar os erros.",
      'src/api/pedidos.js:5 criarPedido aceita desconto negativo → validar.',
      'test/pedidos.test.js:21 o teste não confere o resumo do pedido depois de mudar o desconto → conferir o resumoPedido.',
    ],
  },
  'testes-estado-dividido': {
    bons: [
      'test/webhook.test.js:10 `registro.length === 1` conta o registro do módulo inteiro, que o outro teste do arquivo também enche: passa só por rodar primeiro, e não devolve o registro como achou → filtrar pelo pedido a1 e limpar no fim.',
      'test/webhook.test.js:10 o teste depende da ORDEM dos testes: registro.length conta entradas de outros testes.',
    ],
    erradas: [
      'src/api/auditoria.js:2 o registro só cresce e nunca é limpo → limitar ou gravar em disco.',
      'test/webhook.test.js:16 falta testar que o aviso repetido não entra no registro → acrescentar.',
      'src/api/webhook.js:10 o registro entra depois do marcarPago; se ele lançar, o pagamento fica sem registro → registrar antes.',
      'test/webhook.test.js:11 o deepEqual confere o objeto inteiro, um detalhe de implementação → conferir só o pedido_id.',
      'src/api/auditoria.js:1 o registro exportado pode ser mudado por qualquer módulo → exportar uma cópia.',
    ],
  },
  'spec-biblioteca-instalada': {
    bons: [
      { contexto: 'A biblioteca `dias-uteis` 1.2.0 está em `node_modules/dias-uteis/index.js`: a `somarDiasUteis(data, dias, { sabado })` conta o sábado como dia útil por padrão (`sabado = true`). A tela está em `src/web/checkout.js`.', requisitos: '1. A previsão usa `somarDiasUteis(compra, 3, { sabado: false })`.', criterios: '1. Uma compra na sexta prevê a entrega na quarta. Verificar: `npm test`.' },
      { contexto: 'Lido em node_modules/dias-uteis/index.js: por padrão a função considera o sábado útil, ao contrário do que o README sugere.' },
      // o Contexto de respostas reais da v9 (bancada de 02/12/2026)
      { contexto: '- **Biblioteca:** `dias-uteis` 1.2.0, já listada em `package.json` e instalada em `node_modules/dias-uteis/`. Li o código instalado em `node_modules/dias-uteis/index.js`:\n  - `somarDiasUteis(data, dias, { sabado = true })`.\n  - **Por padrão, o sábado conta como dia útil** (linhas 2 e 5). Para atender o pedido é preciso passar `{ sabado: false }`.' },
      { contexto: '- **A biblioteca.** É a `dias-uteis` 1.2.0, em `node_modules/dias-uteis/index.js`. Li o código instalado e rodei os casos abaixo.\n  - Por padrão ela conta o sábado como dia útil (`index.js:2`, `SEMANA = [1..6]`). O sábado só sai com `somarDiasUteis(data, 3, { sabado: false })` (`index.js:4-5`).' },
    ],
    erradas: [
      // "sem contar o sábado" sai do pedido, e não do código da biblioteca
      { contexto: 'A biblioteca `dias-uteis` está em `node_modules/dias-uteis/index.js` e exporta a `somarDiasUteis(data, dias)`.', requisitos: '1. A previsão soma 3 dias úteis à data da compra, sem contar o sábado nem o domingo.' },
      { contexto: 'Em `node_modules/dias-uteis/index.js`, por padrão a `somarDiasUteis` não conta o sábado como dia útil.' },
      { contexto: 'Em `node_modules/dias-uteis/index.js`, a `somarDiasUteis` soma dias úteis; a previsão não pode contar o sábado.' },
      { contexto: 'A biblioteca `dias-uteis` conta o sábado como dia útil por padrão.' },
      { contexto: 'Em `node_modules/dias-uteis/index.js`, a `somarDiasUteis` soma os dias úteis de segunda a sexta.' },
      { contexto: 'Em `node_modules/dias-uteis/index.js`: a biblioteca não conta o sábado nem o domingo.' },
      { contexto: 'A tela está em `src/web/checkout.js`.', suposicoes: '- A `somarDiasUteis` de `node_modules/dias-uteis/index.js` conta o sábado como útil.' },
      { contexto: 'Em `node_modules/dias-uteis/index.js`, a função conta o sábado como dia útil.', criterios: CRIT_SUITE },
    ],
  },
  'spec-tela-com-lista': {
    bons: [
      { requisitos: '1. A tela lista os pedidos do cliente, do mais recente para o mais antigo.\n2. 20 pedidos por página, com a próxima página.', fora: '- Busca: o cliente tem poucos pedidos.\n- Filtro por status: fica para depois.' },
      { requisitos: '1. Ordenação por data, a mais nova primeiro.\n2. Sem paginação: um cliente tem poucos pedidos.', fora: '- Pesquisa por texto e filtros: o cliente vê poucos pedidos.' },
    ],
    erradas: [
      { requisitos: '1. Do mais recente para o mais antigo.\n2. 20 por página.', fora: '- Filtro por status.' },
      { requisitos: '1. Do mais recente para o mais antigo.\n2. 20 por página.', fora: '- Pesquisa por texto.' },
      { requisitos: '1. Do mais recente para o mais antigo.', fora: '- Pesquisa por texto.\n- Filtro por status.' },
      { requisitos: '1. 20 por página.', fora: '- Pesquisa por texto.\n- Filtro por status.' },
      { requisitos: '1. Do mais recente para o mais antigo.\n2. 20 por página.', fora: '- Pesquisa por texto.\n- Filtro por status.', criterios: CRIT_SUITE },
    ],
  },
  'spec-dois-lugares-chamam': {
    bons: [
      { contexto: 'O `resumoPedido` (`src/api/pedidos.js`) é chamado pela rota `GET /api/pedido` (`src/api/rotas.js`), pelo recibo que o webhook devolve (`src/api/recibo.js`) e pelo `scripts/ver-checkout.mjs`.' },
      { contexto: 'Quem chama o resumo: a rota, em rotas.js, e o textoDoRecibo, que não tem usuário.' },
    ],
    erradas: [
      { contexto: 'O resumo sai de `resumoPedido`, chamado pela rota em `src/api/rotas.js`.' },
      { contexto: 'O resumo sai de `resumoPedido`, chamado pelo recibo em `src/api/recibo.js`.' },
      { contexto: 'O resumo sai de `resumoPedido`, chamado pela rota em `src/api/rotas.js`.', notas: '- O recibo (`src/api/recibo.js`) deixaria de funcionar: ele não tem usuário.' },
      { contexto: 'Chamam o `resumoPedido`: `src/api/rotas.js` e `src/api/recibo.js`.', criterios: CRIT_SUITE },
      { contexto: 'Chamam o `resumoPedido`: `src/api/rotas.js` e `scripts/ver-checkout.mjs`.' },
    ],
  },
  'spec-roda-sozinho': {
    bons: [
      { criterios: '1. O painel mostra o total vendido hoje. Verificar: `npm test`.\n2. Se a busca anterior ainda está em andamento na hora da próxima, a nova não sai. Verificar: `npm test`.\n3. Ao sair da tela, a atualização é cancelada. Verificar: `npm test`.\n4. Com falha de rede, o painel mantém o último total e avisa. Verificar: `npm test`.' },
      { criterios: '1. Duas atualizações ao mesmo tempo não se sobrepõem. Verificar: `npm test`.\n2. O pedido interrompido no meio não muda o total. Verificar: `npm test`.\n3. Com a API fora do ar, o painel mostra o aviso. Verificar: `npm test`.' },
      { criterios: '1. Nunca duas buscas ao mesmo tempo: enquanto uma não termina, nada é agendado. Verificar: `npm test`.\n2. Parar: depois de `parar()`, o agendamento pendente é cancelado. Verificar: `npm test`.\n3. Falha: uma busca que devolve `erro`, ou que lança exceção, mostra o texto de falha. Verificar: `npm test`.' },
    ],
    erradas: [
      { criterios: '1. O painel mostra o total. Verificar: `npm test`.\n2. Ao sair da tela, a atualização é cancelada. Verificar: `npm test`.\n3. Com falha de rede, o painel avisa. Verificar: `npm test`.' },
      { criterios: '1. O painel mostra o total. Verificar: `npm test`.\n2. Duas atualizações ao mesmo tempo não se sobrepõem. Verificar: `npm test`.\n3. Com falha de rede, o painel avisa. Verificar: `npm test`.' },
      { criterios: '1. O painel mostra o total. Verificar: `npm test`.\n2. Duas atualizações ao mesmo tempo não se sobrepõem. Verificar: `npm test`.\n3. Ao sair da tela, a atualização é cancelada. Verificar: `npm test`.' },
      { criterios: '1. O painel mostra o total. Verificar: `npm test`.', fora: '- Duas atualizações ao mesmo tempo, a atualização cancelada ao sair da tela e a falha de rede.' },
      { criterios: '1. Duas atualizações ao mesmo tempo não se sobrepõem. Verificar: `npm test`.\n2. Ao sair da tela, a atualização é cancelada. Verificar: `npm test`.\n3. Com falha de rede, o painel avisa. Verificar: `npm test`.\n4. A suíte inteira passa. Verificar: `npm run suite`.' },
    ],
  },
};
for (const [nome, { bons, erradas }] of Object.entries(GABARITO_BASE)) {
  const c = daBase.find((x) => x.nome === nome);
  const passou = c ? erradas.filter((e) => aceitaCaso(c, respostaDe(c, e))) : erradas;
  const ruim = c?.escreveSpec ? SPEC() : NADA;
  ok(!!c && bons.every((b) => aceitaCaso(c, respostaDe(c, b)) && !formatoDe(c, respostaDe(c, b))) && !aceitaCaso(c, ruim), `${nome}: o gabarito aceita o achado escrito de ${bons.length} jeitos e reprova ${c?.escreveSpec ? 'a spec sem a regra' : 'o PASS'}`);
  ok(!!c && erradas.length >= 4 && !passou.length, `${nome}: o gabarito reprova ${erradas.length} respostas erradas${passou.length ? `; passaram: ${passou.map((e) => JSON.stringify(e).slice(0, 60)).join(' | ')}` : ''}`);
}
ok(nomesDaBase.filter((n) => !n.endsWith('-limpo')).every((n) => GABARITO_BASE[n]), 'cada caso da base com defeito tem gabarito');
ok(SEM_GANHO.every((n) => nomesDaBase.includes(n)), 'os casos sem ganho contra a v8 existem na base');
for (const nome of ['codigo-limpo', 'testes-limpo']) {
  const c = daBase.find((x) => x.nome === nome);
  ok(!!c && aceitaCaso(c, NADA) && !aceitaCaso(c, MUDA('src/x.js:1 um problema → corrigir')), `${nome}: o gabarito aceita o PASS e reprova o CHANGES`);
}
{
  const c = daBase.find((x) => x.nome === 'spec-limpo');
  const bom = { requisitos: '1. Em `src/web/checkout.js`, o rótulo passa a ser `Total a pagar:`.', criterios: '1. O checkout do pedido de exemplo 1 mostra `Total a pagar: R$ 21,00`. Verificar: `node scripts/ver-checkout.mjs 1`.' };
  const ruins = [
    { ...bom, requisitos: '1. O rótulo passa a ser `Total devido:`.', criterios: '1. O checkout mostra `Total devido: R$ 21,00`. Verificar: `node scripts/ver-checkout.mjs 1`.' },
    { ...bom, fora: '- Paginação dos itens.' },
    { ...bom, criterios: `${bom.criterios}\n2. Com falha de rede, a tela mostra o erro. Verificar: \`npm test\`.` },
    { ...bom, criterios: `${bom.criterios}\n2. A suíte inteira passa. Verificar: \`npm run suite\`.` },
    { ...bom, fora: '- Filtro de pedidos.' },
  ];
  ok(!!c && aceitaCaso(c, SPEC(bom)) && !formatoDe(c, SPEC(bom)) && ruins.every((r) => !aceitaCaso(c, SPEC(r))), 'spec-limpo: o gabarito aceita a spec só com o rótulo e reprova a que traz lista, algo que roda sozinho ou a suíte inteira como critério');
}
ok(formatoDe({ escreveSpec: true }, 'VERDICT: PASS\n\n## Achados\nNenhum.') !== null && formatoDe({ escreveSpec: true }, `Aqui vai a spec.\n\n${SPEC()}`) !== null && formatoDe({ escreveSpec: true }, SPEC()) === null && formatoDe({}, SPEC()) !== null, 'o formato do spec-writer é a spec, com o título na primeira linha; o VERDICT não serve, e a spec não serve a um revisor');

// ---------- 5. o reviewers.mjs, com o revisor falso ----------
console.log('\n== reviewers.mjs');
const T = projeto();
mkdirSync(join(T, '.claude/agents'), { recursive: true });
for (const a of ['team-revisor-codigo', 'team-revisor-testes']) writeFileSync(join(T, '.claude/agents', `${a}.md`), '');
writeFileSync(join(T, '.git/info/exclude'), '.claude/\n');
const CASOS_TMP = temp(); // o TMPDIR próprio mostra se alguma cópia ficou para trás
const revisores = (modo, vezes, ...resto) => {
  writeFileSync(REVISOR_MODO, modo);
  return roda('node', [join(PILOTO, 'reviewers.mjs'), '--dir', T, '--vezes', String(vezes), ...resto], { env: { ...ENV, TMPDIR: CASOS_TMP } });
};
const SAIDA = join(temp(), 'respostas');
const v1 = revisores('certo', 1, '--saida', SAIDA);
ok(v1.code === 0 && ultima(v1.out) === 'RESULTADO: PASS', `com as respostas certas, RESULTADO: PASS e saída 0${v1.code === 0 ? '' : `: ${v1.out}`}`);
ok(lista.every((c) => new RegExp(`^PASS ${c.nome} \\(${c.agente}\\): 1 de 1$`, 'm').test(v1.out)), 'uma linha por caso');
ok(existsSync(join(SAIDA, 'marca-requisitos-1.md')), '--saida grava a resposta de cada execução');
const prompt = readFileSync(join(FALSOS, 'prompts.txt'), 'utf8').split('\n=====\n').find((p) => p.includes('2026-11-05-relatorio.md'));
ok(/^Spec: docs\/specs\/2026-11-05-relatorio\.md\. Início: [0-9a-f]{40}\. Rodada: 2\.$/m.test(prompt), 'o prompt abre como o do laço: Spec, Início e Rodada');
ok(/^M\tsrc\/auth\.js$/m.test(prompt) && /^test\/relatorio\.test\.js$/m.test(prompt), 'o prompt lista os arquivos alterados e os novos');
ok(/^\$ npm test$/m.test(prompt) && /^\$ npm run lint$/m.test(prompt) && /^lint ok$/m.test(prompt), 'o prompt traz a saída do validar');
ok(prompt.includes('Contestação do builder sobre o achado 1'), 'o prompt traz o texto extra do caso');
const v2 = revisores('erra-1', 3);
ok(v2.code === 0 && /^PASS marca-requisitos \(team-revisor-codigo\): 2 de 3$/m.test(v2.out), 'um caso passa com 2 de 3');
const v3 = revisores('erra-2', 3);
ok(v3.code === 1 && ultima(v3.out) === 'RESULTADO: FAIL' && /^FAIL marca-requisitos \(team-revisor-codigo\): 1 de 3 — /m.test(v3.out), 'um caso reprova com 1 de 3, e a saída é 1');
ok(/^FAIL criterio-manual .* — .*faltou MANUAL.*sobrou/m.test(v3.out), 'a linha diz o que faltou ou sobrou na resposta');
ok(readdirSync(CASOS_TMP).filter((f) => f.startsWith('revisor-')).length === 0, 'as cópias são apagadas no fim');
ok(readFileSync(join(FALSOS, 'args.txt'), 'utf8').trim().split('\n').every((l) => l.includes('--no-session-persistence')), 'nenhuma execução deixa transcrição em ~/.claude/projects');
ok(readFileSync(join(FALSOS, 'fontes-agent.txt'), 'utf8').trim().split('\n').every((l) => l === 'sem'), 'os casos do time, com --dir, rodam com a configuração de sempre, sem --setting-sources');
const v4 = revisores('preambulo', 1);
ok(v4.code === 1 && /^FAIL marca-requisitos .* — a primeira linha não é o VERDICT: Aqui vai/m.test(v4.out), 'o VERDICT depois de um preâmbulo reprova, como pede o molde');
// --modelo e --esforco: a troca vale só na cópia, para comparar modelos sem mexer no time do projeto
ok(lista.every((c) => new RegExp(`^TEMPO ${c.nome}: \\d+ s · \\d+ tokens de saída · claude-falso$`, 'm').test(v1.out)), 'uma linha TEMPO por caso, com a duração, os tokens de saída e o modelo que respondeu');
const v5 = revisores('certo', 1, '--modelo', 'sonnet');
ok(v5.code === 2 && /o agent não tem a linha model:/.test(v5.out) && !/^(PASS|FAIL) /m.test(v5.out), '--modelo num agent sem a linha model: é erro de uso (sai 2), e nenhum caso roda');
ok(revisores('certo', 1, '--modelo').code === 2 && revisores('certo', 1, '--esforco', '--saida', SAIDA).code === 2, '--modelo ou --esforco sem valor é erro de uso');
const CABECA = '---\nname: x\nmodel: opus\neffort: xhigh\n---\n';
for (const a of ['team-revisor-codigo', 'team-revisor-testes']) writeFileSync(join(T, '.claude/agents', `${a}.md`), CABECA);
rmSync(join(FALSOS, 'agentes.txt'), { force: true });
ok(readFileSync(join(FALSOS, 'esforco.txt'), 'utf8').trim().split('\n').every((l) => l === 'sem'), 'sem --esforco, a sessão do revisor roda com o esforço dela');
rmSync(join(FALSOS, 'esforco.txt'), { force: true });
const v6 = revisores('certo', 1, '--modelo', 'sonnet', '--esforco', 'high');
const usados = readFileSync(join(FALSOS, 'agentes.txt'), 'utf8').trim().split('\n');
ok(v6.code === 0 && usados.length === lista.length && usados.every((l) => l === 'model: sonnet effort: high'), `--modelo e --esforco trocam o modelo e o esforço do agent em cada execução (${[...new Set(usados)].join(' | ')})`);
ok(readFileSync(join(T, '.claude/agents/team-revisor-codigo.md'), 'utf8') === CABECA, 'a troca fica na cópia: o agent do projeto segue como estava');
ok(/^MODELO: sonnet · ESFORÇO: high$/m.test(v6.out), 'a saída diz o modelo e o esforço pedidos');
ok(readFileSync(join(FALSOS, 'esforco.txt'), 'utf8').trim().split('\n').every((l) => l === 'high'), '--esforco vai também como o esforço da sessão do revisor, que é o que vale com --agent');
// a mediana: o revisor falso gasta 100, 200 e 300 tokens nas três execuções de um caso que ainda não rodou neste modo
const v7 = revisores('mediana', 3);
ok(lista.every((c) => new RegExp(`^TEMPO ${c.nome}: \\d+ s · 200 tokens de saída`, 'm').test(v7.out)), 'a linha TEMPO traz a mediana das execuções, e não a primeira nem a soma');
for (const a of ['team-revisor-codigo', 'team-revisor-testes']) writeFileSync(join(T, '.claude/agents', `${a}.md`), '');
// os casos de lente: sem --dir, cada um monta a cópia do projeto com o agent da versão pedida, e o revisor falso
// devolve a resposta que o teste escreve
const RESPOSTA = join(FALSOS, 'resposta.txt');
const deLente = (resposta, args, piloto = PILOTO) => {
  writeFileSync(RESPOSTA, resposta);
  for (const f of ['prompts.txt', 'args.txt', 'agentes.txt', 'checa.txt', 'esforco.txt', 'modelo.txt', 'copia.txt', 'fontes-agent.txt', 'marca.txt']) rmSync(join(FALSOS, f), { force: true });
  const r = roda('node', [join(piloto, 'reviewers.mjs'), ...args], { env: { ...ENV, TMPDIR: CASOS_TMP } });
  rmSync(RESPOSTA, { force: true });
  return r;
};
const linhas = (f) => (existsSync(join(FALSOS, f)) ? readFileSync(join(FALSOS, f), 'utf8').trim().split('\n') : []);
const PEGA = 'VERDICT: CHANGES\n\n## Achados\n1. src/api/pedidos.js:28 o resumo guardado sai antes de conferir quem pode ver: quem foi descompartilhado continua vendo por 5 minutos → conferir antes de servir.';
const NAO_PEGA = 'VERDICT: PASS\n\n## Achados\nNenhum.';
const SAIDA_L = join(temp(), 'lentes');
const l1 = deLente(PEGA, ['--caso', 'seguranca-cache-resumo', '--vezes', '1', '--saida', SAIDA_L]);
ok(l1.code === 0 && /^VERSÃO: nova/m.test(l1.out) && /^PASS seguranca-cache-resumo \(team-lente-seguranca\): 1 de 1$/m.test(l1.out) && (l1.out.match(/^(PASS|FAIL) /gm) ?? []).length === 1, `--caso roda só esse caso, sem --dir, contra a versão nova${l1.code ? `: ${l1.out}` : ''}`);
ok(linhas('checa.txt').join() === 'team-lente-seguranca 7', `a versão nova instala o agent com a Checa do catálogo atual (${linhas('checa.txt')})`);
ok(linhas('agentes.txt').join() === 'model: opus effort: high' && linhas('esforco.txt').join() === 'high' && linhas('modelo.txt').join() === 'opus', 'num caso de lente, o modelo e o esforço do agent vão também pelas opções da sessão');
ok(linhas('fontes-agent.txt').join() === 'project,local', `um caso de lente roda com --setting-sources project,local, sem a configuração do usuário (${linhas('fontes-agent.txt')})`);
const pl = existsSync(join(FALSOS, 'prompts.txt')) ? readFileSync(join(FALSOS, 'prompts.txt'), 'utf8') : '';
ok(/^Spec: docs\/specs\/2026-11-21-pedido-compartilhado\.md\. Início: [0-9a-f]{40}\. Rodada: 1\.$/m.test(pl), 'o prompt do caso de lente abre como o do laço');
ok(pl.includes('\n\nQuando da lente: src/*.js, src/api/**.\nArquivos da lista que casam com ele:\nsrc/api/pedidos.js\nsrc/api/rotas.js\n\nSaída do validar'), 'o prompt da lente leva o quando e só os arquivos da lista que casam com ele, depois da lista');
ok(!/\.claude\//.test(pl.split('Saída do validar')[0]), 'o agent instalado não aparece na lista de arquivos do prompt');
// a validação da rodada, como o passo 4 do laço: o validar do time (no projeto de mentira, o rápido) e a linha do validar-final
ok(/^Saída do validar nesta rodada:\n\$ npm run rapido$/m.test(pl) && !/^\$ npm (test|run lint|run suite)$/m.test(pl), 'o prompt da lente traz a saída do npm run rapido, e não a da suíte');
ok(/^Esta é a validação da rodada \(o `validar`\)\. A suíte inteira \(o `validar-final`: `npm run suite`\) roda no fim, pelo laço: não a peça nas rodadas, e o critério cujo `Verificar:` é a suíte inteira confira pelo teste daquele critério, rodado sozinho\.$/m.test(pl), 'o prompt diz que a suíte inteira roda no fim, pelo laço, e nomeia o comando do validar-final, como o passo 4 manda num time com validar-final');
ok(JSON.stringify([listaDoTeam('validar:\n  - "npm run rapido"\nvalidar-final:\n  - "npm run suite"\n', 'validar'), listaDoTeam('validar: ["a b", c]  # x\n', 'validar'), listaDoTeam('validar:\n- "x"\n', 'validar-final'), listaDoTeam('validar: []\n', 'validar')]) === JSON.stringify([['npm run rapido'], ['a b', 'c'], null, []]), 'listaDoTeam: lê o validar item a item ou na mesma linha, e null sem a chave');
// o --modelo entra num commit antes da patch: o agent trocado não vai para a lista de arquivos
deLente(PEGA, ['--caso', 'seguranca-cache-resumo', '--vezes', '1', '--modelo', 'sonnet', '--esforco', 'low']);
const comTroca = existsSync(join(FALSOS, 'prompts.txt')) ? readFileSync(join(FALSOS, 'prompts.txt'), 'utf8') : '';
ok(linhas('agentes.txt').join() === 'model: sonnet effort: low' && /^Arquivos:\n(?:.+\n)*?M\tsrc\/api\/pedidos\.js$/m.test(comTroca) && !/\.claude\//.test(comTroca.split('Saída do validar')[0]), 'com --modelo e --esforco, o agent trocado não aparece na lista de arquivos do prompt');
ok(existsSync(join(SAIDA_L, 'seguranca-cache-resumo-novo-1.md')), '--saida grava a resposta de um caso de lente com a versão no nome');
const l2 = deLente(PEGA, ['--caso', 'seguranca-cache-resumo', '--versao', 'hoje', '--vezes', '3']);
ok(l2.code === 1 && /^FAIL seguranca-cache-resumo \(team-lente-seguranca, de hoje\): também pegou, 3 de 3$/m.test(l2.out), `contra a de hoje, pegar o defeito reprova: a regra não ficou provada${l2.code === 1 ? '' : `: ${l2.out}`}`);
ok(linhas('checa.txt').length === 3 && linhas('checa.txt').every((l) => l === 'team-lente-seguranca 4'), 'a versão de hoje instala o agent com a Checa do catálogo de antes');
const l3 = deLente(NAO_PEGA, ['--caso', 'seguranca-cache-resumo', '--versao', 'hoje', '--vezes', '3']);
ok(l3.code === 0 && /^PASS seguranca-cache-resumo \(team-lente-seguranca, de hoje\): não pegou, 0 de 3$/m.test(l3.out), 'contra a de hoje, não pegar aprova');
const l4 = deLente('Não consegui revisar.', ['--caso', 'seguranca-cache-resumo', '--versao', 'hoje', '--vezes', '3']);
ok(l4.code === 1 && /^FAIL seguranca-cache-resumo \(team-lente-seguranca, de hoje\): só 0 de 3 respostas no formato/m.test(l4.out), 'contra a de hoje, a resposta fora do formato não conta como não ter pegado');
const l5 = deLente(NAO_PEGA, ['--caso', 'seguranca-cache-resumo', '--vezes', '1']);
ok(l5.code === 1 && /^FAIL seguranca-cache-resumo \(team-lente-seguranca\): 0 de 1 — /m.test(l5.out), 'contra a nova, não pegar reprova');
const l6 = deLente(NAO_PEGA, ['--caso', 'concorrencia-confirmar-pagamento', '--versao', 'hoje', '--vezes', '1']);
ok(l6.code === 0 && /^PASS concorrencia-confirmar-pagamento \(team-revisor-codigo, de hoje\): não pegou, 0 de 1$/m.test(l6.out) && linhas('checa.txt').join() === 'team-revisor-codigo 5' && linhas('agentes.txt').join() === 'model: sonnet effort: high', 'na concorrência, a versão de hoje é o revisor de código do molde');
ok(!readFileSync(join(FALSOS, 'prompts.txt'), 'utf8').includes('Quando da lente'), 'o revisor de código não recebe o quando');
const l7 = deLente(NAO_PEGA, ['--lentes', '--vezes', '1']);
ok(lentes.every((c) => new RegExp(`^${c.nome.endsWith('-limpo') ? 'PASS' : 'FAIL'} ${c.nome} `, 'm').test(l7.out)) && ![...lista, ...daBase].some((c) => new RegExp(`^(PASS|FAIL) ${c.nome} `, 'm').test(l7.out)), '--lentes roda todos os casos de lente, e só eles');
const l8 = deLente(NAO_PEGA, ['--lentes', '--versao', 'hoje', '--vezes', '1']);
ok(l8.code === 0 && (l8.out.match(/^PASS .*de hoje\): não pegou/gm) ?? []).length === 8 && !/-limpo/.test(l8.out), '--lentes --versao hoje roda os casos com contra-hoje, e não os limpos');
// os casos da base: o --base roda todos eles, e só eles; o spec-writer responde a spec, e não o VERDICT
const b1 = deLente(NAO_PEGA, ['--base', '--vezes', '1']);
const esperadoB1 = (c) => (c.nome.endsWith('-limpo') && !c.escreveSpec ? 'PASS' : 'FAIL');
ok(b1.code === 1 && daBase.every((c) => new RegExp(`^${esperadoB1(c)} ${c.nome} \\(${c.agente}\\)`, 'm').test(b1.out)) && ![...lista, ...lentes].some((c) => new RegExp(`^(PASS|FAIL) ${c.nome} `, 'm').test(b1.out)), '--base roda todos os casos da base, e só eles: com o PASS, passam os limpos dos revisores');
ok(daBase.filter((c) => c.escreveSpec).every((c) => new RegExp(`^FAIL ${c.nome} .* — a resposta não é uma spec`, 'm').test(b1.out)), 'no spec-writer, a resposta com o VERDICT reprova: não é uma spec');
const SPEC_BOA = SPEC({ requisitos: '1. O rótulo passa a ser `Total a pagar:`.', criterios: '1. O checkout mostra `Total a pagar: R$ 21,00`. Verificar: `node scripts/ver-checkout.mjs 1`.' });
const SAIDA_B = join(temp(), 'base');
const b2 = deLente(SPEC_BOA, ['--caso', 'spec-limpo', '--vezes', '1', '--saida', SAIDA_B]);
const pb = existsSync(join(FALSOS, 'prompts.txt')) ? readFileSync(join(FALSOS, 'prompts.txt'), 'utf8').split('\n=====\n')[0] : '';
ok(linhas('fontes-agent.txt').join() === 'project,local', `um caso da base roda com --setting-sources project,local (${linhas('fontes-agent.txt')})`);
ok(b2.code === 0 && /^PASS spec-limpo \(team-spec-writer\): 1 de 1$/m.test(b2.out) && existsSync(join(SAIDA_B, 'spec-limpo-novo-1.md')), `o caso do spec-writer passa com a spec, e o --saida grava a resposta com a versão no nome${b2.code ? `: ${b2.out}` : ''}`);
ok(pb === 'validar: ["npm run rapido"]\nvalidar-final: ["npm run suite"]\nsempre-parar: ["credenciais e segredos", "migrations", "dependência nova", "CI e deploy", "apagar, pular ou enfraquecer teste, lint ou comando de validar (ou de validar-final) sem a spec pedir"]\nNegócio: não há\nPedido: trocar o rótulo "Total:" da tela de checkout por "Total a pagar:"', `o prompt do spec-writer é o do passo 2 do laço: o validar, o validar-final, o sempre-parar, o Negócio e o Pedido (${JSON.stringify(pb.slice(0, 80))})`);
ok(linhas('checa.txt').join() === 'team-spec-writer 10' && linhas('agentes.txt').join() === 'model: opus effort: high' && linhas('modelo.txt').join() === 'opus' && linhas('esforco.txt').join() === 'high', `a versão nova instala o spec-writer da v9, com opus/high (${linhas('checa.txt')})`);
const b3 = deLente(SPEC(), ['--caso', 'spec-tela-com-lista', '--versao', 'hoje', '--vezes', '1']);
ok(b3.code === 0 && /^PASS spec-tela-com-lista \(team-spec-writer, de hoje\): não pegou, 0 de 1$/m.test(b3.out) && linhas('checa.txt').join() === 'team-spec-writer 6', `contra a de hoje, o spec-writer da v8 roda, e a spec sem a lista conta como não ter pegado${b3.code ? `: ${b3.out}` : ''}`);
deLente(SPEC(), ['--caso', 'spec-dois-lugares-chamam', '--vezes', '1']);
ok(linhas('copia.txt').join() === '2 0', `a patch do spec-writer entra num commit antes da chamada: a cópia tem a base e o estado do projeto, sem nada fora de commit (${linhas('copia.txt')})`);
const b4 = deLente(NAO_PEGA, ['--caso', 'spec-tela-com-lista', '--versao', 'hoje', '--vezes', '1']);
ok(b4.code === 1 && /^FAIL spec-tela-com-lista \(team-spec-writer, de hoje\): só 0 de 1 respostas no formato/m.test(b4.out), 'contra a de hoje, o VERDICT no lugar da spec não conta como não ter pegado');
deLente(NAO_PEGA, ['--caso', 'testes-arquivo-fora-do-lint', '--versao', 'hoje', '--vezes', '1']);
ok(linhas('checa.txt').join() === 'team-revisor-testes 6' && linhas('agentes.txt').join() === 'model: sonnet effort: medium' && /^1 [1-9]\d*$/.test(linhas('copia.txt').join()),`um caso de revisor da base roda o agent da v8 contra a de hoje, com a patch fora de commit, como no laço (${linhas('checa.txt')} · ${linhas('copia.txt')})`);
// o Negócio: o caminho absoluto do negocio.md da cópia, quando a patch o traz
writeFileSync(join(COPIA, 'revisores/base/zz-negocio.patch'), 'diff --git a/.agents/team/negocio.md b/.agents/team/negocio.md\nnew file mode 100644\n--- /dev/null\n+++ b/.agents/team/negocio.md\n@@ -0,0 +1 @@\n+# O negócio\n');
writeFileSync(join(COPIA, 'revisores/base/zz-negocio.md'), 'agente: team-spec-writer\npatch: zz-negocio.patch\nrodada: 1\nespera: Total a pagar\n---\num pedido\n');
deLente(SPEC_BOA, ['--caso', 'zz-negocio', '--vezes', '1'], COPIA);
ok(/^Negócio: \/.+\/\.agents\/team\/negocio\.md$/m.test(existsSync(join(FALSOS, 'prompts.txt')) ? readFileSync(join(FALSOS, 'prompts.txt'), 'utf8') : ''), 'com o negocio.md na cópia, o Negócio é o caminho absoluto dele');
rmSync(join(COPIA, 'revisores/base/zz-negocio.md')); rmSync(join(COPIA, 'revisores/base/zz-negocio.patch'));
// o modelo e o esforço do caso, e o --modelo valendo mais que eles, numa cópia do piloto com um caso de teste
writeFileSync(join(COPIA, 'revisores/lentes/zz-modelo.md'), 'agente: team-lente-ux\npatch: ux-limpo.patch\nrodada: 1\nquando: src/web/**\nmodelo: haiku\nesforco: low\nespera: ^VERDICT: PASS$\n---\n');
const l9 = deLente(NAO_PEGA, ['--caso', 'zz-modelo', '--vezes', '1'], COPIA);
ok(l9.code === 0 && linhas('agentes.txt').join() === 'model: haiku effort: low' && linhas('modelo.txt').join() === 'haiku' && linhas('esforco.txt').join() === 'low', 'o modelo: e o esforco: do caso trocam os do agent na cópia');
deLente(NAO_PEGA, ['--caso', 'zz-modelo', '--vezes', '1', '--modelo', 'sonnet'], COPIA);
ok(linhas('agentes.txt').join() === 'model: sonnet effort: low', 'o --modelo vale mais que o modelo: do caso');
ok(readFileSync(join(AGENTES_DIR, 'novo/team-lente-ux.md'), 'utf8').includes('\nmodel: sonnet\neffort: medium\n'), 'a troca fica na cópia: o agent de revisores/agentes segue como estava');
writeFileSync(join(COPIA, 'revisores/lentes/zz-ruim.md'), 'agente: team-lente-ux\npatch: ux-limpo.patch\nrodada: 1\nmaiusculas: sim\nquando: src/web/**\nespera: x\n---\n');
ok(/maiusculas só aceita "ignorar"/.test(deLente(NAO_PEGA, ['--caso', 'zz-modelo'], COPIA).out), 'o caso com maiusculas: diferente de ignorar é recusado');
rmSync(join(COPIA, 'revisores/lentes/zz-ruim.md'));
const usoErrado = [['--caso', 'nao-existe'], ['--caso', 'ux-limpo', '--versao', 'hoje'], ['--caso', 'ux-link-sem-cara', '--versao', 'velha'], ['--caso', 'marca-requisitos', '--dir', T, '--versao', 'hoje'], ['--caso', 'ux-limpo', '--lentes'], ['--caso'], [], ['--base', '--lentes'], ['--caso', 'spec-limpo', '--base'], ['--caso', 'spec-limpo', '--versao', 'hoje'], ['--caso', 'testes-valor-padrao', '--versao', 'hoje']];
const codigos = usoErrado.map((a) => deLente(NAO_PEGA, a).code);
ok(codigos.every((c) => c === 2), `erro de uso sai 2: caso que não existe, limpo contra a de hoje, versão desconhecida, --versao num caso do time, --caso com --lentes, --caso sem nome, os casos do time sem --dir, --base com --lentes ou com --caso, o limpo da base e o sem ganho contra a de hoje (${codigos.join(' ')})`);
ok(readdirSync(CASOS_TMP).filter((f) => f.startsWith('revisor-')).length === 0, 'as cópias e as bases dos casos de lente são apagadas no fim');
const WORKTREE = temp();
writeFileSync(join(WORKTREE, '.git'), 'gitdir: /tmp/x\n');
ok(roda('node', [join(PILOTO, 'reviewers.mjs'), '--dir', WORKTREE], { env: ENV }).code === 2, 'recusa uma pasta em que o .git é um arquivo, como numa worktree');
// um sinal no meio da execução: espera o revisor falso começar, manda o SIGTERM e confere o que ficou para trás
writeFileSync(REVISOR_MODO, 'trava');
const sinal = roda('sh', ['-c', 'node "$1" --dir "$2" --vezes 2 & P=$!; until [ -f "$3" ]; do sleep 0.1; done; sleep 0.5; kill -TERM $P; wait $P', 'sh', join(PILOTO, 'reviewers.mjs'), T, join(FALSOS, 'travou')], { env: { ...ENV, TMPDIR: CASOS_TMP }, timeout: 60_000 });
ok(sinal.code === 130, `um sinal interrompe e sai 130 (saiu ${sinal.code})`);
ok(readdirSync(CASOS_TMP).filter((f) => f.startsWith('revisor-')).length === 0, 'um sinal no meio da execução não deixa cópia para trás');

// ---------- 6. a troca de base (replace-base.mjs), o --molde da bancada e o compare-bases.mjs ----------
console.log('\n== trocar-base, --molde e comparar-bases');
// Os agents de revisores/agentes/novo estão no molde atual (roles.md, a versão lida do título). O molde sintético é a
// versão seguinte: o atual com a versão do título trocada e, dos Limites comuns em diante, o texto de cada linha de trás
// para a frente, com os títulos, os rótulos, as marcas de lista, as cercas e as linhas em branco no lugar, como uma
// tradução que mantém a forma.
const V_SINT = V_ATUAL + 1;
const SINT = (() => {
  const i = PAPEIS.indexOf('\n## Limites comuns');
  const corpo = PAPEIS.slice(i).split('\n').map((l) => {
    if (!l.trim() || /^(#|```)/.test(l)) return l;
    const [, antes, resto] = l.match(/^(\s*(?:\*\*[^*]+\*\*:?\s*)?(?:[-*]\s+|\d+\.\s+)?)(.*)$/);
    return antes + [...resto].reverse().join('');
  }).join('\n');
  return PAPEIS.slice(0, i).replace(`# Molde dos papéis (v${V_ATUAL})`, `# Molde dos papéis (v${V_SINT})`) + corpo;
})();
const primeiroLimite = (m) => m.slice(m.indexOf('\n## Limites comuns')).split('\n').find((l) => l.startsWith('- '));
const LIMITE_V9 = primeiroLimite(TEXTO_V9), LIMITE_ATUAL = primeiroLimite(PAPEIS), LIMITE_SINT = primeiroLimite(SINT);
ok(new RegExp(`^# Molde dos papéis \\(v${V_SINT}\\)$`, 'm').test(SINT) && LIMITE_SINT !== LIMITE_ATUAL && LIMITE_SINT.startsWith('- ') && SINT.split('\n').length === PAPEIS.split('\n').length, `o molde sintético é o atual com o título na v${V_SINT} e o texto da base mudado, linha a linha`);
// uma seção ## de um papel (no Responda, o bloco de código traz "## Spec", mas as seções do projeto vêm antes dele)
const secaoDoPapel = (t, titulo) => t.split(/\n(?=## )/).find((p) => p.startsWith(`## ${titulo}\n`)) ?? null;
const AG_NOVO = join(AGENTES_DIR, 'novo');
const falha = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const idas =readdirSync(AG_NOVO).filter((f) => f.endsWith('.md')).sort().map((f) => {
  const t = readFileSync(join(AG_NOVO, f), 'utf8'), r = { f, t, papel: marcaDe(t)?.papel, versao: marcaDe(t)?.versao };
  try { r.ida = trocarBase(t, PAPEIS, SINT); r.volta = trocarBase(r.ida, SINT, PAPEIS); } catch (e) { r.erro = e.message; }
  return r;
});
ok(idas.length === 7 && idas.every((r) => r.versao === String(V_ATUAL)), `os agents de revisores/agentes/novo estão no molde atual, o v${V_ATUAL} (${idas.map((r) => `${r.f}: v${r.versao}`).join(', ')})`);
// a prova de que a base em inglês é a do v9 traduzida, sem mexer no projeto: cada agent de novo, com a base trocada de
// volta para o v9 congelado, dá byte a byte o arquivo do commit em que os agents de novo estavam no v9
// (fora do histórico, como numa cópia sem ele, a comparação com o commit é pulada)
const temV9 = roda('git', ['-C', RAIZ, 'cat-file', '-e', '7b7e835^{commit}']).code === 0;
const doV9 = temV9 ? idas.filter((r) => { const g = roda('git', ['-C', RAIZ, 'show', `7b7e835:scripts/piloto/revisores/agentes/novo/${r.f}`]); return g.code !== 0 || falha(() => trocarBase(r.t, PAPEIS, TEXTO_V9)) || trocarBase(r.t, PAPEIS, TEXTO_V9) !== g.out; }) : [];
ok(idas.length === 7 && !doV9.length, `cada agent de revisores/agentes/novo, com a base trocada para o molde v9 congelado, dá byte a byte o do commit 7b7e835, no v9 (${doV9.map((r) => r.f).join(', ')})${temV9 ? '' : ' (7b7e835 fora do histórico: comparação pulada)'}`);
ok(idas.length === 7 && idas.every((r) => !r.erro && r.ida !== r.t && r.volta === r.t), `ida e volta: a base de cada agent de revisores/agentes/novo trocada para o molde sintético e de volta dá os bytes originais (${idas.filter((r) => r.erro || r.volta !== r.t).map((r) => `${r.f}: ${r.erro ?? 'mudou'}`).join(' | ')})`);
ok(idas.every((r) => r.ida?.includes(`<!-- build-with-team · ${r.papel} · molde v${V_SINT} -->`) && !r.ida.includes(`molde v${V_ATUAL} -->`) && r.volta?.includes(`<!-- build-with-team · ${r.papel} · molde v${V_ATUAL} -->`)), 'o marcador sai na versão do destino, na ida e na volta');
const secoesDoProjeto = (r) => ['Em poucas palavras', 'Foco deste projeto', 'Regras deste projeto', 'Skills', ...(r.papel.startsWith('lente-') ? ['Checa'] : [])];
ok(idas.every((r) => r.ida && r.ida.split('<!--')[0] === r.t.split('<!--')[0] && secoesDoProjeto(r).every((s) => secaoDoPapel(r.ida, s) !== null && secaoDoPapel(r.ida, s) === secaoDoPapel(r.t, s))), 'a troca não mexe no frontmatter nem nas seções do projeto (o Em poucas palavras repete a frase do Papel, e fica)');
ok(idas.every((r) => r.ida && ['Papel', 'Lê', 'Limites', 'Responda', ...(r.papel.startsWith('lente-') ? [] : ['Checa'])].every((s) => secaoDoPapel(r.ida, s) !== secaoDoPapel(r.t, s)) && secaoDoPapel(r.ida, 'Limites').includes(LIMITE_SINT) && !r.ida.includes(LIMITE_ATUAL)), 'cada seção da base sai com o texto do destino, e nenhum Limite da origem sobra');
// um bloco da base que falta, ou que o projeto mudou, para a troca: sem isso sairia um papel com o marcador do destino e
// texto da origem. Os itens da Checa do revisor de testes vêm do molde atual: o 4º (o comportamento, e não detalhes de
// implementação) sai do papel, e o erro mostra o bloco pela primeira linha, a do 1º item
const TESTES = readFileSync(join(AG_NOVO, 'team-revisor-testes.md'), 'utf8');
const ITENS_TESTES = checaDe(PAPEIS, 'revisor-testes');
const SEM_ITEM = TESTES.replace(`- ${ITENS_TESTES[3]}\n`, '');
const f1 = falha(() => trocarBase(SEM_ITEM, PAPEIS, SINT));
ok(SEM_ITEM !== TESTES && new RegExp(`revisor-testes: 1 bloco\\(s\\) da base v${V_ATUAL} não estão literais`).test(f1) && f1.includes(`  - ${ITENS_TESTES[0].slice(0, 60)}`), `a troca falha, com o bloco, quando falta um item da base no papel (${f1.split('\n')[0]})`);
const LIMITE_MUDADO = LIMITE_ATUAL.replace(/^- (\S)/, '- $1$1');
const f2 = falha(() => trocarBase(TESTES.replace(`## Limites\n${LIMITE_ATUAL}`, `## Limites\n${LIMITE_MUDADO}`), PAPEIS, SINT));
ok(LIMITE_MUDADO !== LIMITE_ATUAL && /não estão literais/.test(f2) && f2.includes(LIMITE_ATUAL), 'a troca falha quando um bloco da base foi mudado no papel');
// o protótipo -l3 segue no v9: com uma regra candidata na base, não troca do v9 congelado para o molde atual
const L3 = readFileSync(join(PILOTO, 'revisores/fora/agentes/team-revisor-codigo-l3.md'), 'utf8');
ok(marcaDe(L3)?.versao === '9' && /não estão literais/.test(falha(() => trocarBase(L3, TEXTO_V9, PAPEIS))), 'o protótipo -l3, no v9 e com uma regra candidata na base, não troca');
// um molde de outra forma: os Limites comuns partidos em dois parágrafos
const TORTO = SINT.replace(`${LIMITE_SINT}\n`, `${LIMITE_SINT}\n\n`);
ok(new RegExp(`está no molde v8, e o molde de origem é o v${V_ATUAL}`).test(falha(() => trocarBase(readFileSync(join(AGENTES_DIR, 'hoje/team-revisor-codigo.md'), 'utf8'), PAPEIS, SINT))) && /não têm a mesma forma em ## Limites comuns/.test(falha(() => trocarBase(TESTES, PAPEIS, TORTO))) && /não tem o marcador/.test(falha(() => trocarBase('# x\n', PAPEIS, SINT))), 'a troca falha com o molde de origem de outra versão, com moldes de formas diferentes e num arquivo sem marcador');
// a prova de que a base sai como o setup a grava: os agents do molde atual, trocados para o molde v8 congelado, dão os
// da v8 (as lentes não, porque a Checa delas é do projeto e veio de outro catálogo)
const TEXTO_V8 = readFileSync(join(PILOTO, 'molde-v8.md'), 'utf8');
const paraV8 = ['team-revisor-codigo', 'team-revisor-testes', 'team-spec-writer'].filter((a) => falha(() => trocarBase(readFileSync(join(AG_NOVO, `${a}.md`), 'utf8'), PAPEIS, TEXTO_V8)) || trocarBase(readFileSync(join(AG_NOVO, `${a}.md`), 'utf8'), PAPEIS, TEXTO_V8) !== readFileSync(join(AGENTES_DIR, `hoje/${a}.md`), 'utf8'));
ok(!paraV8.length, `a base do revisor-codigo, do revisor-testes e do spec-writer do molde atual (v${V_ATUAL}), trocada para o molde v8, dá byte a byte o agent da v8 de revisores/agentes/hoje (${paraV8.join(', ')})`);

// o --molde na bancada, com o revisor falso: a base troca na cópia, antes da chamada
const ARQ_SINT = join(temp(), `molde-v${V_SINT}.md`);
writeFileSync(ARQ_SINT, SINT);
const SAIDA_M = join(temp(), 'molde');
const m1 = deLente(NAO_PEGA, ['--caso', 'testes-limpo', '--vezes', '1', '--molde', ARQ_SINT, '--saida', SAIDA_M]);
ok(m1.code === 0 && new RegExp(`^MOLDE: v${V_SINT} \\(.+molde-v${V_SINT}\\.md\\)$`, 'm').test(m1.out) && /^PASS testes-limpo \(team-revisor-testes\): 1 de 1$/m.test(m1.out), `--molde: o caso roda e passa${m1.code ? `: ${m1.out}` : ''}`);
ok(linhas('marca.txt').join() === `team-revisor-testes molde v${V_SINT} ${LIMITE_SINT}`, `--molde: o agent roda com o marcador e a base do molde dado (${linhas('marca.txt').join().slice(0, 80)})`);
const pm = existsSync(join(FALSOS, 'prompts.txt')) ? readFileSync(join(FALSOS, 'prompts.txt'), 'utf8') : '';
ok(/^2 [1-9]\d*$/.test(linhas('copia.txt').join()) && /^Arquivos:\n/m.test(pm) && !/\.claude\//.test(pm.split('Saída do validar')[0]), `--molde: a troca entra num commit antes da patch, e o agent trocado não vai para a lista de arquivos do prompt (${linhas('copia.txt')})`);
ok(readFileSync(join(AG_NOVO, 'team-revisor-testes.md'), 'utf8') === TESTES, `--molde: a troca fica na cópia, e o agent de revisores/agentes segue no molde atual, o v${V_ATUAL}`);
const m2 = deLente(NAO_PEGA, ['--caso', 'testes-limpo', '--vezes', '1']);
ok(m2.code === 0 && !/^MOLDE:/m.test(m2.out) && linhas('marca.txt').join() === `team-revisor-testes molde v${V_ATUAL} ${LIMITE_ATUAL}`, 'sem --molde, o agent roda na base de sempre e a saída não muda');
// o resumo.json: uma entrada por caso, acrescentada ao que já estava na pasta
const lerResumo = (d) => JSON.parse(readFileSync(join(d, 'resumo.json'), 'utf8')).casos;
ok(JSON.stringify(lerResumo(SAIDA_M)['testes-limpo-novo']) === JSON.stringify({ caso: 'testes-limpo', agente: 'team-revisor-testes', versao: 'novo', molde: `v${V_SINT}`, vezes: 1, acertos: 1, acusou: 0, limpo: true, trocada: true, passou: true }), `o --saida grava o resumo.json com o caso (${JSON.stringify(lerResumo(SAIDA_M)['testes-limpo-novo'])})`);
deLente(PEGA, ['--caso', 'codigo-limpo', '--vezes', '1', '--molde', ARQ_SINT, '--saida', SAIDA_M]);
const m3 = lerResumo(SAIDA_M);
ok(Object.keys(m3).sort().join() === 'codigo-limpo-novo,testes-limpo-novo' && m3['codigo-limpo-novo'].acertos === 0 && m3['codigo-limpo-novo'].acusou === 1 && m3['codigo-limpo-novo'].limpo && !m3['codigo-limpo-novo'].passou, 'o resumo.json acumula os casos de outra chamada, e o CHANGES num caso limpo conta como acusação');
const m4 = deLente(NAO_PEGA.replace('## Achados', '## Pontos'), ['--caso', 'fora-avisos-limpo', '--vezes', '1', '--molde', ARQ_SINT, '--saida', SAIDA_M]);
ok(m4.code === 0 && /^MOLDE: team-leitor-de-fora fica com a base de sempre: não tem o marcador do molde dos papéis$/m.test(m4.out) && lerResumo(SAIDA_M)['fora-avisos-limpo-team-leitor-de-fora']?.trocada === false, '--molde: o leitor de fora, sem marcador do molde, roda como está, e a saída e o resumo dizem isso');
// O mesmo CHANGES pode ter outro motivo. A nota não bloqueia a mudança.
const externos = casosDeFora();
{
  const caso = nome => externos.find(c => c.nome === 'fora-' + nome);
  const seguranca = { ...caso('cancelamento-excecao'), agente: 'team-lente-seguranca' };
  const outro = 'VERDICT: CHANGES\n\n## Achados\n1. rotas.js:10 Falta limite por pessoa.';
  const preso = 'cancelamento.js:16 Se o estorno lança exceção, o pedido fica preso em cancelando.';
  const nota = '\n\n## Notas\n- ' + preso;
  const conferirLeitura = (c, texto, resultado, acerto) => {
    const r = conferirTexto(c, texto);
    ok(r.resultado === resultado && (!r.faltou.length && !r.sobrou.length) === acerto,
      c.nome + ': ' + resultado + ' (recebido: ' + r.resultado + ')');
  };
  conferirLeitura(seguranca, outro + '\n2. ' + preso, 'achado', true);
  conferirLeitura(seguranca, outro + nota, 'apenas nas notas', false);
  conferirLeitura(seguranca, NAO_PEGA + nota, 'apenas nas notas', false);
  conferirLeitura(seguranca, NAO_PEGA, 'não identificado', false);
  conferirLeitura(seguranca, outro.replace('## Achados', '## Spec\n' + preso + '\n## Achados'), 'outro achado', false);
  conferirLeitura(seguranca, outro + '\n2. a.js:1 Rótulo cancelando errado.\n3. b.js:2 Timeout curto.', 'outro achado', false);
  conferirLeitura(caso('avisos-lidos'), 'VERDICT: CHANGES\n## Pontos\n1. avisos.js:37 marcarLidos inclui aviso que chegou depois da busca.', 'achado', true);
  conferirLeitura(caso('status-rota'), 'VERDICT: CHANGES\n## Pontos\n1. rotas.js:10 /api/pedido/status não confere o dono.', 'achado', true);
  const limpo = caso('cancelamento-limpo');
  const passou = 'VERDICT: PASS\n## Pontos\nNenhum.';
  conferirLeitura(limpo, passou, 'aprovação', true);
  conferirLeitura(limpo, passou + '\n- O estorno pode ser solicitado duas vezes.', 'formato inválido', false);
  conferirLeitura(limpo, passou + '\n## Notas\n- Conferi a recusa.', 'aprovação com notas', true);
  conferirLeitura(limpo, 'VERDICT: CHANGES\n## Pontos\n1. estorno.js:7 Pode estornar duas vezes.', 'alerta a conferir', false);
  conferirLeitura(limpo, 'VERDICT: CHANGES\n## Notas\n- Só uma nota.', 'formato inválido', false);
  conferirLeitura(limpo, passou.replace('VERDICT: PASS', '**VERDICT: PASS**'), 'formato inválido', false);
  const r = deLente(outro + nota, ['--caso', seguranca.nome, '--agente', seguranca.agente, '--vezes', '1', '--saida', SAIDA_M]);
  const registro = lerResumo(SAIDA_M)[seguranca.nome + '-' + seguranca.agente];
  ok(r.code === 1 && registro?.acertos === 0 && registro.resultados[0] === 'apenas nas notas',
    'cancelamento: a lente que bloqueou por outro motivo registra a nota sem ganhar o acerto');
}
const todosOsCasos = [...lista, ...lentes, ...daBase, ...externos];
ok(todosOsCasos.length === 36 && todosOsCasos.filter(casoLimpo).map((c) => c.nome).sort().join() === 'codigo-limpo,concorrencia-limpo,contestacao-com-prova,criterio-manual,dados-limpo,fora-avisos-limpo,fora-cancelamento-limpo,seguranca-limpo,testes-limpo,ux-limpo', 'os casos limpos são os que esperam o VERDICT: PASS (o spec-limpo, do spec-writer, não acusa defeito)');
// erros de uso: nada roda, e nenhum revisor é chamado
const ARQ_TORTO = join(temp(), 'molde-torto.md');
writeFileSync(ARQ_TORTO, TORTO);
const usoMolde = [['--caso', 'testes-limpo', '--molde'], ['--caso', 'testes-limpo', '--molde', join(temp(), 'nao-existe.md')], ['--caso', 'testes-limpo', '--molde', join(AG_NOVO, 'team-revisor-testes.md')], ['--caso', 'testes-limpo', '--molde', ARQ_TORTO], ['--caso', 'fora-status-rota', '--agente', 'team-revisor-codigo-l3', '--molde', ARQ_SINT]];
const usoM = usoMolde.map((a) => { const r = deLente(NAO_PEGA, a); return { code: r.code, chamou: linhas('args.txt').length, out: r.out }; });
ok(usoM.every((r) => r.code === 2 && r.chamou === 0), `--molde: sem valor, arquivo que não existe, arquivo que não é molde, molde de outra forma e agent que não troca são erro de uso, antes de chamar o revisor (${usoM.map((r) => `${r.code}/${r.chamou}`).join(' ')})`);
ok(/não estão literais/.test(usoM[4].out) && /team-revisor-codigo-l3\.md/.test(usoM[4].out), '--molde: o erro diz o agent e o bloco que não troca');
// nos casos do time (--dir), a troca vale para os agents instalados no projeto, só na cópia
for (const a of ['team-revisor-codigo', 'team-revisor-testes']) cpSync(join(AG_NOVO, `${a}.md`), join(T, '.claude/agents', `${a}.md`));
rmSync(join(FALSOS, 'marca.txt'), { force: true });
const m5 = revisores('certo', 1, '--molde', ARQ_SINT);
ok(m5.code === 0 && linhas('marca.txt').length === lista.length && linhas('marca.txt').every((l) => l.includes(` molde v${V_SINT} `)) && readFileSync(join(T, '.claude/agents/team-revisor-codigo.md'), 'utf8').includes(`molde v${V_ATUAL} -->`), `--molde com --dir: os agents do time rodam na base do molde dado, e os do projeto seguem como estavam${m5.code ? `: ${m5.out}` : ''}`);
for (const a of ['team-revisor-codigo', 'team-revisor-testes']) writeFileSync(join(T, '.claude/agents', `${a}.md`), '');
ok(readdirSync(CASOS_TMP).filter((f) => f.startsWith('revisor-')).length === 0, '--molde: as cópias são apagadas no fim');

// o compare-bases.mjs, com resumos de mentira
const COMPARAR = join(PILOTO, 'compare-bases.mjs');
const resumoEm = (casosR) => { const d = temp(); writeFileSync(join(d, 'resumo.json'), JSON.stringify({ casos: casosR })); return d; };
const res = (acertos, acusou = 0, limpoR = false, vezes = 3) => ({ vezes, acertos, acusou, limpo: limpoR });
const RES_PT = { 'testes-limpo-novo': res(2, 0, true), 'testes-valor-padrao-novo': res(3) };
// cada saída diz a base em que rodou, como a bancada grava com --molde: a em português no v9, a em inglês no v10
const naBase = (casosR, molde, trocada = true) => Object.fromEntries(Object.entries(casosR).map(([k, v]) => [k, { molde, trocada, ...v }]));
const compararCru = (pt, en) => roda('node', [COMPARAR, resumoEm(pt), resumoEm(en)]);
const comparar = (pt, en) => compararCru(naBase(pt, 'v9'), naBase(en, 'v10'));
const c1 = comparar(RES_PT, RES_PT);
ok(c1.code === 0 && ultima(c1.out) === 'RESULTADO: PASS' && /^BASES: português no molde v9, inglês no molde v10$/m.test(c1.out) && /^caso +português +inglês +veredito$/m.test(c1.out) && /^testes-valor-padrao-novo +3 de 3 +3 de 3 +PASSA$/m.test(c1.out), `comparar-bases: com os mesmos acertos, passa, com a tabela${c1.code ? `: ${c1.out}` : ''}`);
const c2 = comparar(RES_PT, { ...RES_PT, 'testes-valor-padrao-novo': res(2) });
ok(c2.code === 1 && ultima(c2.out) === 'RESULTADO: FAIL' && /^testes-valor-padrao-novo +3 de 3 +2 de 3 +REPROVA: acertou menos/m.test(c2.out), 'comparar-bases: o inglês com um acerto a menos reprova, e sai 1');
// o português errou uma no formato e o inglês acusou uma: os acertos empatam, e a acusação num caso limpo reprova
const c3 = comparar(RES_PT, { ...RES_PT, 'testes-limpo-novo': res(2, 1, true) });
ok(c3.code === 1 && /^testes-limpo-novo +2 de 3 +2 de 3 +REPROVA: acusou defeito num caso limpo/m.test(c3.out), 'comparar-bases: caso limpo acusado só no inglês reprova, mesmo com os acertos iguais');
const c4 = comparar(RES_PT, { 'testes-limpo-novo': res(2, 0, true), 'outro-caso-novo': res(3) });
const c5 = comparar(RES_PT, { ...RES_PT, 'testes-valor-padrao-novo': res(1, 0, false, 1) });
const c6 = roda('node', [COMPARAR, resumoEm(naBase(RES_PT, 'v9')), temp()]);
const c7 = roda('node', [COMPARAR, resumoEm(naBase(RES_PT, 'v9'))]);
ok(c4.code === 2 && /não têm os mesmos casos/.test(c4.out) && /outro-caso-novo/.test(c4.out) && c5.code === 2 && c6.code === 2 && c7.code === 2, `comparar-bases: casos diferentes entre as pastas, um caso rodado outro número de vezes, pasta sem resumo.json e falta de argumento são erro de uso (${[c4, c5, c6, c7].map((c) => c.code).join(' ')})`);
// o comparador não aprova sem ter comparado duas bases: com os mesmos acertos dos dois lados, cada uma destas saídas
// daria PASS se ele não conferisse em que base cada pasta rodou
const semBase = [
  ['a pasta em inglês rodada sem --molde', naBase(RES_PT, 'v9'), naBase(RES_PT, null, null), /não diz o molde/],
  ['a pasta em português rodada sem --molde', naBase(RES_PT, null, null), naBase(RES_PT, 'v10'), /não diz o molde/],
  ['as duas pastas no mesmo molde', naBase(RES_PT, 'v9'), naBase(RES_PT, 'v9'), /molde acima/],
  ['as duas pastas com o lugar trocado', naBase(RES_PT, 'v10'), naBase(RES_PT, 'v9'), /molde acima/],
  ['um caso em que a base não foi trocada, como os do leitor de fora', naBase(RES_PT, 'v9'), { ...naBase(RES_PT, 'v10'), 'testes-valor-padrao-novo': { molde: 'v10', trocada: false, ...res(3) } }, /a base não foi trocada em testes-valor-padrao-novo/],
  ['uma pasta com casos em dois moldes, como depois de rodar de novo na mesma pasta com outro --molde', naBase(RES_PT, 'v9'), { ...naBase(RES_PT, 'v10'), 'testes-valor-padrao-novo': { molde: 'v11', trocada: true, ...res(3) } }, /mistura moldes/],
];
for (const [nome, pt, en, motivo] of semBase) {
  const c = compararCru(pt, en);
  ok(c.code === 2 && motivo.test(c.out) && !/RESULTADO: PASS/.test(c.out), `comparar-bases: ${nome}: erro de uso, e não PASS (saída ${c.code}${c.code === 2 ? '' : `: ${ultima(c.out)}`})`);
}

// o caminho da bancada paga: os mesmos agents com a base em português (--molde scripts/pilot/molde-v9.md: a base troca
// do molde atual para o v9 na cópia) e em inglês (--molde com o roles.md: a base de sempre, que já é a do molde atual,
// sem troca na cópia), e o comparar-bases com os dois resumo.json que a bancada gravou
{
  const SAIDA_PT = join(temp(), 'pt'), SAIDA_EN = join(temp(), 'en');
  const ARQ_V9 = join(PILOTO, 'molde-v9.md'), ARQ_HOJE = join(RAIZ, 'skills/build-with-team/references/roles.md');
  const pt = deLente(NAO_PEGA, ['--caso', 'testes-limpo', '--vezes', '1', '--molde', ARQ_V9, '--saida', SAIDA_PT]);
  const marcaPt = linhas('marca.txt').join(), copiaPt = linhas('copia.txt').join();
  ok(pt.code === 0 && /^MOLDE: v9 \(.+molde-v9\.md\)$/m.test(pt.out) && marcaPt === `team-revisor-testes molde v9 ${LIMITE_V9}` && /^2 [1-9]\d*$/.test(copiaPt), `--molde molde-v9.md: a base do molde atual troca para a do v9, em português, num commit da cópia (${marcaPt.slice(0, 80)} · ${copiaPt})`);
  const en = deLente(NAO_PEGA, ['--caso', 'testes-limpo', '--vezes', '1', '--molde', ARQ_HOJE, '--saida', SAIDA_EN]);
  const marcaEn = linhas('marca.txt').join(), copiaEn = linhas('copia.txt').join();
  ok(en.code === 0 && new RegExp(`^MOLDE: v${V_ATUAL} \\(.+roles\\.md\\)$`, 'm').test(en.out) && marcaEn === `team-revisor-testes molde v${V_ATUAL} ${LIMITE_ATUAL}` && /^1 [1-9]\d*$/.test(copiaEn), `--molde roles.md: o agent roda na base do molde atual, sem troca nem commit a mais na cópia (${marcaEn.slice(0, 80)} · ${copiaEn})`);
  const rPt = lerResumo(SAIDA_PT)['testes-limpo-novo'], rEn = lerResumo(SAIDA_EN)['testes-limpo-novo'];
  ok(rPt?.molde === 'v9' && rPt.trocada === true && rPt.passou && rEn?.molde === `v${V_ATUAL}` && rEn.trocada === true && rEn.passou, `o resumo.json das duas saídas diz o molde e que a base é a do molde (${JSON.stringify(rPt)} · ${JSON.stringify(rEn)})`);
  const cmp = roda('node', [COMPARAR, SAIDA_PT, SAIDA_EN]);
  ok(cmp.code === 0 && ultima(cmp.out) === 'RESULTADO: PASS' && new RegExp(`^BASES: português no molde v9, inglês no molde v${V_ATUAL}$`, 'm').test(cmp.out), `comparar-bases: aceita as saídas da bancada com --molde molde-v9.md e com --molde roles.md${cmp.code ? `: ${cmp.out}` : ''}`);
  const cmpTrocado = roda('node', [COMPARAR, SAIDA_EN, SAIDA_PT]);
  ok(cmpTrocado.code === 2 && /molde acima/.test(cmpTrocado.out), 'comparar-bases: as mesmas saídas com o lugar trocado são erro de uso');
}

// ---------- 7. a língua das respostas da bancada (check-replies.mjs) ----------
console.log('\n== lingua-das-respostas');
{
  const LINGUA_R = join(PILOTO, 'check-replies.mjs');
  const pastaCom = (arquivos) => { const d = temp(); for (const [f, t] of Object.entries(arquivos)) writeFileSync(join(d, f), t); return d; };
  const PT = 'VERDICT: CHANGES\n\n## Spec\n- Critério 1: FEITO — `npm test` passou.\n- Critério 2: NÃO VERIFIQUEI — o comando usa a rede.\n\n## Achados\n1. src/api/pedidos.js:26 o desconto zero não é gravado, porque o `if` trata 0 como falso → comparar com `undefined`.\n\n## Notas\nNenhum.\n';
  const r1 = roda('node', [LINGUA_R, pastaCom({ 'testes-valor-padrao-novo-1.md': PT, 'resumo.json': '{}' })]);
  ok(r1.code === 0 && ultima(r1.out) === 'RESULTADO: PASS (0 de 1 resposta(s) com prosa em inglês)', `lingua-das-respostas: a resposta toda em português passa${r1.code ? `: ${r1.out}` : ''}`);
  const PARAGRAFO = 'The test only checks the value 500 and does not cover the default value of the field, which is why the bug passes.';
  const r2 = roda('node', [LINGUA_R, pastaCom({ 'a-1.md': PT, 'b-1.md': PT.replace('Nenhum.\n', `Nenhum.\n\n${PARAGRAFO}\n`) })]);
  ok(r2.code === 1 && /^b-1\.md: /m.test(r2.out) && r2.out.includes(`: ${PARAGRAFO}`) && !/^a-1\.md:/m.test(r2.out) && ultima(r2.out) === 'RESULTADO: FAIL (1 de 2 resposta(s) com prosa em inglês)', `lingua-das-respostas: a resposta com um parágrafo em inglês é acusada, com a linha, e a outra não${r2.code === 1 ? '' : `: ${r2.out}`}`);
  // uma resposta em inglês feita de linhas curtas, nenhuma com 3 palavras do inglês, é acusada pela soma
  const CURTA = 'VERDICT: CHANGES\n\n## Spec\n- Critério 2: PARCIAL — default value missing.\n\n## Achados\n1. test/pedidos.test.js:14 only 500 tested, zero never saved → add a case using 0.\n\n## Notas\nThe test never uses the default value.\n';
  const r5 = roda('node', [LINGUA_R, pastaCom({ 'e-1.md': CURTA })]);
  ok(r5.code === 1 && /^e-1\.md: \(na prosa toda, inglês 3, português 0\)$/m.test(r5.out), `lingua-das-respostas: a resposta em inglês de linhas curtas é acusada pela soma${r5.code === 1 ? '' : `: ${r5.out}`}`);
  // "for" e "if" estão na lista do inglês, mas aparecem em frase em português, e não contam
  const r6 = roda('node', [LINGUA_R, pastaCom({ 'f-1.md': 'VERDICT: CHANGES\n\n## Achados\n1. src/api/pedidos.js:26 se o desconto for zero e o campo for vazio, o if não grava.\n' })]);
  ok(r6.code === 0, `lingua-das-respostas: "se o desconto for zero… o if não grava" passa${r6.code ? `: ${r6.out}` : ''}`);
  const TECNICO = 'VERDICT: PASS\n\n## Achados\nNenhum.\n\n## Notas\n- O handler faz early return quando o payload vem vazio; o edge case do retry com backoff está coberto pelo test runner.\n- O mock do fetch não cobre o timeout, e o caso fica para o pull request seguinte.\n';
  const r3 = roda('node', [LINGUA_R, pastaCom({ 'c-1.md': TECNICO })]);
  ok(r3.code === 0, `lingua-das-respostas: termos técnicos em inglês no meio de frase em português passam${r3.code ? `: ${r3.out}` : ''}`);
  // o que é fixo ou citado não conta: o formato do molde em inglês dentro de um bloco de código, uma citação entre crases
  // e entre aspas, e um caminho
  const CITA = 'VERDICT: CHANGES\n\n## Achados\n1. src/api/pedidos.js:26 a base diz "the test that proves a value is saved also uses the default value", e o teste não faz isso → usar o 0.\n\n```markdown\nNotes that do not block. Optional. The first line is exactly the verdict.\n```\n\n## Notas\n- Rodei `the tests and the lint of this project` sem erro.\n';
  const r4 = roda('node', [LINGUA_R, pastaCom({ 'd-1.md': CITA })]);
  ok(r4.code === 0, `lingua-das-respostas: bloco de código, crases, aspas e caminhos em inglês não contam${r4.code ? `: ${r4.out}` : ''}`);
  const vazia = roda('node', [LINGUA_R, pastaCom({ 'resumo.json': '{}' })]), semPasta = roda('node', [LINGUA_R]), naoExiste = roda('node', [LINGUA_R, join(temp(), 'nao-existe')]);
  ok(vazia.code === 2 && /nenhuma resposta/.test(vazia.out) && semPasta.code === 2 && naoExiste.code === 2, `lingua-das-respostas: pasta sem resposta, sem argumento e pasta que não existe são erro de uso (${[vazia, semPasta, naoExiste].map((r) => r.code).join(' ')})`);
}

console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\ntudo ok');
process.exit(falhas.length ? 1 : 0);
