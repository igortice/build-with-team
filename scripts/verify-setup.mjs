#!/usr/bin/env node
// Dev: confere o step.mjs do setup com um rascunho de exemplo, sem projeto nenhum, numa pasta temporária.
// Roda um setup inteiro e os casos de borda, e abre a última página no Chrome headless, via CDP.
// Uso: node scripts/verify-setup.mjs. CHROME=<caminho> troca o executável (padrão: o Google Chrome do macOS).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PASSO = fileURLToPath(new URL('../skills/build-with-team/scripts/step.mjs', import.meta.url));
const falhas = [];
const temporarias = [];
process.on('exit', () => { for (const t of temporarias) try { rmSync(t, { recursive: true, force: true }); } catch {} });
// o time que o show da página leva: o viewer, com os dados embutidos, comprimido no #show-dados
const showDe = (pg) => { const m = pg.match(/id="show-dados">([^<]+)</); return m ? JSON.parse(gunzipSync(Buffer.from(m[1], 'base64')).toString()).viewer : ''; };
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas.push(msg); };

// a porta de entrada: uma skill só, com os cinco modos ligados pela tabela do SKILL.md
const SKILLS = fileURLToPath(new URL('../skills/', import.meta.url));
const SKILL = join(SKILLS, 'build-with-team');
const entrada = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
const cabecalho = entrada.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '';
const tabela = entrada.split(/^## The modes$/m)[1]?.split(/^## /m)[0] ?? '';
for (const modo of ['setup', 'show', 'update', 'retro', 'build']) {
  const linha = tabela.split('\n').find((l) => l.startsWith('|') && l.includes(`/build-with-team ${modo}`)) ?? '';
  ok(linha.includes(`[modes/${modo}.md](modes/${modo}.md)`) && existsSync(join(SKILL, 'modes', `${modo}.md`)), `porta de entrada: o modo ${modo} está na tabela, ligado a modes/${modo}.md, que existe`);
}
// o cabeçalho tem a descrição numa linha só; o limite do Agent Skills e do Codex é de 1.024, que pode ser contado em bytes: por isso a checagem conta bytes (UTF-8)
const descricao = cabecalho.match(/^description: (.+)$/m)?.[1] ?? '';
ok(descricao.length > 0 && Buffer.byteLength(descricao) <= 1024, `porta de entrada: a descrição cabe em 1.024 bytes (tem ${Buffer.byteLength(descricao)} bytes, ${[...descricao].length} caracteres)`);
ok(readdirSync(SKILLS).filter((n) => !n.startsWith('.')).join() === 'build-with-team', `skills/ tem uma pasta só, a build-with-team (tem ${readdirSync(SKILLS).join(', ')})`);
// O exemplo de aceite é copiado para times reais. Só pode conceder ações de navegador por nome.
const modeloTime = readFileSync(join(SKILL, 'references/team.md'), 'utf8');
const blocoAceite = modeloTime.split(/^# aceite:$/m)[1]?.split(/^---$/m)[0] ?? '';
const exemploMcp = blocoAceite.match(/^# +mcp: (\[.*\])/m)?.[1];
const ferramentas = JSON.parse(exemploMcp ?? '[]');
ok(ferramentas.length > 0 && ferramentas.every((nome) => /^mcp__[\w-]+__[\w-]+$/.test(nome)), 'aceite: o exemplo de MCP usa ferramentas individuais, sem curinga');
const ANTIGO = /build-with-team-(setup|show|update|retro)/;
const arquivos = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(join(d, e.name)) : e.isSymbolicLink() && statSync(join(d, e.name)).isDirectory() ? [] : [join(d, e.name)]));
const comNomeAntigo = arquivos(SKILLS).filter((f) => ANTIGO.test(f) || ANTIGO.test(readFileSync(f, 'utf8')));
ok(!comNomeAntigo.length, `nenhum arquivo em skills/ cita os quatro nomes antigos${comNomeAntigo.length ? `: ${comNomeAntigo.map((f) => f.slice(SKILLS.length)).join(', ')}` : ''}`);
ok(!/disable-model-invocation/.test(cabecalho), 'porta de entrada: o cabeçalho não tem mais o disable-model-invocation, que travaria a skill inteira');
ok(!/allow_implicit_invocation:\s*false/.test(readFileSync(join(SKILL, 'agents', 'openai.yaml'), 'utf8')), 'porta de entrada: o openai.yaml não tem mais o allow_implicit_invocation: false');

// cada cenário tem a sua pasta, como se fosse o <git-dir>/build-with-team de um projeto
function cenario(skill = 'setup') {
  const SAIDA = mkdtempSync(join(tmpdir(), 'verify-setup-'));
  temporarias.push(SAIDA);
  const grava = (r) => writeFileSync(join(SAIDA, 'rascunho.json'), JSON.stringify(r));
  const cru = (...a) => {
    try { return { ok: true, out: execFileSync(process.execPath, [PASSO, ...a], { env: { ...process.env, SAIDA }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
    catch (e) { return { ok: false, out: String(e.stderr) }; }
  };
  // como a skill faz: a resposta vai no resposta.txt, e não na linha de comando; o cru() passa os argumentos como vêm
  const roda = (...a) => {
    const k = a.indexOf('--resposta');
    if (k >= 0) { writeFileSync(join(SAIDA, 'resposta.txt'), a[k + 1]); a.splice(k, 2); }
    return cru(...a);
  };
  const pagina = () => readFileSync(join(SAIDA, `${skill}.html`), 'utf8');
  // os passos do histórico; o item do show, depois do Gravado, não é um passo
  const secoes = () => pagina().split('<section').slice(1).filter((x) => !x.startsWith(' class="passo depois'));
  const hist = () => readFileSync(join(SAIDA, 'historico.json'), 'utf8');
  return { SAIDA, grava, roda, cru, pagina, secoes, hist };
}

// ---------- o rascunho de exemplo, preenchido como o setup faria ----------
const agente = (id, tipo, titulo, extra = {}) => ({ id, tipo, titulo, proposta: `Por que ${titulo} está no desenho.`, ...extra });
const proposta = () => ({
  projeto: 'loja-exemplo',
  entendi: { stack: 'Node 20 com `pnpm`; API Fastify e Postgres.', valida: '`pnpm lint` e `pnpm test`, sem rede.', critico: 'o checkout e o estoque.' },
  fora: ['A lente de dados: o schema só muda por migration, e o "sempre parar" já cobre.'],
  negocio: { produto: 'A loja online de uma marca de roupas, para o cliente final e o financeiro.', regras: ['Estorno é sempre manual.', 'Desconto só por cupom aprovado.'], fora_do_escopo: ['frete'] },
  agents: [agente('spec-writer', 'produz', 'Spec-writer'), agente('revisor-codigo', 'revisa', 'Revisor de código'), agente('revisor-testes', 'revisa', 'Revisor de testes'),
    agente('lente-seguranca', 'lente', 'Lente segurança'), agente('lente-ux', 'lente', 'Lente UX')],
});
const comModelos = (r, fs) => ({ ...r, ferramentas: fs, agents: r.agents.map((a) => ({ ...a, modelos: Object.fromEntries(fs.map((f) => [f, f === 'claude' ? 'sonnet · xhigh' : 'gpt-6 · high'])) })) });
const builder = (fs) => ({ modelos: Object.fromEntries(fs.map((f) => [f, f === 'claude' ? 'opus · high' : 'gpt-6 · xhigh'])), exigido: false, base: 'main', validar: ['pnpm lint', 'pnpm test'], sempre_parar: ['credenciais', 'migrations'], allowlist: fs.includes('claude') });
const completo = (r) => ({
  ...r, agents: r.agents.map((a) => ({
    ...a, sub: a.tipo === 'lente' ? 'entra se tocar nela' : 'roda em toda feature', faz: `O ${a.titulo} faz a sua parte.`, cuida: ['o checkout'], skills: [], regras: ['Seguir o `AGENTS.md`.'], responde: 'PASS ou CHANGES',
    ...(a.tipo === 'lente' && { quando: 'a mudança mexe nisso', checa: ['um item'] }),
  })),
});

// ---------- 1) um setup inteiro, só Claude, com uma lente recusada e um ajuste no rascunho ----------
{
  const painel = cenario(), p = proposta();
  painel.grava(p);
  ok(painel.roda('abertura').ok && painel.roda('negocio').ok, 'consulta: abre no passo de negócio');
  const atualizar = (estado, resumo) => {
    painel.grava({ ...p, consulta: { estado, resumo } });
    return painel.roda('refazer').ok;
  };
  ok(atualizar('consultando', 'Claude Code e Codex') && painel.secoes().at(-1).includes('só lendo'), 'consulta: durante a leitura não pede resposta');
  ok(atualizar('concluida', 'Sem ganho <script>') && atualizar('concluida', 'Sem ganho <script>') &&
    painel.pagina().includes('Sem ganho &lt;script&gt;') && !painel.pagina().includes('Consultando referências da VoltAgent') &&
    painel.secoes().length === 2 && (painel.pagina().match(/role="status"/g) || []).length === 1,
    'consulta: conclusão sem duplicar etapas, conteúdo escapado');
  ok(atualizar('indisponivel', 'Acesso negado') && !atualizar('erro', 'texto') && !atualizar('parcial', ' '), 'consulta: aceita indisponibilidade e recusa estado inválido ou resumo vazio');
  painel.grava(p);
  ok(painel.roda('proposta', '--resposta', 'Produto confirmado').ok && !JSON.parse(painel.hist()).passos.at(-1).r.consulta,
    'consulta: a resposta do usuário fica na transição normal e o resumo permanece no histórico do passo anterior');
}
console.log('\n1) setup inteiro');
const c = cenario();
let r = { projeto: 'loja-exemplo' }, x0;
c.grava(r); ok(c.roda('abertura').ok, 'abertura só com o projeto');
ok(c.roda('ler', '--resposta', 'Sim, começar').ok && /agora · só lendo/.test(c.secoes().at(-1)), 'ler: o chip diz que o setup só está lendo');
r = proposta(); c.grava(r);
ok(c.roda('entendi').ok && /✓ lido/.test(c.secoes()[1]), 'entendi; no histórico, o ler fica "✓ lido"');
// o negócio: os três quadros, no padrão do "O que entendi"
c.grava({ ...r, negocio: undefined });
x0 = c.roda('negocio');
ok(!x0.ok && /"negocio" precisa de "produto"/.test(x0.out), 'negocio sem o negócio no rascunho: recusado, dizendo o que falta');
c.grava({ ...r, negocio: { ...r.negocio, regras: [...r.negocio.regras, '<img src=x onerror=alert(1)>'] } });
ok(c.roda('negocio', '--resposta', 'o checkout').ok && ['O produto e para quem', 'Regras que nunca mudam', 'Fora do escopo'].every((k) => c.secoes().at(-1).includes(k)) && !/<img src=x/.test(c.pagina()),
  'negocio: os três quadros do negócio, com o texto escapado');
ok(!/· novo|class="sai"/.test(c.secoes().at(-1)), 'negocio no setup: nada marcado como novo nem como sai');
c.grava({ ...r, negocio: undefined });
x0 = c.roda('proposta');
ok(!x0.ok && /"negocio"/.test(x0.out), 'setup: depois do passo do negócio, o rascunho sem ele é recusado (é dele que o negocio.md é gravado)');
c.grava({ ...r, agents: r.agents.map(({ proposta: _, ...a }) => a) });
x0 = c.roda('proposta');
ok(!x0.ok && /falta "proposta"/.test(x0.out), 'proposta sem a frase de cada caixa: recusada');
c.grava({ ...r, fora: [{ nome: 'dados', motivo: 'há só uma migration' }] });
x0 = c.roda('proposta');
ok(!x0.ok && /"fora" é uma lista de frases/.test(x0.out), 'fora com objetos no lugar de frases: recusado (sairia "[object Object]" na página)');
c.grava(r);
ok(c.roda('proposta', '--resposta', 'checkout').ok, 'proposta');
ok(!/onerror/.test(c.secoes().find((x) => /<h2[^>]*>O negócio<\/h2>/.test(x))), 'no histórico, o negócio mostra o que foi confirmado no passo seguinte, e não a sugestão');
const prop = c.secoes().at(-1);
ok((prop.match(/<article class="cartao/g) || []).length === 5 && (prop.match(/class="nome">Lente [^<]*\?<\/h3><span class="tag">proposta/g) || []).length === 2,
  'proposta: um cartão por caixa, e as 2 lentes com "?" e a etiqueta "proposta"');
ok(c.roda('ferramentas', '--resposta', 'Sim, próximo').ok, 'ferramentas');
ok(/Escolha 1 de 7/.test(c.secoes().at(-1)), 'só Claude: 7 escolhas (com allowlist, sem base)');
r = { ...r, ferramentas: ['claude'] }; c.grava(r);
ok(c.roda('lentes', '--resposta', 'Claude').ok, 'lentes');
const lentesAntes = c.secoes().at(-1);
ok((lentesAntes.match(/class="nome">Lente [^<]*\?/g) || []).length === 2, 'no passo das lentes, as 2 propostas aparecem com "?"');
// a lente UX foi recusada: sai do rascunho
r = comModelos({ ...r, agents: r.agents.filter((a) => a.id !== 'lente-ux') }, ['claude']); c.grava(r);
ok(c.roda('modelos', '--resposta', 'Só segurança').ok, 'modelos');
ok((c.secoes().find((x) => /<h2[^>]*>Lentes<\/h2>/.test(x)).match(/class="nome">Lente [^<]*\?/g) || []).length === 2, 'o passo das lentes, no histórico, ainda mostra as 2 propostas (o retrato não muda)');
const nRevs = (c.secoes().at(-1).match(/data-no="rev">/g) || []).length;
ok(nRevs === 3, `no passo dos modelos, o fluxo tem 3 revisores: código, testes e segurança (${nRevs})`);
// a allowlist só entra no rascunho depois da resposta, como o setup faz
r = { ...r, builder: { ...builder(['claude']), allowlist: undefined } }; c.grava(r);
for (const p of ['builder', 'validar', 'parar', 'allowlist']) ok(c.roda(p, '--resposta', 'ok').ok, p);
r.builder.allowlist = true; c.grava(r);
ok(!c.roda('base').ok, 'base sem "perguntar_base" é recusada');
ok(!c.roda('rascunho', '--resposta', 'Sim').ok, 'rascunho incompleto (sem faz, cuida, responde) é recusado');
c.grava({ ...r, agents: r.agents.filter((a) => a.id !== 'revisor-testes') });
x0 = c.roda('refazer');
ok(!x0.ok && /falta o agent "revisor-testes"/.test(x0.out), 'rascunho sem um agent do núcleo: recusado, dizendo qual falta');
r = completo(r); c.grava(r);
ok(c.roda('rascunho', '--resposta', 'Sim').ok, 'rascunho completo');
ok(!/novo/.test(c.secoes().at(-1).replace(/class="[^"]*"/g, '')), '1º rascunho: nada marcado como novo');
r.agents[2].skills = [{ nome: 'diagnosing-bugs' }]; c.grava(r);
ok(c.roda('rascunho', '--resposta', 'O revisor de testes usa a diagnosing-bugs').ok, '2º rascunho, com uma skill a mais');
const r2 = c.secoes().at(-1);
ok(/Revisor de testes<\/h3><span class="tag">[^<]*· novo · skills/.test(r2) && (r2.match(/· novo · skills/g) || []).length === 2, '2º rascunho: só o revisor de testes leva "novo · skills" (no fluxo e no cartão)');
const allow = c.secoes().find((x) => /<h2[^>]*>Permissões de comandos<\/h2>/.test(x));
ok(/permissões de comandos: sim/.test(allow) && !/a escolher/.test(allow), 'no histórico, o passo da allowlist mostra o valor respondido');
const versoes = c.secoes().filter((x) => /class="num">Etapa 4 de 5 · Rascunho final/.test(x));
ok(versoes.length === 2 && !/class="cartao/.test(versoes[0]) && /versão mais nova/.test(versoes[0]) && /class="cartao/.test(versoes[1]), 'só a versão mais nova do rascunho leva os cartões; a anterior fica com o fluxo');
ok(c.roda('gravado', '--resposta', 'Aprovo').ok, 'gravado');
const pg = c.pagina();
ok(pg.includes('setup · gravado em .agents/team/') && /concluído/.test(c.secoes().at(-1)), 'gravado: etiqueta e chip "concluído"');
ok((pg.match(/agora · responda no chat/g) || []).length === 0 && (pg.match(/class="passo atual"/g) || []).length === 1, '"agora" só no passo atual');
ok(/e a allowlist/.test(c.secoes().at(-1)), 'gravado cita a allowlist aceita');
const kb = Buffer.byteLength(pg) / 1024;
ok(kb < 300, `página abaixo de 300 KB (${Math.round(kb)} KB, ${c.secoes().length} passos)`);
ok(!/<script src|<link /.test(pg), 'tudo inline, sem arquivo externo');

// ---------- o ensaio do time, opcional, depois do Gravado: o placar e um cartão de decisão por ajuste ----------
console.log('\nensaio');
const REGRA = 'Seguir o `AGENTS.md`.';
const ensaio = () => ({
  agents: [
    { id: 'revisor-codigo', regras: [{ texto: REGRA, plantado: '`src/a.js:3`: um helper novo no lugar do de hoje', pegou: true }], limpa: 'PASS' },
    { id: 'revisor-testes', regras: [{ texto: REGRA, plantado: '`test/a.test.js:9`: um teste pulado', pegou: false }], limpa: 'falso positivo' },
    { id: 'lente-seguranca', regras: [{ texto: REGRA, plantado: '`src/rota.js:4`: rota sem o authGuard' }], nao_rodou: 'barrado pelo modo automático' },
  ],
  ajustes: [
    { agent: 'revisor-testes', plantado: 'Plantei: `test/a.test.js:9` <img src=x onerror=alert(1)>', disse: 'PASS, viu o `it.skip` só em Notas', antes: REGRA, depois: 'Um teste pulado (`it.skip`) é CHANGES.' },
    { agent: 'revisor-testes', plantado: 'Mudança limpa: a rota de saúde devolve a versão', disse: 'CHANGES, pediu um teste que já existe', depois: 'Um teste que já cobre o caso conta como teste.' },
  ],
});
const hGravado = c.hist();
const recusado = (e, re, msg) => { c.grava({ ...r, ensaio: e }); const y = c.roda('ensaio'); ok(!y.ok && re.test(y.out) && c.hist() === hGravado, msg); };
recusado(undefined, /falta "ensaio\.agents"/, 'ensaio sem "ensaio": recusado, histórico intacto');
recusado({ ...ensaio(), ajustes: [ensaio().ajustes[1]] }, /regra não pega "Seguir o `AGENTS\.md`\." precisa de um ajuste/, 'ensaio: uma regra não pega sem o seu ajuste é recusada');
recusado({ ...ensaio(), agents: [{ ...ensaio().agents[0], regras: [{ texto: 'Outra regra', plantado: 'x', pegou: true }] }] }, /faltam regras do agent no ensaio: Seguir[\s\S]*não são regras do agent: Outra regra/, 'ensaio: o placar tem de ter todas as regras do agent, e só elas');
recusado({ ...ensaio(), agents: [{ ...ensaio().agents[0], id: 'spec-writer' }] }, /"spec-writer" não é um revisor nem uma lente/, 'ensaio: o spec-writer não é ensaiado');
recusado({ ...ensaio(), agents: [{ ...ensaio().agents[1], limpa: 'falso positivo' }], ajustes: [ensaio().ajustes[0]] }, /falso positivo na mudança limpa precisa do seu ajuste/, 'ensaio: um falso positivo sem o seu ajuste é recusado');
recusado({ ...ensaio(), agents: [ensaio().agents[0], ensaio().agents[0]] }, /repete um agent/, 'ensaio: um agent repetido no placar é recusado');
recusado({ ...ensaio(), ajustes: [ensaio().ajustes[0], { ...ensaio().ajustes[0], plantado: 'outro lugar' }] }, /falso positivo na mudança limpa precisa do seu ajuste/, 'ensaio: dois ajustes da mesma regra não pega não contam como o do falso positivo');
recusado({ ...ensaio(), ajustes: [...ensaio().ajustes, { ...ensaio().ajustes[1], depois: 'outro texto' }] }, /ajustes\[2\]: repete o agent e o "plantado"/, 'ensaio: um ajuste repetido (o mesmo agent e o mesmo plantado) é recusado');
recusado({ agents: {}, ajustes: [ensaio().ajustes[0]] }, /falta "ensaio\.agents"[\s\S]*ajustes\[0\]: precisa de "agent"/, 'ensaio: "agents" que não é lista, com ajustes, dá a lista de problemas, sem quebrar');
recusado({ ...ensaio(), agents: [{ ...ensaio().agents[0], regras: [ensaio().agents[0].regras[0], { ...ensaio().agents[0].regras[0], plantado: 'b.js:4' }] }] }, /uma regra aparece mais de uma vez/, 'ensaio: uma regra repetida no placar é recusada');
recusado({ ...ensaio(), ajustes: [...ensaio().ajustes, { ...ensaio().ajustes[1], agent: 'lente-seguranca' }] }, /ajustes\[2\]: precisa de "agent" \(um dos ensaiados que rodaram\)/, 'ensaio: um ajuste de um agent que não rodou é recusado');
r = { ...r, ensaio: ensaio() }; c.grava(r);
ok(c.roda('ensaio', '--resposta', 'Ensaiar os 3 agents').ok, 'ensaio');
const en = c.secoes().at(-1), pgE = c.pagina();
ok(/class="passo atual"[^>]*>\s*<header><span class="num">Opcional · v\d+<\/span><h2[^>]*>Ensaio do time<\/h2><span class="agora-chip">agora · responda no chat/.test(en), 'ensaio: um passo a mais, "Opcional", no passo atual, com o chip de responder no chat');
ok(/Placar: pegou 1 de 2 regras<\/h4><span class="selo">2 ajustes propostos/.test(en) && /1 falso positivo, e 1 agente não rodou\./.test(en), 'ensaio: o placar conta só quem rodou, com o falso positivo e quem não rodou');
ok(/class="bvl feito"><h4>Revisor de código<\/h4><span class="selo ok-selo">✓ pegou 1 de 1/.test(en) && /<h4>Revisor de testes<\/h4><span class="selo">pegou 0 de 1 · 1 falso positivo/.test(en) && /class="bvl pend"><h4>Lente segurança<\/h4><p class="vazio">não rodou: barrado/.test(en),
  'ensaio: um cartão por agent, verde quando pegou tudo, e tracejado quando não rodou');
ok((en.match(/class="bvl cor-revisa agora"><h4>\d · Revisor de testes<\/h4><span class="selo">ajuste proposto/g) || []).length === 2 && (en.match(/<li class="sai">/g) || []).length === 1 && /a regra entra no papel/.test(en),
  'ensaio: um cartão de decisão por ajuste, em âmbar; a regra que muda sai riscada, e a nova só entra');
ok(!pgE.includes('<img src=x') && pgE.includes('&lt;img src=x onerror=alert(1)&gt;'), 'ensaio: o texto do ajuste sai escapado');
const ordemPg = ['>Gravado</h2>', 'id="tshow"', '>Ensaio do time</h2>'].map((t) => pgE.indexOf(t));
ok(ordemPg.every((k, j) => k > (ordemPg[j - 1] ?? -1)), 'o show fica logo depois do Gravado, antes do ensaio');
ok(/<section class="passo depois" aria-labelledby="tshow">\s*<header><span class="num">[^<]*<\/span><h2 id="tshow">Ver o time no show<\/h2><\/header>\s*<div class="grupo um"><div class="bvl"><h4>O seu time no show<\/h4>\s*<p>/.test(pgE), 'com o ensaio depois, o show perde o "agora": sem o chip, sem o .ativo e sem o cartão em âmbar');
ok((pgE.match(/class="passo atual"/g) || []).length === 1 && pgE.includes('setup · gravado em .agents/team/'), 'ensaio: um passo atual só, e a etiqueta continua "gravado"');
// a decisão: o 1º ajuste aceito (a regra já trocada no rascunho), o 2º recusado
r = structuredClone(r);
r.agents.find((a) => a.id === 'revisor-testes').regras = [r.ensaio.ajustes[0].depois];
r.ensaio.ajustes[0].aceito = true; r.ensaio.ajustes[1].aceito = false; c.grava(r);
ok(c.roda('ensaio', '--resposta', 'Aceito o 1; o 2 não').ok, 'ensaio: a decisão, com a regra aceita já no rascunho, é uma versão nova');
const ens = c.secoes().filter((x) => />Ensaio do time<\/h2>/.test(x));
ok(ens.length === 2 && !/Por agent/.test(ens[0]) && /versão mais nova/.test(ens[0]) && /Aceito o 1; o 2 não/.test(ens[0]), 'ensaio: a versão anterior fica só com o placar e a resposta');
ok(/<span class="resp">[\s\S]*concluído/.test(ens[1].split('</header>')[0]) && /✓ decidido/.test(ens[1]), 'ensaio: com tudo decidido, o passo fica concluído');
ok(/class="bvl cor-revisa novo"><h4>1 · Revisor de testes<\/h4><span class="selo novo-selo">aceito/.test(ens[1]) && /class="bvl cor-revisa pend"><h4>2 · Revisor de testes<\/h4><p class="vazio">recusado: o papel fica como está/.test(ens[1]), 'ensaio: o aceito com o realce de novo, o recusado tracejado');
ok(Buffer.byteLength(c.pagina()) / 1024 < 300, 'ensaio: a página continua abaixo de 300 KB');
ok(showDe(c.pagina()).includes('Um teste pulado') && c.pagina().includes('setup · gravado em .agents/team/'), 'ensaio no setup: o show leva a regra aceita, que já foi gravada');

// no setup, o ensaio só vem depois do Gravado: antes, os agents ainda não existem
const g0 = cenario();
g0.grava({ ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']), ensaio: { agents: [{ id: 'revisor-codigo', regras: [{ texto: REGRA, plantado: 'a.js:3', pegou: true }], limpa: 'PASS' }], ajustes: [] } });
g0.roda('abertura'); g0.roda('rascunho');
x0 = g0.roda('ensaio');
ok(!x0.ok && /o ensaio vem depois do passo "gravado"/.test(x0.out), 'setup: o ensaio antes do Gravado é recusado');

// ---------- 2) só Codex ----------
console.log('\n2) só Codex');
const d = cenario();
d.grava({ projeto: 'x' }); d.roda('abertura');
let rc = proposta(); d.grava(rc); d.roda('proposta'); d.roda('ferramentas');
rc = { ...rc, ferramentas: ['codex'] }; d.grava(rc);
d.roda('lentes', '--resposta', 'Codex');
ok(/Escolha 2 de 6/.test(d.secoes().at(-1)), 'só Codex: 6 escolhas, sem allowlist');
ok(/Escolha 1 de 7/.test(d.secoes().at(-2)), 'o passo das ferramentas, no histórico, continua com 7');
ok(!d.roda('allowlist').ok, 'allowlist recusada num time só Codex');
d.grava({ ...comModelos(rc, ['codex']), builder: builder(['codex']) }); d.roda('modelos');
ok(d.roda('builder').ok && /<div class="bvl"><h4>Base e permissões<\/h4><ul/.test(d.secoes().at(-1)), 'só Codex, sem base para perguntar: o cartão Base e permissões fica neutro, sem "✓ escolhido"');

// ---------- 3) base perguntada ----------
console.log('\n3) base perguntada');
const e = cenario();
e.grava({ ...proposta(), perguntar_base: true }); e.roda('abertura'); e.roda('ferramentas');
ok(/Escolha 1 de 8/.test(e.secoes().at(-1)), 'com a base: 8 escolhas');
e.grava({ ...comModelos({ ...proposta(), perguntar_base: true }, ['claude']), builder: { ...builder(['claude']), allowlist: undefined } });
ok(['lentes', 'modelos', 'builder', 'validar', 'parar', 'base'].every((p) => e.roda(p).ok) && /class="bvl agora"><h4>Base e permissões<\/h4><span class="selo">Escolha 7 de 8 · agora/.test(e.secoes().at(-1)),
  'base perguntada: o cartão Base e permissões fica em destaque na escolha da base');
ok(e.roda('allowlist').ok && /class="bvl agora"><h4>Base e permissões<\/h4><span class="selo">Escolha 8 de 8 · agora/.test(e.secoes().at(-1)), 'e continua em destaque na escolha da allowlist, que ele também mostra');

// ---------- 4) entradas ruins ----------
console.log('\n4) entradas ruins');
const hAntes = c.hist();
c.grava({ ...proposta(), ferramentas: ['claude'] });
let x = c.roda('modelos');
ok(!x.ok && /modelos/.test(x.out) && c.hist() === hAntes, 'modelos sem "modelos" nos agents: recusado, histórico intacto');
x = c.roda('xyz');
ok(!x.ok && /passo inválido/.test(x.out) && c.hist() === hAntes, 'passo inválido: recusado, histórico intacto');
writeFileSync(join(c.SAIDA, 'rascunho.json'), '{ quebrado');
x = c.roda('refazer');
ok(!x.ok && /Não consegui ler/.test(x.out) && c.hist() === hAntes, 'JSON quebrado: recusado, histórico intacto');
const f = cenario();
f.grava({ projeto: 'x' });
ok(!f.roda('entendi').ok, 'histórico vazio sem abertura: o entendi pede "entendi"');
ok(!f.roda('refazer').ok, 'refazer com o histórico vazio: recusado');
const fz = cenario();
fz.grava(proposta()); fz.roda('abertura'); fz.roda('proposta'); fz.roda('ferramentas');
x = fz.roda('lentes');
ok(!x.ok && /"ferramentas"/.test(x.out), 'lentes sem "ferramentas" no rascunho: recusado, em vez de cair no Claude');
fz.grava({ ...proposta(), ferramentas: ['Codex'] }); x = fz.roda('lentes');
ok(!x.ok && /"ferramentas"/.test(x.out), 'ferramenta com nome errado: recusada');
writeFileSync(join(fz.SAIDA, 'historico.json'), '{"passos": [{"id": "aber');
x = fz.roda('refazer');
ok(!x.ok && /Rode a abertura de novo/.test(x.out) && !/at file:/.test(x.out), 'histórico ilegível: mensagem clara, sem stack trace');
fz.grava(proposta());
ok(fz.roda('abertura').ok && fz.secoes().length === 1, 'histórico ilegível: a abertura recomeça a página');

// ---------- 5) resposta com HTML, vazia e passo repetido ----------
console.log('\n5) respostas');
const g = cenario();
g.grava(proposta()); g.roda('abertura'); g.roda('entendi');
g.roda('proposta', '--resposta', '<img src=x onerror=alert(1)> & "aspas"');
ok(!g.pagina().includes('<img src=x') && g.pagina().includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;aspas&quot;'), 'resposta com HTML sai escapada');
ok(g.roda('ferramentas', '--resposta', '').ok, 'resposta vazia não quebra');
const n = g.secoes().length;
g.roda('ferramentas');
ok(g.secoes().length === n, 'repetir o último passo sem resposta redesenha, sem passo novo');
// a resposta nunca passa pelo shell: na linha de comando, uma resposta com crases ou $(...) seria executada
x = g.cru('lentes', '--resposta', 'Claude');
ok(!x.ok && /resposta\.txt/.test(x.out), 'a resposta na linha de comando é recusada, apontando o resposta.txt');
const crases = 'Claude; validar com `make test` e $(whoami)';
writeFileSync(join(g.SAIDA, 'resposta.txt'), crases);
x = g.cru('refazer');
ok(!x.ok && /não leva resposta/.test(x.out), 'refazer com uma resposta pendente: recusado, para ela não ir ao passo errado');
g.grava({ ...proposta(), ferramentas: ['claude'] });
ok(g.cru('lentes').ok && JSON.parse(g.hist()).passos.at(-2).resposta === crases && !existsSync(join(g.SAIDA, 'resposta.txt')),
  'a resposta com crases e $(...) chega literal ao histórico, e o resposta.txt é apagado');
g.grava(proposta()); g.roda('abertura');
ok(g.secoes().length === 1, 'abertura zera o histórico');

// ---------- 6) update: o mesmo script, com o roteiro do update e o "novo" comparando com o time de hoje ----------
console.log('\n6) update');
const u = cenario('update');
const timeHoje = { ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']) };
u.grava(timeHoje);
ok(u.roda('abertura', '--skill', 'update').ok && /As 4 etapas/.test(u.secoes().at(-1)), 'update: abertura com as 4 etapas');
ok(u.roda('conferir', '--resposta', 'Sim, começar').ok && /agora · só lendo/.test(u.secoes().at(-1)), 'update: conferir, só lendo');
x = u.roda('conferir', '--skill', 'retro');
ok(!x.ok && /--skill retro/.test(x.out), 'update aberto: um passo com --skill retro é recusado, em vez de misturar as duas');
const recusa = u.roda('ferramentas');
ok(!recusa.ok && /passo inválido para o update/.test(recusa.out), 'update: um passo do setup é recusado, dizendo por quê');
u.grava({ ...timeHoje, conferir: [{ titulo: 'Base dos papéis', texto: '6 papéis na v2; o molde é a v3.' }, { titulo: 'Adaptadores', texto: 'a lente UX sem o `mcp` do team.md.' }] });
ok(u.roda('fora').ok && (u.secoes().at(-1).match(/class="bvl novo"><h4>[^<]*<\/h4><span class="selo novo-selo">vai para o rascunho/g) || []).length === 2, 'update: "O que está fora de dia" com um cartão por item, com o realce de "novo"');
u.grava({ ...timeHoje, conferir: [] });
ok(u.roda('fora').ok && /Em dia com os moldes/.test(u.secoes().at(-1)), 'update: sem nada fora de dia, um cartão só, "Em dia com os moldes"');
u.grava(timeHoje);
ok(u.roda('hoje', '--resposta', 'ok').ok && !/· novo/.test(u.secoes().at(-1)), 'update: o time de hoje, sem nada marcado como novo');
const pedido1 = structuredClone(timeHoje);
pedido1.agents[2].skills = [{ nome: 'diagnosing-bugs' }];
pedido1.agents = pedido1.agents.filter((a) => a.id !== 'lente-ux');
u.grava(pedido1);
ok(u.roda('pedido', '--resposta', 'O revisor de testes usa a diagnosing-bugs, e a lente UX sai').ok, 'update: mudança 1');
const ped = u.secoes().at(-1);
ok(/<h2[^>]*>Mudança 1<\/h2>/.test(ped) && /Revisor de testes<\/p><span class="tag">[^<]*· novo · skills/.test(ped), 'mudança 1: o revisor de testes leva "novo · skills" no fluxo');
ok(/mini cor-lente t-lente sai"/.test(ped) && /Lente UX<\/p><span class="tag">sai</.test(ped), 'mudança 1: a lente UX fica no fluxo, apagada, com "sai"');
ok(/Revisor de código, Revisor de testes e Lente segurança revisam em paralelo;[^<]* Lente UX sai do time\./.test(ped), 'mudança 1: o texto para leitor de tela não conta a lente que sai como revisora');
const rasc = structuredClone(pedido1);
rasc.builder.validar = [...rasc.builder.validar, 'pnpm typecheck'];
u.grava(rasc);
ok(u.roda('rascunho', '--resposta', 'O validar roda também o typecheck').ok, 'update: rascunho final');
const ras = u.secoes().at(-1);
ok((ras.match(/class="bvl novo"/g) || []).length === 1 && /Validar<\/h4><span class="selo novo-selo">novo/.test(ras) && (ras.match(/class="bvl"/g) || []).length === 3, 'rascunho: só o Validar ganha "novo" no grupo, e os outros ficam neutros');
ok(/class="cartao cor-lente t-lente sai"/.test(ras) && /class="cartao cor-revisa novo"/.test(ras), 'rascunho: o cartão que mudou fica em destaque, e o da lente que sai, apagado');
const pedHist = u.secoes().find((x) => /<h2[^>]*>Mudança 1<\/h2>/.test(x));
ok(/mini cor-lente t-lente sai"/.test(pedHist) && /versão mais nova/.test(pedHist) && !/class="cartao/.test(pedHist), 'no histórico, a mudança 1 mantém o "sai" e deixa os cartões para a versão mais nova');
ok(u.roda('gravado', '--resposta', 'Aprovo').ok && /Depois do update/.test(u.pagina()), 'update: gravado, com o item do show "Depois do update"');
const grav = u.secoes().at(-1);
ok(/Saiu: Lente UX\./.test(grav) && /Mudou: Revisor de testes \(skills\)\./.test(grav) && /No builder, mudou: Validar\./.test(grav) && !/Entrou:/.test(grav), 'update: o Gravado resume o que mudou em relação ao time de hoje');
ok(Buffer.byteLength(u.pagina()) / 1024 < 300, `update: página abaixo de 300 KB (${Math.round(Buffer.byteLength(u.pagina()) / 1024)} KB)`);
// o validar-final: o cartão Validar mostra os dois níveis com as peças de hoje, e um time sem ele fica como antes
const uV = cenario('update');
uV.grava(timeHoje);
uV.roda('abertura', '--skill', 'update'); uV.roda('conferir', '--resposta', 'Sim, começar');
ok(uV.roda('hoje', '--resposta', 'ok').ok && !/a cada rodada|no fim, uma vez/.test(uV.secoes().at(-1)), 'validar-final: o time sem o campo mostra o Validar como antes');
const comFinal = structuredClone(timeHoje);
comFinal.builder.validar_final = ['pnpm test:tudo'];
uV.grava(comFinal);
ok(uV.roda('pedido', '--resposta', 'A suíte inteira só no fim').ok, 'validar-final: pedido');
ok(uV.roda('rascunho', '--resposta', 'ok').ok, 'validar-final: rascunho');
const rv = uV.secoes().at(-1);
const cartaoV = (rv.match(/<h4>Validar<\/h4>[\s\S]*?(?=<div class="bvl|$)/) || [''])[0];
ok(/a cada rodada/.test(cartaoV) && /no fim, uma vez/.test(cartaoV) && cartaoV.includes('pnpm test:tudo') && timeHoje.builder.validar.every((c) => cartaoV.includes(c)), 'validar-final: o cartão Validar mostra o de cada rodada e o do fim');
ok(/Validar<\/h4><span class="selo novo-selo">novo/.test(rv) && (rv.match(/class="bvl novo"/g) || []).length === 1, 'validar-final: só o Validar ganha "novo" no grupo');
comFinal.builder.validar_final = 'pnpm test:tudo';
uV.grava(comFinal);
ok(!uV.roda('rascunho', '--resposta', 'ok').ok, 'validar-final: um texto no lugar da lista é recusado');
delete comFinal.builder.validar_final; comFinal.builder['validar-final'] = ['pnpm test:tudo'];
uV.grava(comFinal);
x = uV.roda('rascunho', '--resposta', 'ok');
ok(!x.ok && /use "validar_final"/.test(x.out), 'validar-final: a chave com hífen é recusada, dizendo o nome certo');
// o campo idioma no step.mjs: o rascunho de um time em inglês, com a "fala" na lente, passa e chega ao show do Gravado.
// O step.mjs não grava o team.json (quem grava é o modo, pelo data.md): o campo fica no rascunho guardado no histórico
const FALA_LENTE = 'I come in when the change touches the screens.';
const uI = cenario('update');
// num time que não é em português do Brasil, todo agent leva a "fala" (a lente-ux, a que o show confere)
const timeEn = { ...structuredClone(timeHoje), idioma: 'en' };
for (const a of timeEn.agents) a.fala = a.id === 'lente-ux' ? FALA_LENTE : `I am the ${a.titulo}, and I do my part.`;
{
  const painel = cenario('update'), anterior = structuredClone(timeEn);
  anterior.builder.orientacoes = ['Old guidance', 'Retain this guidance'];
  painel.grava(anterior);
  painel.roda('abertura', '--skill', 'update');
  painel.grava({ ...anterior, consulta: { estado: 'parcial', resumo: 'Claude only' } });
  ok(painel.roda('hoje').ok && painel.pagina().includes('Partial VoltAgent results'), 'consulta: resultado parcial em inglês');
  const proximo = structuredClone(anterior);
  proximo.builder.orientacoes = ['Retain this guidance', 'Verify the cited passage'];
  painel.grava(proximo);
  ok(painel.roda('rascunho').ok && painel.secoes().at(-1).includes('<li class="sai">Old guidance') &&
    painel.secoes().at(-1).includes('Verify the cited passage <b>') && painel.secoes().at(-1).includes('<li>Retain this guidance</li>'),
    'orientações: o rascunho distingue o que sai, entra e permanece');
  ok(painel.roda('gravado').ok && showDe(painel.pagina()).includes('Verify the cited passage') && !showDe(painel.pagina()).includes('Old guidance'),
    'orientações: somente as aprovadas chegam ao Show');
}
uI.grava(timeEn);
uI.roda('abertura', '--skill', 'update'); uI.roda('conferir', '--resposta', 'Sim, começar');
ok(uI.roda('hoje', '--resposta', 'ok').ok && uI.roda('pedido', '--resposta', 'Nada muda').ok, 'idioma: o update de um time com "idioma": "en" abre e segue até o pedido');
const { idioma: _semIdioma, ...timePt } = timeEn;
uI.grava(timePt);
x = uI.roda('rascunho', '--resposta', 'ok');
ok(!x.ok && /lente-ux\): a lente não leva "fala"/.test(x.out), 'idioma: no step.mjs, o rascunho sem "idioma" segue recusando a lente com "fala"');
uI.grava(timeEn);
ok(uI.roda('rascunho', '--resposta', 'ok').ok, 'idioma: o step.mjs aceita o rascunho com "idioma": "en" e a lente com "fala"');
ok(uI.roda('gravado', '--resposta', 'Aprovo').ok && JSON.parse(uI.hist()).passos.at(-1).r?.idioma === 'en' && showDe(uI.pagina()).includes(FALA_LENTE),
  'idioma: no Gravado, o rascunho do histórico traz o "idioma", e a fala da lente chega ao show da página');
// a abertura com um rascunho errado, corrigida pelo refazer, troca também o time de hoje
const u2 = cenario('update');
const velho = structuredClone(timeHoje);
velho.agents[1].regras = ['Uma regra que não é a de hoje.'];
u2.grava(velho); u2.roda('abertura', '--skill', 'update');
u2.grava(timeHoje); u2.roda('refazer'); u2.roda('conferir');
u2.grava({ ...timeHoje, conferir: [] }); u2.roda('fora');
u2.grava(timeHoje);
ok(u2.roda('hoje').ok && !/· novo/.test(u2.secoes().at(-1)), 'update: o refazer da abertura troca o time de hoje, e nada aparece como novo');
// o negócio no update: a regra que entra leva "· novo", a que sai fica riscada, e o Gravado diz que ele mudou
const uN = cenario('update');
uN.grava(timeHoje); uN.roda('abertura', '--skill', 'update');
const negNovo = structuredClone(timeHoje);
negNovo.negocio.regras = ['Estorno é sempre manual.', 'Pedido pago não muda.'];
uN.grava(negNovo);
ok(uN.roda('negocio', '--resposta', 'Pedido pago não muda, e o desconto pode ser automático').ok && /<li>Pedido pago não muda\. <b>· novo<\/b><\/li>/.test(uN.secoes().at(-1)) && /<li class="sai">Desconto só por cupom aprovado\. · sai<\/li>/.test(uN.secoes().at(-1)) && !/<li>Estorno é sempre manual\. <b>/.test(uN.secoes().at(-1)),
  'update: no negócio, a regra nova leva "· novo", a que sai fica riscada e a que fica não muda');
uN.grava(completo(negNovo));
ok(uN.roda('rascunho').ok && /O negócio também muda: veja o passo/.test(uN.secoes().at(-1)), 'update: o rascunho final avisa que o negócio também muda');
ok(uN.roda('gravado', '--resposta', 'Aprovo').ok && /O negócio \(<code>negocio\.md<\/code>\) mudou\./.test(uN.secoes().at(-1)), 'update: o Gravado diz que o negócio mudou');
const soResponde = structuredClone(timeHoje);
soResponde.agents[1].responde = 'VERDICT na 1ª linha, achados com caminho e linha.';
u2.grava(soResponde);
ok(u2.roda('pedido').ok && /Revisor de código<\/p><span class="tag">[^<]*· novo · resposta/.test(u2.secoes().at(-1)), 'update: mudar só o "responde" de um agent aparece como "novo · resposta"');
// o ensaio também vem pelo update, a pedido: é a etapa 2, e o ajuste aceito segue para o rascunho final
const u3 = cenario('update');
u3.grava(timeHoje); u3.roda('abertura', '--skill', 'update'); u3.roda('conferir', '--resposta', 'Sim, começar');
const ensU = { agents: [{ id: 'revisor-codigo', regras: [{ texto: REGRA, plantado: '`src/a.js:3`: um helper novo', pegou: false }], limpa: 'PASS' }],
  ajustes: [{ agent: 'revisor-codigo', plantado: 'Plantei: `src/a.js:3`, um helper novo', disse: 'PASS, não viu', antes: REGRA, depois: 'Um helper novo que repete um de `src/util.js` é CHANGES.' }] };
u3.grava({ ...timeHoje, conferir: [] }); u3.roda('fora');
u3.grava({ ...timeHoje, ensaio: ensU });
ok(u3.roda('ensaio').ok && /<span class="num">Etapa 2 de 4 · Fazer o pedido · v\d+<\/span><h2[^>]*>Ensaio do time/.test(u3.secoes().at(-1)), 'update: o ensaio a pedido é a etapa 2, "Fazer o pedido"');
const rU = structuredClone({ ...timeHoje, ensaio: ensU });
rU.agents.find((a) => a.id === 'revisor-codigo').regras = [ensU.ajustes[0].depois]; rU.ensaio.ajustes[0].aceito = true;
u3.grava(rU);
ok(u3.roda('rascunho', '--resposta', 'Aceito o 1').ok, 'update: o ajuste aceito vai para o rascunho final');
const [enU, rascU] = u3.secoes().slice(-2);
ok(/class="bvl cor-revisa novo"><h4>1 · Revisor de código<\/h4><span class="selo novo-selo">aceito/.test(enU) && /Aceito o 1/.test(enU), 'update: no histórico, o ensaio mostra a decisão, que só está no retrato seguinte');
ok(/Revisor de código<\/h3><span class="tag">[^<]*· novo · regras/.test(rascU), 'update: o rascunho final marca a regra trocada como "novo · regras"');
ok(u3.pagina().includes('update · rascunho, nada gravado'), 'update: o ajuste aceito, antes do "Aprovo", não marca a página como gravada');
// depois de gravar, o ensaio acha uma regra não pega; o ajuste aceito vai para um rascunho novo, sem "Aprovo" ainda
const u5 = cenario('update');
u5.grava(timeHoje); u5.roda('abertura', '--skill', 'update'); u5.roda('gravado', '--resposta', 'Aprovo');
u5.grava({ ...timeHoje, ensaio: ensU }); u5.roda('ensaio', '--resposta', 'ensaio');
ok(u5.pagina().includes('update · gravado em .agents/team/') && /<span class="num">Opcional · v3<\/span>/.test(u5.pagina()), 'update: o ensaio depois do Gravado é "Opcional", e a página continua gravada');
u5.grava(rU); u5.roda('rascunho', '--resposta', 'Aceito o 1');
const pg5 = u5.pagina(), show5 = showDe(pg5);
ok(pg5.includes('update · rascunho, nada gravado') && show5.includes('Seguir o') && !show5.includes('helper novo que repete'), 'update: com um rascunho novo depois do Gravado, a etiqueta volta a rascunho, e o show fica com o time gravado, sem a regra ainda não aprovada');
const u4 = cenario('update');
u4.grava({ ...timeHoje, ensaio: { agents: [{ id: 'revisor-codigo', regras: [{ texto: REGRA, plantado: '`src/a.js:3`: um helper novo', pegou: true }], limpa: 'não rodou' }], ajustes: [] } });
u4.roda('abertura', '--skill', 'update');
const en4 = u4.roda('ensaio').ok && u4.secoes().at(-1);
ok(/Placar: pegou 1 de 1 regra<\/h4><span class="selo ok-selo">✓ nada a ajustar/.test(en4) && /<span class="resp">[\s\S]*concluído/.test(String(en4).split('</header>')[0]), 'update: um ensaio sem ajuste fica concluído');
ok(!u4.pagina().includes('id="tshow"') && u4.pagina().includes('update · rascunho, nada gravado'), 'update: o ensaio sem ajuste não grava nada nem traz o show');
ok(/1 mudança limpa não rodou/.test(en4) && /class="bvl"><h4>Revisor de código<\/h4><span class="selo">pegou 1 de 1 · a limpa não rodou/.test(en4), 'ensaio: sem a mudança limpa, o agent que pegou tudo não fica verde, e o placar diz que ela não rodou');
// o builder com outro esforço: a caixa dele no fluxo leva "novo", como a dos agents, e o Gravado diz o que mudou
const uB = cenario('update');
uB.grava(timeHoje); uB.roda('abertura', '--skill', 'update');
const rB = structuredClone(timeHoje);
rB.builder.modelos = { claude: 'opus · xhigh' };
uB.grava(rB);
ok(uB.roda('rascunho').ok && /mini cor-builder novo" data-no="builder">[\s\S]*?<p class="nome">Builder<\/p><span class="tag">opus · xhigh · novo · modelo</.test(uB.secoes().at(-1)), 'update: o builder com outro esforço leva "novo · modelo" na caixa do fluxo');
ok(uB.roda('gravado', '--resposta', 'Aprovo').ok && /O builder mudou: opus · high → opus · xhigh\./.test(uB.secoes().at(-1)) && !/No builder, mudou: Builder/.test(uB.secoes().at(-1)), 'update: o Gravado diz em palavras como o builder mudou');

// ---------- 7) retro: as propostas numeradas, a escolha e as regras que entram e saem dentro do cartão ----------
console.log('\n7) retro');
const t = cenario('retro');
const timeR = { ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']) };
t.grava(timeR);
ok(t.roda('abertura', '--skill', 'retro').ok && /As 5 etapas/.test(t.secoes().at(-1)), 'retro: abertura com as 5 etapas');
x0 = t.roda('ler');
ok(!x0.ok && /"periodo"/.test(x0.out), 'retro: ler sem o período é recusado');
const comFatos = { ...timeR, periodo: 'desde 2026-10-01 14:00, a última retro', aconteceu: { laco: '3 features; 1 achado só na 2ª rodada.', git: '1 commit corrige o webhook depois do resumo.', sessao: '2 correções suas.' } };
t.grava(comFatos);
ok(t.roda('ler', '--resposta', 'Sim, começar').ok && /Período: desde 2026-10-01 14:00/.test(t.secoes().at(-1)), 'retro: ler mostra o período');
ok(t.roda('aconteceu').ok && ['No laço', 'No git', 'Na sessão'].every((k) => t.secoes().at(-1).includes(k)), 'retro: "O que aconteceu" em três quadros');
const decisao = (entra, extra = {}) => ({ historia: ['feature "reembolso"', 'testes: PASS', 'resumo', '2 dias depois: commit a1b2 corrige'], muda: { entra }, melhora: 'pega na 1ª rodada, antes do resumo', aceitar: 'a regra entra no agent', ...extra });
const props = [
  { agent: 'revisor-testes', texto: 'O webhook tem teste de evento repetido.', evidencia: 'commit a1b2 (fix: pedido duplicado)', recomendada: true, tipo: 'regra nova', ...decisao('O webhook tem teste de evento repetido.') },
  { agent: 'lente-seguranca', texto: 'Conferir a assinatura do webhook.', evidencia: 'achado da feature X', coberto: 'Seguir o `AGENTS.md`.' },
  { agent: 'revisor-codigo', texto: 'Acrescentar ao lint a regra de float.', evidencia: '2 achados iguais', fora: true, ...decisao('lint sem float em dinheiro') },
  { agent: 'spec-writer', texto: 'Citar a migration na spec.', evidencia: 'spec corrigida 2 vezes', tipo: 'regra nova', ...decisao('Citar a migration na spec.', { recusar: 'a spec segue sem citar a migration' }) },
];
const comProps = { ...comFatos, propostas: props };
{
  const retro = cenario('retro');
  retro.grava(timeR);
  retro.roda('abertura', '--skill', 'retro');
  const nova = 'Propor lente de fidelidade para o trecho citado.';
  const sugestao = { agent: 'builder', texto: nova, evidencia: 'Duas respostas com página trocada.', ...decisao(nova) };
  retro.grava({ ...comFatos, propostas: [sugestao] });
  ok(retro.roda('propostas').ok && retro.pagina().includes(nova), 'retro: coordenador apresenta lacuna sem exigir uma lente já instalada');
  retro.grava({ ...comFatos, propostas: [sugestao], escolhidas: [] });
  ok(retro.roda('rascunho').ok && JSON.stringify(JSON.parse(retro.hist()).passos.at(-1).r.agents) === JSON.stringify(timeR.agents),
    'retro: recusar o especialista proposto preserva os agents atuais');
}
t.grava({ ...comFatos, propostas: [{ agent: 'spec-writer', texto: 'sem evidência' }] });
x0 = t.roda('propostas');
ok(!x0.ok && /sem evidência, a proposta não entra/.test(x0.out), 'retro: proposta sem evidência é recusada');
t.grava({ ...comFatos, propostas: [{ agent: 'spec-writer', texto: 'sem detalhe', evidencia: 'algo' }] });
x0 = t.roda('propostas');
ok(!x0.ok && /"historia"/.test(x0.out) && /"muda"/.test(x0.out) && /"melhora"/.test(x0.out) && /"aceitar"/.test(x0.out), 'retro: proposta sem o cartão de decisão é recusada, dizendo o que falta');
t.grava({ ...comFatos, propostas: [{ ...props[0], agent: 'negocio', texto: 'Regra nova no negócio: pedido pago não muda.' }] });
ok(t.roda('propostas').ok && /1 · O negócio<\/h3>/.test(t.secoes().at(-1)) && /O que muda no negócio/.test(t.secoes().at(-1)), 'retro: uma proposta para o negócio entra, com o cartão "O negócio" e "O que muda no negócio"');
t.grava({ ...comFatos, propostas: [{ ...props[0], agent: 'revisor-codig' }] });
x0 = t.roda('propostas');
ok(!x0.ok && /"revisor-codig" não está em "agents"/.test(x0.out), 'retro: proposta para um agent que não existe é recusada');
const semAgent = { texto: 'Acrescentar ao lint a regra de float.', evidencia: '2 achados iguais', ...decisao('lint sem float em dinheiro') };
t.grava({ ...comFatos, propostas: [{ ...semAgent, fora: true }] });
ok(t.roda('propostas').ok && /1 · Fora do time<\/h3><span class="tag">fora do time · sugestão de spec/.test(t.secoes().at(-1)) && !/<span class="tag">proposta/.test(t.secoes().at(-1)),
  'retro: a sugestão fora do time entra sem agent, e o mapa não a conta em nenhum agent');
t.grava({ ...comFatos, propostas: [semAgent] });
x0 = t.roda('propostas');
ok(!x0.ok && /precisa de "agent"/.test(x0.out), 'retro: sem "fora", a proposta sem agent é recusada');
t.grava(comProps);
ok(t.roda('propostas').ok, 'retro: propostas');
const pr = t.secoes().at(-1);
ok(/Revisor de testes<\/p><span class="tag">proposta 1</.test(pr) && /Spec-writer<\/p><span class="tag">proposta 4</.test(pr) && !/Lente segurança<\/p><span class="tag">proposta/.test(pr) && !/Revisor de código<\/p><span class="tag">proposta/.test(pr),
  'propostas: o mapa numera só as propostas que mexem no agent (sem o já coberto e o fora do time)');
ok(!/recomendada/.test(pr), 'propostas: a recomendação só aparece no passo de escolher');
ok((pr.match(/<article class="cartao/g) || []).length === 4 && /class="cartao cor-lente t-lente coberto"/.test(pr) && /✓ já coberto/.test(pr) && /fora do time · sugestão de spec/.test(pr),
  'propostas: um cartão por candidato, numerado; o já coberto com a borda verde e o de fora do time como sugestão de spec');
ok(['O que aconteceu', 'O que muda no agent', 'Onde melhora', 'Se você', 'Evidência'].every((k) => pr.includes(k)) && /<b>Recusar:<\/b> a spec segue sem citar a migration/.test(pr) && /<b>Recusar:<\/b> nada muda; a proposta só volta/.test(pr),
  'propostas: cada cartão traz o que aconteceu, o que muda, onde melhora, o aceitar e o recusar, e a evidência');
ok(t.roda('escolher', '--resposta', 'Não, só isso').ok && /class="cartao cor-revisa agora">[\s\S]*?1 · Revisor de testes[\s\S]*?<span class="selo">recomendada/.test(t.secoes().at(-1)), 'escolher: a recomendada em âmbar');
const rascR = structuredClone(comProps);
rascR.escolhidas = [1, 3];
rascR.agents.find((a) => a.id === 'revisor-testes').regras.push('O webhook tem teste de evento repetido (commit a1b2).');
rascR.agents.find((a) => a.id === 'revisor-codigo').regras = [];
t.grava(rascR);
ok(t.roda('rascunho', '--resposta', '1 e 3').ok, 'retro: rascunho final');
const escHist = t.secoes().find((x) => /<h2[^>]*>Quais entram<\/h2>/.test(x));
ok(/class="cartao cor-revisa novo">[\s\S]*?1 · Revisor de testes[\s\S]*?<span class="selo novo-selo">entra/.test(escHist) && /class="cartao cor-produz sai">[\s\S]*?4 · Spec-writer[\s\S]*?<p class="vazio">fica de fora/.test(escHist) && /class="cartao cor-lente t-lente coberto"/.test(escHist),
  'no histórico, as escolhidas ficam com "entra", as outras "fica de fora", e a já coberta continua verde');
const rasR = t.secoes().at(-1);
ok(/<details open><summary>Regras e evidências/.test(rasR) && /O webhook tem teste de evento repetido \(commit a1b2\)\. <b>· novo<\/b>/.test(rasR) && /<li class="sai">Seguir o <code>AGENTS\.md<\/code>\. · sai<\/li>/.test(rasR),
  'rascunho: a regra nova com "· novo", a que sai riscada, e o bloco já aberto');
ok(t.roda('gravado', '--resposta', 'Aprovo').ok, 'retro: gravado');
const gR = t.secoes().at(-1);
ok(/Mudou: Revisor de código \(regras\) e Revisor de testes \(regras\)\./.test(gR) && /A retro foi anotada no histórico\./.test(gR) && /Sugestão de spec, fora do time: Acrescentar ao lint a regra de float\./.test(gR) && /Depois da retro/.test(t.pagina()),
  'retro: o Gravado resume o que mudou, anota no histórico e traz a sugestão de spec');
const t0 = cenario('retro');
t0.grava({ ...comFatos, propostas: [] });
t0.roda('abertura', '--skill', 'retro'); t0.roda('ler'); t0.roda('aconteceu');
ok(t0.roda('propostas').ok && /Nada a mudar no time/.test(t0.secoes().at(-1)), 'retro sem candidatos: "Nada a mudar no time"');
ok(t0.roda('gravado', '--resposta', 'Anotar a retro sem mudanças').ok && /O time não mudou\. A retro foi anotada no histórico\./.test(t0.secoes().at(-1)), 'retro sem candidatos: das propostas direto ao Gravado');

// ---------- o aceite, opcional: depois de todos os PASS, usa a feature pronta; sem ele, o fluxo fica como sempre ----------
console.log('\naceite');
const COMO = ['liga com `pnpm dev`', 'abre em http://localhost:3000', 'usa a sessão isolada do perfil leitor', 'desliga com Ctrl+C'];
// o fixture com o aceite, derivado do de sempre: o aceite vem por último; o "como" só entra no rascunho final
const comAceite = (r0) => ({ ...r0, agents: [...r0.agents, agente('aceite', 'aceite', 'Aceite')] });
const comComo = (r0) => ({ ...r0, agents: r0.agents.map((a) => (a.tipo === 'aceite' ? { ...a, como: COMO } : a)) });
const fluxoDe = (s) => s.slice(s.indexOf('<div class="fluxo"'), s.indexOf('<ul class="chave"'));
// sem aceite, a pílula do "Todos PASS?" vai direto ao resumo, e o texto para leitor de tela não fala dele
ok(!c.pagina().includes('data-no="aceite"') && (c.pagina().match(/data-no="pass">Todos PASS\?<\/span>\n {4}<span class="pilula escura" data-no="resumo">/g) || []).length === c.secoes().filter((s) => s.includes('class="fluxo"')).length && !/o aceite usa/.test(c.pagina()),
  'sem aceite: o fluxo continua do "Todos PASS?" direto ao resumo, sem a caixa do aceite');
const ac = cenario();
let ra = comAceite(proposta());
ac.grava(ra); ac.roda('abertura'); ac.roda('entendi'); ac.roda('negocio');
ok(ac.roda('proposta', '--resposta', 'checkout').ok, 'aceite: a proposta com o aceite, ainda sem "como", não quebra');
const propA = ac.secoes().at(-1), flA = fluxoDe(propA);
ok(/<p class="nome">Aceite\?<\/p><span class="tag">proposta/.test(flA) && /class="mini cor-revisa proposto" data-no="aceite"/.test(flA) && /<h3 class="nome">Aceite\?<\/h3><span class="tag">proposta/.test(propA) && !/cartao cor-revisa t-lente/.test(propA),
  'aceite: na proposta, ele aparece com "?" e a etiqueta "proposta", na cor de quem revisa, como uma lente opcional');
const iP = flA.indexOf('data-no="pass"'), iA = flA.indexOf('data-no="aceite"'), iR = flA.indexOf('data-no="resumo"');
ok(iP >= 0 && iP < iA && iA < iR && !flA.slice(flA.indexOf('data-no="revs"'), iP).includes('Aceite'),'aceite: no fluxo, a caixa dele fica depois do "Todos PASS?" e antes do resumo, fora do leque dos revisores');
ok(/se todos derem PASS, o aceite usa a funcionalidade pronta e, se faltar algo, volta ao builder/.test(propA) && /Revisor de código, Revisor de testes, Lente segurança\? e Lente UX\? revisam em paralelo/.test(propA),
  'aceite: o texto para leitor de tela diz o que ele faz depois dos PASS, e não o conta entre os revisores');
ok((propA.match(/<article class="cartao/g) || []).length === 6 && /<h3 class="nome">Aceite\?<\/h3>/.test(propA.split('<article').at(-1)), 'aceite: na proposta, o cartão dele vem por último');
ok(ac.roda('ferramentas').ok, 'aceite: ferramentas');
ra = { ...ra, ferramentas: ['claude'] }; ac.grava(ra);
ok(ac.roda('lentes', '--resposta', 'Claude').ok && /class="mini cor-revisa proposto agora" data-no="aceite">[\s\S]*?Aceite\?<\/p><span class="tag">proposta/.test(ac.secoes().at(-1)) && /<h2[^>]*>Lentes<\/h2>/.test(ac.secoes().at(-1)),
  'aceite: no passo das lentes, que continua "Lentes", ele é proposto como uma lente');
ra = { ...comModelos(ra, ['claude']), builder: builder(['claude']) }; ac.grava(ra);
for (const p of ['modelos', 'builder', 'validar', 'parar', 'allowlist']) ac.roda(p, '--resposta', 'ok');
ra = completo(ra); ac.grava(ra);
x0 = ac.roda('rascunho', '--resposta', 'ok');
ok(!x0.ok && /aceite sem "como"/.test(x0.out), 'aceite: o rascunho final com o aceite sem "como" é recusado');
ra = comComo(ra); ac.grava(ra);
ok(ac.roda('rascunho', '--resposta', 'ok').ok, 'aceite: rascunho final com o "como"');
const rasA = ac.secoes().at(-1), ultimo = rasA.split('<article').at(-1);
ok(/^ class="cartao cor-revisa">[\s\S]*?<h3 class="nome">Aceite<\/h3>/.test(ultimo) && /<h4 class="rot">Como usa o app<\/h4><ul class="lista"><li>liga com <code>pnpm dev<\/code><\/li><li>abre em http:\/\/localhost:3000<\/li>/.test(ultimo) && !/Entra quando/.test(ultimo),
  'aceite: os cartões terminam no dele, com "Como usa o app" no lugar do "Entra quando" da lente');
ok(ac.roda('gravado', '--resposta', 'Aprovo').ok && /3 papéis, 2 lentes, o aceite, o negócio/.test(ac.secoes().at(-1)), 'aceite: o Gravado cita o aceite');
const hA = ac.hist();
ac.grava({ ...ra, ensaio: { agents: [{ id: 'aceite', regras: [{ texto: REGRA, plantado: 'a tela do checkout quebrada', pegou: true }], limpa: 'PASS' }], ajustes: [] } });
x0 = ac.roda('ensaio');
ok(!x0.ok && /"aceite" não é um revisor nem uma lente/.test(x0.out) && ac.hist() === hA, 'aceite: o ensaio dele é recusado, como o de quem não é revisor nem lente, e o histórico fica intacto');
// no update, o aceite que entra é "novo"; o que sai fica no lugar dele, apagado, com "sai"
const uA = cenario('update');
uA.grava(timeHoje); uA.roda('abertura', '--skill', 'update');
uA.grava(comModelos(comAceite(timeHoje), ['claude']));
ok(uA.roda('pedido', '--resposta', 'O time ganha o aceite').ok, 'aceite: no update, o pedido que o acrescenta, ainda sem "como", não quebra');
const pedA = uA.secoes().at(-1);
ok(/class="mini cor-revisa novo" data-no="aceite">[\s\S]*?Aceite<\/p><span class="tag">[^<]*· novo</.test(pedA) && /class="cartao cor-revisa novo">[\s\S]*?Aceite<\/h3>/.test(pedA) && !/Como usa o app/.test(pedA),
  'aceite: no update, o aceite que entra fica marcado como novo, no fluxo e no cartão');
const comAceiteHoje = comComo(completo(comModelos(comAceite(timeHoje), ['claude'])));
const uS = cenario('update');
uS.grava(comAceiteHoje); uS.roda('abertura', '--skill', 'update');
uS.grava(timeHoje);
ok(uS.roda('pedido', '--resposta', 'O aceite sai').ok, 'aceite: no update, o pedido que o tira');
const pedS = uS.secoes().at(-1), flS = fluxoDe(pedS);
ok(/class="mini cor-revisa sai" data-no="aceite">[\s\S]*?Aceite<\/p><span class="tag">sai</.test(flS) && (flS.match(/data-no="rev">/g) || []).length === 4 && flS.indexOf('data-no="aceite"') > flS.indexOf('data-no="pass"'),
  'aceite: o que sai fica no lugar dele, depois do "Todos PASS?", apagado e com "sai", e não entra no leque');
ok(/Aceite sai do time\./.test(pedS) && !/o aceite usa a funcionalidade/.test(pedS) && /class="cartao cor-revisa sai"/.test(pedS), 'aceite: o texto para leitor de tela diz que ele sai, e o cartão dele fica apagado');
ok(uS.roda('gravado', '--resposta', 'Aprovo').ok && /Saiu: Aceite\./.test(uS.secoes().at(-1)), 'aceite: o Gravado do update diz que o aceite saiu');

// ---------- o atalho: tudo como recomendado no 2c; só o aceite, a base perguntada e a allowlist continuam ----------
console.log('\natalho');
{
  const at = cenario();
  let rt = comAceite(proposta());
  at.grava(rt); at.roda('abertura');
  ok(/uma por vez, ou tudo como recomendado/.test(at.secoes()[0]), 'atalho: a etapa 3 da abertura diz que dá para aceitar tudo como recomendado');
  at.roda('entendi'); at.roda('negocio'); at.roda('proposta', '--resposta', 'checkout');
  rt = { ...comModelos({ ...rt, ferramentas: ['claude'] }, ['claude']), atalho: true, builder: { ...builder(['claude']), allowlist: undefined } }; at.grava(rt);
  x0 = at.roda('lentes', '--resposta', 'Aceitar tudo como recomendado');
  ok(!x0.ok && /"atalho" é \{"lentes": true\|false\}/.test(x0.out), 'atalho: o campo fora do formato ({"lentes": true|false}) é recusado, dizendo o formato');
  rt = { ...rt, atalho: { lentes: true } }; at.grava(rt);
  x0 = at.roda('modelos', '--resposta', 'Aceitar tudo como recomendado');
  ok(!x0.ok && /passo inválido para o setup: modelos/.test(x0.out), 'atalho: uma escolha que o atalho pulou (os modelos) é recusada como fora do roteiro');
  ok(at.roda('lentes', '--resposta', 'Aceitar tudo como recomendado').ok, 'atalho: o passo das lentes, para perguntar o aceite');
  const lt = at.secoes().at(-1), flT = fluxoDe(lt);
  ok(/Escolha 1 de 2/.test(lt) && /<h2[^>]*>Lentes<\/h2>/.test(lt), 'atalho: com o aceite e só no Claude, sobram 2 escolhas, e a primeira é a das lentes, com o aceite');
  ok(/Aceite\?<\/p><span class="tag">proposta/.test(flT) && !/Lente [^<]*\?<\/p>/.test(flT), 'atalho: só o aceite fica com "?" e "proposta"; as lentes já entraram');
  ok(/Lente segurança<\/p><span class="tag">sonnet · xhigh/.test(flT) && /Builder<\/p><span class="tag">opus · high/.test(flT) && !/modelo a escolher/.test(flT),
    'atalho: as etiquetas mostram o modelo aceito, inclusive o do builder, e não "modelo a escolher"');
  ok(at.roda('allowlist', '--resposta', 'Sim, o aceite entra').ok && /Escolha 2 de 2/.test(at.secoes().at(-1)), 'atalho: a allowlist é a escolha 2 de 2');
  const grT = at.secoes().at(-1);
  ok((grT.match(/✓ recomendado/g) || []).length === 3 && /class="bvl agora"><h4>Base e permissões/.test(grT), 'atalho: o builder, o validar e o sempre parar aparecem com "✓ recomendado"; a allowlist é a da vez');
  rt = comComo(completo({ ...rt, builder: builder(['claude']) })); at.grava(rt);
  ok(at.roda('rascunho', '--resposta', 'Sim, liberar').ok && !/✓ recomendado/.test(at.secoes().at(-1)), 'atalho: o rascunho final, com tudo, sem o selo do atalho');
  // o aceite recusado no passo das lentes sai do rascunho, mas o passo continua no roteiro: a numeração e o refazer seguem
  const ar = cenario();
  let rr = comAceite(proposta()); ar.grava(rr); ar.roda('abertura'); ar.roda('proposta', '--resposta', 'checkout');
  rr = { ...comModelos({ ...rr, ferramentas: ['claude'] }, ['claude']), atalho: { lentes: true }, builder: { ...builder(['claude']), allowlist: undefined } }; ar.grava(rr);
  ar.roda('lentes', '--resposta', 'Aceitar tudo como recomendado');
  rr = { ...rr, agents: rr.agents.filter((a) => a.id !== 'aceite') }; ar.grava(rr);
  ok(ar.roda('refazer').ok && /Escolha 1 de 2/.test(ar.secoes().at(-1)), 'atalho: com o aceite recusado, o passo das lentes continua "Escolha 1 de 2", e o refazer funciona');
  ok(ar.roda('allowlist', '--resposta', 'Não agora').ok && /Escolha 2 de 2/.test(ar.secoes().at(-1)) && /Escolha 1 de 2/.test(ar.secoes().at(-2)), 'atalho: depois da recusa, a allowlist continua a escolha 2 de 2, e o passo das lentes, no histórico, a 1 de 2');
  // sem nada a perguntar nas lentes e só no Codex, não sobra escolha: o passo das lentes sai do roteiro
  const a2 = cenario();
  let r2 = proposta(); a2.grava(r2); a2.roda('abertura'); a2.roda('proposta', '--resposta', 'x');
  r2 = completo({ ...comModelos({ ...r2, ferramentas: ['codex'] }, ['codex']), atalho: { lentes: false }, builder: builder(['codex']) }); a2.grava(r2);
  x0 = a2.roda('lentes');
  ok(!x0.ok && /passo inválido para o setup: lentes[\s\S]*proposta, rascunho/.test(x0.out) && a2.roda('rascunho', '--resposta', 'Aceitar tudo como recomendado').ok,
    'atalho: sem nada a perguntar nas lentes e só no Codex, o roteiro vai da proposta ao rascunho final, e o passo das lentes é recusado');
  // com a base perguntada, ela continua perguntada
  const a3 = cenario();
  const r3 = { ...comModelos({ ...proposta(), ferramentas: ['claude'], perguntar_base: true }, ['claude']), atalho: { lentes: false }, builder: { ...builder(['claude']), allowlist: undefined } };
  a3.grava(r3); a3.roda('abertura');
  ok(a3.roda('base', '--resposta', 'Aceitar tudo como recomendado').ok && /Escolha 1 de 2/.test(a3.secoes().at(-1)) && a3.roda('allowlist').ok && /Escolha 2 de 2/.test(a3.secoes().at(-1)),
    'atalho: sem o aceite e com a base perguntada, sobram a base e a allowlist');
}

// ---------- outra skill na mesma pasta: o histórico da página anterior fica guardado ----------
console.log('\noutra skill');
{
  const histSetup = c.hist(), pgSetup = c.pagina(), guardado = join(c.SAIDA, 'historico-setup.json');
  c.grava(timeR);
  ok(c.roda('abertura', '--skill', 'retro').ok && JSON.parse(c.hist()).skill === 'retro' && existsSync(join(c.SAIDA, 'retro.html')), 'a retro abre na pasta de um setup completo');
  ok(existsSync(guardado) && readFileSync(guardado, 'utf8') === histSetup && c.pagina() === pgSetup, 'outra skill: o histórico do setup fica em historico-setup.json, e a setup.html não muda');
  c.roda('abertura', '--skill', 'retro');
  ok(existsSync(guardado) && readFileSync(guardado, 'utf8') === histSetup && !existsSync(join(c.SAIDA, 'historico-retro.json')), 'a mesma skill de novo recomeça sem guardar nada, e o histórico do setup continua guardado');
  c.roda('zerar'); c.roda('abertura', '--skill', 'update');
  ok(readFileSync(guardado, 'utf8') === histSetup && !existsSync(join(c.SAIDA, 'historico-retro.json')), 'um histórico zerado não cobre a cópia guardada do setup');
}

// ---------- worktree: a página fica dentro da pasta da worktree, onde o painel roda o JavaScript ----------
console.log('\nworktree');
{
  const raiz = mkdtempSync(join(tmpdir(), 'verify-setup-wt-'));
  temporarias.push(raiz);
  const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const principal = join(raiz, 'principal'), ramo = join(raiz, 'ramo');
  g(raiz, 'init', '-q', 'principal');
  g(principal, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init');
  g(principal, 'worktree', 'add', '-q', ramo);
  const primeiro = JSON.parse(execFileSync(process.execPath, [join(dirname(PASSO),'codex.mjs'),'preparar','setup'], {
    cwd: ramo, encoding: 'utf8', env:{...process.env,TMPDIR:raiz},
  }));
  ok(primeiro.raiz === g(principal,'rev-parse','--show-toplevel'), 'primeiro setup na worktree identifica a raiz principal antes de gravar');
  const passoEm = (cwd) => execFileSync(process.execPath, [PASSO, 'abertura'], { cwd, env: { ...process.env, SAIDA: '' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  for (const [cwd, pasta] of [[principal, join(principal, '.git', 'build-with-team')], [ramo, join(ramo, '.build-with-team')]]) {
    execFileSync('mkdir', ['-p', pasta]);
    writeFileSync(join(pasta, 'rascunho.json'), JSON.stringify({ projeto: 'x' }));
  }
  passoEm(principal);
  ok(existsSync(join(principal, '.git', 'build-with-team', 'setup.html')), 'repositório comum: a página fica em <git-dir>/build-with-team/');
  passoEm(ramo); passoEm(ramo);
  const exclude = readFileSync(join(principal, '.git', 'info', 'exclude'), 'utf8');
  ok(existsSync(join(ramo, '.build-with-team', 'setup.html')) && g(ramo, 'status', '--porcelain') === '' && exclude.split('\n').filter((l) => l === '/.build-with-team/').length === 1,
    'worktree: a página fica dentro da worktree, no exclude local (uma linha só), e o git status continua limpo');
  // um repositório não pode desviar as gravações: nem com a pasta como link, nem com um arquivo como link, nem versionada
  const passoFalha = (cwd) => { try { passoEm(cwd); return null; } catch (e) { return String(e.stderr); } };
  const alvo = join(raiz, 'alvo');
  execFileSync('mkdir', ['-p', alvo]);
  rmSync(join(ramo, '.build-with-team'), { recursive: true });
  execFileSync('ln', ['-s', alvo, join(ramo, '.build-with-team')]);
  let falha = passoFalha(ramo);
  ok(/link simbólico/.test(falha ?? '') && readdirSync(alvo).length === 0, 'worktree: a pasta da página como link simbólico é recusada, e nada é gravado no destino');
  rmSync(join(ramo, '.build-with-team'));
  execFileSync('mkdir', ['-p', join(ramo, '.build-with-team')]);
  writeFileSync(join(ramo, '.build-with-team', 'rascunho.json'), JSON.stringify({ projeto: 'x' }));
  execFileSync('ln', ['-s', join(alvo, 'x.html'), join(ramo, '.build-with-team', 'setup.html')]);
  falha = passoFalha(ramo);
  ok(/link simbólico/.test(falha ?? '') && !existsSync(join(alvo, 'x.html')), 'worktree: um arquivo da página como link simbólico é recusado');
  rmSync(join(ramo, '.build-with-team', 'setup.html'));
  g(ramo, 'add', '-f', '.build-with-team/rascunho.json');
  g(ramo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'pasta versionada');
  falha = passoFalha(ramo);
  ok(/versionada/.test(falha ?? ''), 'worktree: a pasta da página versionada no repositório é recusada');
  mkdirSync(join(ramo, 'src'), { recursive: true });
  falha = passoFalha(join(ramo, 'src'));
  ok(/versionada/.test(falha ?? ''), 'worktree: rodado de uma subpasta, a pasta versionada também é recusada');
}

// ---------- o assemble.mjs do show: o team.json tem de bater com os arquivos do time, e a gravação não segue link ----------
console.log('\nmontar');
const MONTAR = fileURLToPath(new URL('../skills/build-with-team/scripts/assemble.mjs', import.meta.url));
const codex = spawnSync(process.execPath, ['--test',
  fileURLToPath(new URL('./verify-catalogs.mjs', import.meta.url)),
  fileURLToPath(new URL('./verify-codex.mjs', import.meta.url)),
  fileURLToPath(new URL('./verify-codex-flow.mjs', import.meta.url)),
  fileURLToPath(new URL('./verify-secrets.mjs', import.meta.url)),
  fileURLToPath(new URL('./verify-access.mjs', import.meta.url)),
  fileURLToPath(new URL('./verify-sources.mjs', import.meta.url)),
], { encoding: 'utf8' });
if (codex.status !== 0) console.error(codex.stderr, codex.stdout);
ok(codex.status === 0, 'montar: adaptadores e painéis do Codex');
// o time fica em <raiz>/.agents/team, e os agents em <raiz>/.claude/agents e <raiz>/.codex/agents, como num projeto
const R = mkdtempSync(join(tmpdir(), 'verificar-montar-')), T = join(R, '.agents', 'team');
temporarias.push(R);
mkdirSync(T, { recursive: true });
{
  const monta = (...a) => { try { return { ok: true, out: execFileSync(process.execPath, [MONTAR, T, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { ok: false, out: String(e.stderr) }; } };
  const time = { ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']) };
  // "constructor" é chave do protótipo de todo objeto: o show não pode tomá-la por um verbo da lista dele
  time.agents[1].faz = 'Revisa a mudança. Constructor de testes fica fora.';
  writeFileSync(join(T, 'team.json'), JSON.stringify(time));
  ok(monta().ok, 'montar: só com o team.json, sem team.md ao lado (como num teste), monta');
  const antes = Date.now() / 1000 - 60, velho = (f) => utimesSync(join(T, f), antes, antes);
  for (const f of ['team.md', 'historico.md', ...time.agents.map((a) => `${a.id}.md`)]) { writeFileSync(join(T, f), '# x'); velho(f); }
  ok(monta().ok, 'montar: com os mesmos agents dos arquivos do time, todos mais velhos que o team.json, monta');
  // time versionado: depois de um clone, de um pull ou de uma troca de branch, a data de um arquivo igual ao do
  // último commit não diz nada. Vale a data de quem mudou desde o commit, e a de um team.json que não está no git
  {
    const G = mkdtempSync(join(tmpdir(), 'verificar-montar-git-')), TG = join(G, '.agents', 'team');
    temporarias.push(G);
    mkdirSync(TG, { recursive: true });
    for (const f of readdirSync(T)) writeFileSync(join(TG, f), readFileSync(join(T, f)));
    const git = (...x) => execFileSync('git', ['-C', G, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...x], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const montaG = () => { try { execFileSync(process.execPath, [MONTAR, TG], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return { ok: true, out: '' }; } catch (e) { return { ok: false, out: String(e.stderr) }; } };
    const naData = (f, s) => utimesSync(join(TG, f), s, s);
    git('init', '-q'); git('add', '-f', '.agents/team'); git('commit', '-q', '-m', 'time');
    // como depois de um clone: o papel sai com a data mais nova que a do team.json, e os dois são os do commit
    naData('team.json', antes); naData('revisor-codigo.md', antes + 30);
    ok(montaG().ok, 'montar: num time versionado, um papel igual ao do commit monta, mesmo com a data mais nova que a do team.json');
    writeFileSync(join(TG, 'revisor-codigo.md'), '# editado à mão');
    let g = montaG();
    ok(!g.ok && /revisor-codigo\.md mudou depois do team\.json/.test(g.out), 'montar: num time versionado, um papel editado depois do commit segue recusado');
    // a mudança que só está no índice (git add, sem commit) também é de depois do commit
    git('add', '.agents/team/revisor-codigo.md');
    g = montaG();
    ok(!g.ok && /revisor-codigo\.md mudou depois do team\.json/.test(g.out), 'montar: num time versionado, um papel mudado só no índice (git add, sem commit) segue recusado');
    git('reset', '-q', 'HEAD', '--', '.agents/team/revisor-codigo.md');
    git('checkout', '--', '.agents/team/revisor-codigo.md');
    // o team.json versionado, mas mudado na máquina: a data dele é de agora, e a do papel volta a valer
    const jsonDoCommit = readFileSync(join(TG, 'team.json'));
    writeFileSync(join(TG, 'team.json'), `${jsonDoCommit} `);
    naData('team.json', antes); naData('revisor-codigo.md', antes + 30);
    g = montaG();
    ok(!g.ok && /revisor-codigo\.md mudou depois do team\.json/.test(g.out), 'montar: num time versionado, com o team.json mudado desde o commit, a data do papel segue valendo');
    writeFileSync(join(TG, 'team.json'), jsonDoCommit);
    git('rm', '-q', '--cached', '.agents/team/team.json'); git('commit', '-q', '-m', 'team.json fora do git');
    naData('team.json', antes); naData('revisor-codigo.md', antes + 30);
    g = montaG();
    ok(!g.ok && /revisor-codigo\.md mudou depois do team\.json/.test(g.out), 'montar: com o team.json fora do git, a data do papel versionado segue valendo');
  }
  writeFileSync(join(T, 'revisor-codigo.md'), '# editado à mão');
  let m = monta();
  ok(!m.ok && /revisor-codigo\.md mudou depois do team\.json/.test(m.out) && /escreva de novo o que não bate/.test(m.out), 'montar: um papel editado depois do team.json é recusado, dizendo qual e o que fazer');
  velho('revisor-codigo.md');
  writeFileSync(join(T, 'lente-dados.md'), '# x'); velho('lente-dados.md');
  m = monta();
  ok(!m.ok && /lente-dados\.md não está no team\.json/.test(m.out), 'montar: um papel que não está no team.json é recusado');
  rmSync(join(T, 'lente-dados.md'));
  rmSync(join(T, 'lente-ux.md'));
  m = monta();
  ok(!m.ok && /lente-ux está no team\.json, mas não há lente-ux\.md/.test(m.out), 'montar: um agent do team.json sem arquivo é recusado');
  writeFileSync(join(T, 'lente-ux.md'), '# x'); velho('lente-ux.md');
  ok(monta().ok, 'montar: de novo em dia, monta');
  writeFileSync(join(T, 'notas.md'), '# anotações à mão');
  ok(monta().ok, 'montar: uma nota solta na pasta, sem nome de papel, não conta como agent');
  // os agents levam uma cópia do papel: o corpo do .md do Claude e o developer_instructions do Codex
  mkdirSync(join(R, '.claude', 'agents'), { recursive: true }); mkdirSync(join(R, '.codex', 'agents'), { recursive: true });
  const papel = (id) => readFileSync(join(T, `${id}.md`), 'utf8');
  for (const a of time.agents) writeFileSync(join(R, '.claude', 'agents', `team-${a.id}.md`), `---\nname: team-${a.id}\nmodel: sonnet\n---\n${papel(a.id)}\n`);
  writeFileSync(join(R, '.codex', 'agents', 'team_revisor_codigo.toml'), `name = "team_revisor_codigo"\ndeveloper_instructions = '''\n${papel('revisor-codigo')}\n'''\n`);
  ok(monta().ok, 'montar: os agents do Claude e do Codex com o papel de hoje, monta');
  writeFileSync(join(T, 'revisor-testes.md'), '# regra nova, à mão'); velho('revisor-testes.md');
  m = monta();
  ok(!m.ok && /\.claude\/agents\/team-revisor-testes\.md não traz o revisor-testes\.md de hoje/.test(m.out), 'montar: um papel editado sem refazer o agent do Claude é recusado');
  writeFileSync(join(R, '.claude', 'agents', 'team-revisor-testes.md'), `---\nname: team-revisor-testes\n---\n${papel('revisor-testes')}`);
  writeFileSync(join(R, '.codex', 'agents', 'team_revisor_codigo.toml'), `name = "team_revisor_codigo"\ndeveloper_instructions = '''\nLeia .agents/team/revisor-codigo.md.\n'''\n`);
  m = monta();
  ok(!m.ok && /team_revisor_codigo\.toml não traz o revisor-codigo\.md de hoje/.test(m.out) && !/team-revisor-testes/.test(m.out), 'montar: um agent do Codex que só aponta para o arquivo, sem o papel, é recusado');
  writeFileSync(join(R, '.codex', 'agents', 'team_revisor_codigo.toml'), `name = "team_revisor_codigo"\ndeveloper_instructions = '''\n${papel('revisor-codigo')}'''\n`);
  rmSync(join(T, 'team.html'), { force: true });
  m = monta('--conferir');
  ok(m.ok && /em dia com os arquivos do time/.test(m.out) && !existsSync(join(T, 'team.html')), 'montar --conferir: confere tudo e não grava o team.html');
  // um papel num molde mais velho passa no --conferir (a retro e o update seguem), mas o laço para no --molde
  const papelDeHoje = papel('revisor-testes'), adaptador = join(R, '.claude', 'agents', 'team-revisor-testes.md'), adaptadorDeHoje = readFileSync(adaptador, 'utf8');
  const papelVelho = `<!-- build-with-team · revisor-testes · molde v1 -->\n${papelDeHoje}`;
  writeFileSync(join(T, 'revisor-testes.md'), papelVelho); velho('revisor-testes.md');
  writeFileSync(adaptador, `---\nname: team-revisor-testes\n---\n${papelVelho}`);
  ok(monta('--conferir').ok, 'montar --conferir: um molde velho não para a retro nem o update');
  m = monta('--conferir', '--molde');
  ok(!m.ok && /revisor-testes\.md está no molde v1, e o de hoje é o v\d+: rode o update/.test(m.out), 'montar --molde: o laço para num papel de molde velho');
  writeFileSync(join(T, 'revisor-testes.md'), papelDeHoje); velho('revisor-testes.md'); writeFileSync(adaptador, adaptadorDeHoje);
  // sem o marcador na primeira linha, o papel conta como v0 (como no update), e o laço para
  m = monta('--conferir', '--molde');
  ok(!m.ok && /revisor-testes\.md não tem o marcador do molde na primeira linha .* e conta como v0; o de hoje é o v\d+: rode o update/.test(m.out), 'montar --molde: um papel sem o marcador do molde na primeira linha conta como v0, e o laço para');
  // vale só o marcador da primeira linha: um "molde v1" no corpo não é a versão do papel
  const atualMolde = readFileSync(fileURLToPath(new URL('../skills/build-with-team/references/roles.md', import.meta.url)), 'utf8').match(/Molde dos papéis \(v(\d+)\)/)[1];
  for (const a of time.agents) {
    writeFileSync(join(T, `${a.id}.md`), `<!-- build-with-team · ${a.id} · molde v${atualMolde} -->\n# ${a.id}\nNo update, o papel do molde v1 sobe.`); velho(`${a.id}.md`);
    writeFileSync(join(R, '.claude', 'agents', `team-${a.id}.md`), `---\nname: team-${a.id}\n---\n${papel(a.id)}`);
  }
  writeFileSync(join(R, '.codex', 'agents', 'team_revisor_codigo.toml'), `name = "team_revisor_codigo"\ndeveloper_instructions = '''\n${papel('revisor-codigo')}'''\n`);
  m = monta('--molde');
  ok(m.ok, `montar --molde: com o marcador de hoje na primeira linha, passa, mesmo com "molde v1" no corpo${m.ok ? '' : `: ${m.out}`}`);
  writeFileSync(join(T, 'revisor-testes.md'), `# revisor-testes\n<!-- build-with-team · revisor-testes · molde v${atualMolde} -->`); velho('revisor-testes.md');
  writeFileSync(adaptador, `---\nname: team-revisor-testes\n---\n${papel('revisor-testes')}`);
  m = monta('--molde');
  ok(!m.ok && /revisor-testes\.md não tem o marcador do molde/.test(m.out), 'montar --molde: o marcador fora da primeira linha não conta');
  // um repositório pode versionar um link no lugar do team.html: a gravação não o segue
  const destino = join(T, 'alvo.txt');
  writeFileSync(destino, 'intacto');
  rmSync(join(T, 'team.html'), { force: true }); symlinkSync(destino, join(T, 'team.html'));
  m = monta();
  ok(!m.ok && /link simbólico/.test(m.out) && readFileSync(destino, 'utf8') === 'intacto', 'montar: o team.html como link simbólico é recusado, e o destino fica intacto');
  rmSync(join(T, 'team.html'));
  ok(monta().ok && !existsSync(join(T, 'team.html.tmp')), 'montar: grava pelo arquivo temporário e não o deixa para trás');
}
// o campo idioma no montar: sem ele, nada muda; num time em outra língua, a lente leva a "fala", que a página mostra no
// lugar do "Eu entro quando…" (a frase em português que a página monta). Pasta própria, só com o team.json
const RI = mkdtempSync(join(tmpdir(), 'verificar-montar-idioma-')), TI = join(RI, '.agents', 'team');
temporarias.push(RI);
mkdirSync(TI, { recursive: true });
{
  const montaI = (t) => {
    writeFileSync(join(TI, 'team.json'), JSON.stringify(t));
    try { return { ok: true, out: execFileSync(process.execPath, [MONTAR, TI], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { ok: false, out: String(e.stderr) }; }
  };
  const base = { ...completo(comModelos(proposta(), ['claude'])), builder: builder(['claude']) };
  const comFala = (t) => ({ ...t, agents: t.agents.map((a) => (a.id === 'lente-ux' ? { ...a, fala: FALA_LENTE } : a)) });
  ok(montaI(base).ok, 'montar, idioma: o time sem o campo monta como antes');
  let m = montaI(comFala(base));
  ok(!m.ok && /lente-ux\): a lente não leva "fala"/.test(m.out), 'montar, idioma: no time sem o campo, a lente com "fala" segue recusada');
  m = montaI(comFala({ ...base, idioma: 'PT-br' }));
  ok(!m.ok && /lente-ux\): a lente não leva "fala"/.test(m.out), 'montar, idioma: com "PT-br" (sem diferenciar maiúsculas), o time é em português, e a lente com "fala" segue recusada');
  for (const [v, nome] of [['', 'vazio'], ['  ', 'só com espaços'], [123, 'um número'], [['en'], 'uma lista']]) {
    m = montaI({ ...base, idioma: v });
    ok(!m.ok && /"idioma", se existir, deve ser um texto com o código da língua do time/.test(m.out) && !/TypeError/.test(m.out), `montar, idioma ${nome}: recusado, com mensagem clara`);
  }
  // num time que não é em português do Brasil, todo agent leva a "fala": sem ela, a página monta a frase em português
  const comFalas = (t) => ({ ...t, agents: t.agents.map((a) => ({ ...a, fala: a.id === 'lente-ux' ? FALA_LENTE : `I am the ${a.titulo}, and I do my part.` })) });
  m = montaI(comFala({ ...base, idioma: 'en' }));
  // num time em inglês, a mensagem sai pelo dicionário em inglês (scripts/locales/en.mjs)
  ok(!m.ok && /revisor-codigo\): missing "fala"/.test(m.out) && !/lente-ux\): missing "fala"/.test(m.out), 'montar, idioma "en": um agent sem "fala" é recusado, dizendo qual');
  m = montaI({ ...comFalas(base), idioma: 'en', agents: comFalas(base).agents.map((a) => (a.id === 'lente-seguranca' ? { ...a, fala: undefined } : a)) });
  ok(!m.ok && /lente-seguranca\): missing "fala"/.test(m.out) && (m.out.match(/missing "fala"/g) ?? []).length === 1, 'montar, idioma "en": uma lente sem "fala" é recusada, e só ela');
  ok(montaI({ ...base, idioma: 'pt' }).ok, 'montar, idioma "pt": nenhum agent precisa de "fala", como no time sem o campo');
  m = montaI(comFalas({ ...base, idioma: 'en' }));
  const dadosI = m.ok ? JSON.parse(readFileSync(join(TI, 'team.html'), 'utf8').match(/<script type="application\/json" id="dados">([^<]*)<\/script>/)?.[1] ?? 'null') : null;
  ok(m.ok && dadosI?.nos.find((n) => n.id === 'lente-ux')?.fala === FALA_LENTE, `montar, idioma "en": com "fala" em todos os agents, aceita a lente com "fala", e ela chega aos dados do team.html${m.ok ? '' : `: ${m.out}`}`);
}
// o --conferir confere também a base do molde inteira em cada papel no molde de hoje, sem corte nem sobra. O time de
// exemplo é o do piloto no molde de hoje (scripts/pilot/revisores/agentes/novo), com o papel no .agents/team e o agent
// do Claude; as âncoras dos casos abaixo são o texto da base desse molde
{
  const NOVO = fileURLToPath(new URL('./pilot/revisores/agentes/novo/', import.meta.url));
  const MOLDE = readFileSync(fileURLToPath(new URL('../skills/build-with-team/references/roles.md', import.meta.url)), 'utf8');
  const ATUAL = MOLDE.match(/Molde dos papéis \(v(\d+)\)/)[1];
  // na ordem que o team.json pede: o núcleo e depois as lentes
  const NUCLEO = ['spec-writer', 'revisor-codigo', 'revisor-testes'];
  const IDS = readdirSync(NOVO).filter((f) => /^team-.*\.md$/.test(f)).map((f) => f.slice(5, -3)).sort((a, b) => (NUCLEO.includes(a) ? NUCLEO.indexOf(a) : 9) - (NUCLEO.includes(b) ? NUCLEO.indexOf(b) : 9) || a.localeCompare(b));
  // o aceite de exemplo, com a base tirada do molde e o Como usar de um projeto que confere por comando
  const entre = (de, ate) => { const i = MOLDE.indexOf(de) + de.length; return MOLDE.slice(i, MOLDE.indexOf(ate, i)).trim(); };
  const ACEITE = `<!-- build-with-team · aceite · molde v${ATUAL} -->\n# aceite\n\n## Em poucas palavras\nUsa a feature pronta e diz se viu funcionando.\n- o total do checkout\n\n`
    + `## Papel\n${entre('\n## aceite\n', '\n**Como usar**').replace(/^[\s\S]*?\*\*Papel:\*\*\s*/, '').replace(/^./, (c) => c.toUpperCase())}\n\n## Foco deste projeto\nO total que o cliente vê.\n\n`
    + '## Como usar\n- Ligar: já fica ligado\n- Onde: `node scripts/ver.mjs 1`\n- Conta de teste: não precisa\n- Desligar: deixe ligado\n- Tela: não usa: confere por comando\n\n'
    + `## Lê\n${entre('\n**Lê:** the Critérios', '\n\n**Checa:**').replace(/^/, 'The Critérios ')}\n\n## Checa\n${entre('**Checa:**\n- each acceptance criterion', '\n\n**Responda** in the acceptance format').replace(/^/, '- each acceptance criterion ')}\n\n`
    + `## Regras deste projeto\nNenhuma: a base cobre o papel.\n\n## Skills\nNenhuma.\n\n## Limites\n${entre('### Limites do aceite (no lugar dos Limites comuns)\n', '\n### Formato do aceite')}\n\n`
    + `## Responda\nIn the acceptance format.\n\n${entre('### Formato do aceite\n', '\n## Formato VERDICT')}\n`;
  // um projeto com o time de exemplo (com o aceite, se pedido); troca(id, de, para) muda o papel e o agent juntos, e deixa
  // o team.json mais novo
  // idiomaMd: a linha do idioma no cabeçalho do team.md, como vem; idiomaJson: o "idioma" do team.json, que leva então a
  // "fala" em todos os agents
  const projetoV9 = ({ aceite = false, idiomaMd, idiomaJson } = {}) => {
    const raiz = mkdtempSync(join(tmpdir(), 'verificar-montar-v9-')), time = join(raiz, '.agents', 'team'), agentes = join(raiz, '.claude', 'agents');
    temporarias.push(raiz); mkdirSync(time, { recursive: true }); mkdirSync(agentes, { recursive: true });
    writeFileSync(join(time, 'team.md'), `---\nbase: main\nferramentas: [claude]\n${idiomaMd === undefined ? '' : `${idiomaMd}\n`}---\n# Time\nidioma: es\n`);
    for (const id of IDS) {
      const agente = readFileSync(join(NOVO, `team-${id}.md`), 'utf8');
      writeFileSync(join(agentes, `team-${id}.md`), agente);
      writeFileSync(join(time, `${id}.md`), agente.split('\n---\n').slice(1).join('\n---\n'));
    }
    if (aceite) { writeFileSync(join(agentes, 'team-aceite.md'), `---\nname: team-aceite\n---\n${ACEITE}`); writeFileSync(join(time, 'aceite.md'), ACEITE); }
    const tipo = (id) => (id === 'spec-writer' ? 'produz' : id.startsWith('lente-') ? 'lente' : id === 'aceite' ? 'aceite' : 'revisa');
    const agents = [...IDS, ...(aceite ? ['aceite'] : [])].map((id) => ({ id, tipo: tipo(id), titulo: id, sub: id, faz: 'x', responde: 'x', modelos: { claude: 'sonnet/high' }, cuida: ['x'], regras: [], skills: [], ...(tipo(id) === 'lente' && { quando: 'a mudança mexe na API', checa: ['x'] }), ...(id === 'aceite' && { como: ['x'] }), ...(idiomaJson !== undefined && { fala: 'I do my part.' }) }));
    writeFileSync(join(time, 'team.json'), JSON.stringify({ projeto: 'x', ...(idiomaJson !== undefined && { idioma: idiomaJson }), ferramentas: ['claude'], builder: { modelos: { claude: 'opus/high' }, exigido: false, base: 'main', allowlist: false, validar: ['npm run rapido'], validar_final: ['npm run suite'], sempre_parar: ['migrations'] }, agents }));
    const futuro = new Date(Date.now() + 60000);
    utimesSync(join(time, 'team.json'), futuro, futuro);
    const troca = (id, de, para) => {
      for (const f of [join(time, `${id}.md`), join(agentes, `team-${id}.md`)]) {
        const t = readFileSync(f, 'utf8');
        if (!t.includes(de)) throw new Error(`${f} não tem: ${de.slice(0, 60)}`);
        writeFileSync(f, t.replace(de, para));
      }
      utimesSync(join(time, 'team.json'), futuro, futuro);
      return troca;
    };
    const confere = (...a) => { try { return { ok: true, out: execFileSync(process.execPath, [MONTAR, time, '--conferir', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { ok: false, out: String(e.stderr) }; } };
    return { troca, confere, time };
  };
  ok(IDS.includes('spec-writer') && IDS.includes('revisor-codigo') && IDS.includes('revisor-testes') && IDS.some((id) => id.startsWith('lente-')) && IDS.every((id) => readFileSync(join(NOVO, `team-${id}.md`), 'utf8').includes(`molde v${ATUAL}`)), `montar --conferir: o time de exemplo tem o núcleo e lentes, no molde v${ATUAL}`);
  let p = projetoV9(), m = p.confere();
  ok(m.ok, `montar --conferir: o time com a base inteira passa${m.ok ? '' : `: ${m.out}`}`);
  // o campo idioma: o do team.json tem de bater com o do cabeçalho do team.md (com ou sem aspas, sem diferenciar
  // maiúsculas); ausente nos dois é igual, e a linha comentada do molde ou um "idioma:" fora do cabeçalho não contam
  // a mensagem sai na língua do team.json: em português sem o campo, em inglês com "en"
  const IDIOMA_DIFERENTE = { pt: /o "idioma" do team\.json \(.*\) não bate com o do cabeçalho do team\.md/, en: /the "idioma" of team\.json \(.*\) does not match the one in the team\.md header/ };
  for (const [md, json, nome] of [['idioma: en', 'en', 'os dois "en"'], ['idioma: "EN"  # a língua do time', ' en ', 'com aspas, maiúsculas, espaços e comentário'], ["idioma: 'en'", 'En', 'com aspas simples'],
    [undefined, undefined, 'ausente nos dois'], ['# idioma: en                     # opcional', undefined, 'a linha comentada do molde, sem idioma no team.json']]) {
    m = projetoV9({ idiomaMd: md, idiomaJson: json }).confere();
    ok(m.ok, `montar --conferir, idioma: ${nome}, passa${m.ok ? '' : `: ${m.out}`}`);
  }
  for (const [md, json, nome] of [['idioma: en', undefined, 'no team.md e não no team.json'], [undefined, 'en', 'no team.json e não no team.md'], ['idioma: es', 'en', 'diferente nos dois']]) {
    m = projetoV9({ idiomaMd: md, idiomaJson: json }).confere();
    const acusa = !m.ok && IDIOMA_DIFERENTE[json ? 'en' : 'pt'].test(m.out);
    ok(acusa, `montar --conferir, idioma ${nome}: acusa que não bate${acusa ? '' : `: ${m.out.trim().split('\n').at(-1)}`}`);
  }
  // o que se adapta ao copiar: a frase que abre a Responda em negrito e a maiúscula no começo de um item
  p = projetoV9();
  p.troca('revisor-testes', '## Responda\nIn the VERDICT format.', '## Responda\n**In the VERDICT format.**')('spec-writer', '- the smallest change', '- The smallest change');
  m = p.confere();
  ok(m.ok, `montar --conferir: a frase da Responda em negrito e a maiúscula no começo de um item passam${m.ok ? '' : `: ${m.out}`}`);
  // a forma que o molde proíbe: o título do formato dentro da Responda, o rótulo repetido no texto e a frase em minúscula.
  // Cada uma sai numa linha de forma, sem uma lista de faltas atrás
  p = projetoV9();
  p.troca('revisor-codigo', 'mark each Requisito.\n\n```markdown', 'mark each Requisito.\n\n### Formato VERDICT\n\n```markdown')('revisor-testes', '## Responda\nIn the VERDICT format.', '## Responda\n**Responda** in the VERDICT format.');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: forma: o formato de resposta está sob o título «Formato VERDICT»/.test(m.out) && /revisor-testes\.md: forma: a seção Responda repete o rótulo/.test(m.out) && !/falta na seção/.test(m.out), `montar --conferir: o título "### Formato VERDICT" e o rótulo repetido na Responda reprovam, pela forma${!m.ok ? '' : ': passou'}`);
  p = projetoV9(); { const t = readFileSync(join(p.time, 'revisor-codigo.md'), 'utf8'), k = t.indexOf('## Papel\n') + 9; p.troca('revisor-codigo', t.slice(k - 9, k + 1), `## Papel\n${t[k].toLowerCase()}`); }
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: forma: a seção Papel começa em minúscula/.test(m.out) && !/falta na seção/.test(m.out), `montar --conferir: a frase do Papel em minúscula reprova, pela forma${!m.ok ? '' : ': passou'}`);
  p = projetoV9(); p.troca('revisor-codigo', '## Papel\n', '## Papel\n**Papel:** ');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: forma: a seção Papel repete o rótulo/.test(m.out), `montar --conferir: o rótulo repetido no Papel reprova, pela forma${!m.ok ? '' : ': passou'}`);
  // o spec-writer do piloto real de 02/12: o gerador procurou "**Responda:**", com dois-pontos, e a seção Responda ficou
  // com um pedaço do Papel ("ransforma…", no molde em português; "urns the request…" no de hoje), o Lê e o Checa, e sem
  // o formato da spec. O pedaço começa no meio da palavra, como o do piloto
  const sw = MOLDE.slice(MOLDE.indexOf('\n## spec-writer\n'), MOLDE.indexOf('\n## revisor-codigo'));
  const pedaco = sw.slice(sw.indexOf('urns the request'), sw.indexOf('**Responda**')).trim();
  ok(sw.includes('**Papel:** turns the request into a spec') && pedaco.startsWith('urns the request') && pedaco.includes('**Checa:**') && !pedaco.includes('**Responda**'), 'o pedaço do Papel do spec-writer foi achado no molde, a partir do meio da palavra, com o Lê e o Checa');
  const swBom = readFileSync(join(NOVO, 'team-spec-writer.md'), 'utf8');
  p = projetoV9(); p.troca('spec-writer', swBom.slice(swBom.indexOf('\n## Responda\n')), `\n## Responda\n${pedaco}\n`);
  m = p.confere();
  ok(!m.ok && /A base do molde v\d+ não está inteira/.test(m.out) && /spec-writer\.md: falta na seção Responda: «## Critérios de aceite»/.test(m.out) && /spec-writer\.md: sobra: o texto do Papel aparece também na seção Responda/.test(m.out) && !/- (revisor|lente)-/.test(m.out), `montar --conferir: a Responda do spec-writer com um pedaço do Papel no lugar do formato da spec reprova, com o papel, o que falta e o que sobra${m.ok ? '' : ''}`);
  // o pedaço do Papel na frente do formato inteiro: só sobra
  p = projetoV9(); p.troca('spec-writer', '\n## Responda\n', `\n## Responda\n${pedaco}\n\n`);
  m = p.confere();
  ok(!m.ok && /sobra: o texto do Papel aparece também na seção Responda/.test(m.out) && !/falta na seção/.test(m.out), 'montar --conferir: o pedaço do Papel na Responda, com o formato inteiro, reprova como sobra');
  // um item do Checa a menos
  p = projetoV9(); p.troca('revisor-testes', "- the test that proves a value is saved or changed also uses the field's default value (from the database, the form or the code), and not only a value different from the default;\n", '');
  m = p.confere();
  ok(!m.ok && /revisor-testes\.md: falta na seção Checa: «the test that proves a value is saved/.test(m.out), 'montar --conferir: um item do Checa a menos reprova');
  // o Papel repetido
  p = projetoV9(); p.troca('revisor-codigo', '## Papel\nReviews the change against the spec.\n', '## Papel\nReviews the change against the spec.\nReviews the change against the spec.\n');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: sobra: o texto do Papel aparece 2 vezes na seção Papel/.test(m.out), 'montar --conferir: o Papel repetido reprova');
  // o formato VERDICT de um revisor sem uma regra
  p = projetoV9(); p.troca('revisor-codigo', '- If there are no findings, write "Nenhum.".\n', '');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: falta na seção Responda: «If there are no findings, write "Nenhum\."\.»/.test(m.out), 'montar --conferir: o formato VERDICT do revisor sem uma regra reprova');
  // numa lente, os Limites comuns contam; a Checa é do projeto. O Limite tirado é o da língua (a linha toda, lida do
  // molde), e o assemble.mjs o mostra cortado em 90 caracteres, com reticências
  const lente = IDS.find((id) => id.startsWith('lente-'));
  const daLingua = MOLDE.match(/^- (Answer in the team's language: .*)$/m)?.[1] ?? '';
  ok(daLingua.length > 90, 'o Limite da língua foi achado no molde, com mais de 90 caracteres');
  p = projetoV9(); p.troca(lente, `- ${daLingua}\n`, '')(lente, '## Checa\n', '## Checa\n- um item que só este projeto tem;\n');
  m = p.confere();
  ok(!m.ok && m.out.includes(`${lente}.md: falta na seção Limites: «${daLingua.slice(0, 90)}…»`) && !/seção Checa/.test(m.out), 'montar --conferir: na lente, um Limite comum a menos reprova, e a Checa, que é do projeto, não conta');
  // um papel no molde mais velho não é conferido: difere da base de propósito, e o --molde cuida dele
  p = projetoV9(); p.troca('spec-writer', `molde v${ATUAL}`, 'molde v1')('spec-writer', swBom.slice(swBom.indexOf('\n## Responda\n')), `\n## Responda\n${pedaco}\n`);
  m = p.confere();
  ok(m.ok, `montar --conferir: um papel no molde mais velho, com a base diferente, não é conferido${m.ok ? '' : `: ${m.out}`}`);
  m = p.confere('--molde');
  ok(!m.ok && /spec-writer\.md está no molde v1/.test(m.out) && !/falta na seção/.test(m.out), 'montar --conferir --molde: o papel velho para pela versão, e não pela base');
  // o formato com o título do molde no mesmo nível da Responda reprova pela forma (no revisor e na lente), numa linha
  // só: a seção ainda conta como parte da Responda, e não sai lista de faltas. As aspas curvas e o travessão valem o
  // mesmo que os simples
  const lenteV = IDS.find((id) => id.startsWith('lente-'));
  p = projetoV9();
  p.troca('revisor-codigo', 'mark each Requisito.\n\n```markdown', 'mark each Requisito.\n\n## Formato VERDICT (revisores e lentes)\n\n```markdown')(lenteV, '## Responda\nIn the VERDICT format.\n\n```markdown', '## Responda\nIn the VERDICT format.\n\n## Formato VERDICT\n\n```markdown')('revisor-testes', 'write "Nenhum.".', 'write “Nenhum.”.')('revisor-testes', 'MANUAL | NÃO VERIFIQUEI —', 'MANUAL | NÃO VERIFIQUEI –');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: forma: o formato de resposta está sob o título «Formato VERDICT \(revisores e lentes\)»/.test(m.out) && new RegExp(`${lenteV}\\.md: forma: o formato de resposta está sob o título «Formato VERDICT»`).test(m.out) && !/falta na seção/.test(m.out) && !/revisor-testes/.test(m.out), `montar --conferir: a seção "## Formato VERDICT…" logo depois da Responda reprova pela forma, sem lista de faltas, e as aspas curvas e o travessão passam${!m.ok ? `: ${m.out.trim().split('\n').slice(-3).join(' | ')}` : ': passou'}`);
  // só a seção logo depois da Responda conta: o formato longe dela não completa a Responda
  p = projetoV9(); p.troca('revisor-codigo', 'mark each Requisito.\n\n```markdown', 'mark each Requisito.\n\n## Nota\nx\n\n## Formato VERDICT\n\n```markdown');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: falta na seção Responda: «VERDICT: PASS \| CHANGES»/.test(m.out), 'montar --conferir: o formato VERDICT numa seção longe da Responda reprova');
  // nos revisores, a Responda traz a frase "In `## Spec`, mark each…", com ou sem a frase que abre
  p = projetoV9(); p.troca('revisor-codigo', 'In the VERDICT format. In `## Spec`, mark each Requisito.', 'In `## Spec`, mark each Requisito.');
  m = p.confere();
  ok(m.ok, `montar --conferir: a Responda do revisor sem a frase que abre passa${m.ok ? '' : `: ${m.out}`}`);
  p = projetoV9(); p.troca('revisor-testes', ' In `## Spec`, mark each Critério de aceite.', '');
  m = p.confere();
  ok(!m.ok && /revisor-testes\.md: falta na seção Responda: «In `## Spec`, mark each Critério de aceite\.»/.test(m.out), 'montar --conferir: a Responda do revisor sem a frase de "## Spec" reprova');
  // o Lê do núcleo e da lente, e o Papel da lente
  p = projetoV9(); p.troca('revisor-codigo', '- the new files, whole;\n', '');
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md: falta na seção Lê: «the new files, whole;»/.test(m.out), 'montar --conferir: o Lê cortado reprova');
  p = projetoV9(); p.troca(lenteV, "that match the lens's `quando`.", 'that match.')(lenteV, 'If the change does not touch the focus, answer PASS and say so.', 'If the change does not touch the focus, answer PASS.');
  m = p.confere();
  ok(!m.ok && new RegExp(`${lenteV}\\.md: falta na seção Lê`).test(m.out) && new RegExp(`${lenteV}\\.md: falta na seção Papel`).test(m.out), 'montar --conferir: na lente, o Lê e o Papel cortados reprovam');
  // o aceite: o Papel, o Lê, o Checa, os Limites do aceite e o Formato do aceite (também com o título dele no mesmo nível)
  p = projetoV9({ aceite: true });
  m = p.confere('--molde');
  ok(m.ok, `montar --conferir: o aceite com a base inteira passa${m.ok ? '' : `: ${m.out}`}`);
  p = projetoV9({ aceite: true }); p.troca('aceite', '## Responda\nIn the acceptance format.\n\n', '## Responda\nIn the acceptance format.\n\n## Formato do aceite\n\n');
  m = p.confere();
  ok(!m.ok && /aceite\.md: forma: o formato de resposta está sob o título «Formato do aceite»/.test(m.out) && !/falta na seção/.test(m.out), `montar --conferir: o aceite com "## Formato do aceite" logo depois da Responda reprova, pela forma${!m.ok ? '' : ': passou'}`);
  p = projetoV9({ aceite: true });
  p.troca('aceite', 'Does not read the diff or review the code: that belongs to the reviewers.', 'Does not read the diff.')('aceite', '- first the criteria `revisor-testes` marked `MANUAL`: they are the ones only using the app can prove;\n', '')('aceite', '- Leave the environment as you found it: turn off what you turned on and leave on what was already on.\n', '')('aceite', '- If there are no findings, write "Nenhum.".\n', '');
  m = p.confere();
  ok(!m.ok && ['Papel', 'Checa', 'Limites', 'Responda'].every((s) => new RegExp(`aceite\\.md: falta na seção ${s}`).test(m.out)) && !/- (spec-writer|revisor|lente)-?/.test(m.out), 'montar --conferir: o aceite com o Papel, o Checa, os Limites e o formato cortados reprova');
  // a base e o team.json velho aparecem juntos: um problema não esconde o outro
  p = projetoV9(); p.troca('revisor-codigo', '- the new files, whole;\n', '');
  utimesSync(join(p.time, 'team.json'), new Date(Date.now() - 3600000), new Date(Date.now() - 3600000));
  m = p.confere();
  ok(!m.ok && /revisor-codigo\.md mudou depois do team\.json/.test(m.out) && /revisor-codigo\.md: falta na seção Lê/.test(m.out) && /não batem/.test(m.out) && /A base do molde v\d+ não está inteira/.test(m.out) && /\n- [^\n]*falta na seção Lê[^\n]*$/.test(m.out.trim()), 'montar --conferir: o team.json velho e a base cortada aparecem juntos, com a lista no fim');
  // um papel sem o marcador na primeira linha não é conferido pela base, mas para no --molde
  p = projetoV9(); p.troca('spec-writer', `<!-- build-with-team · spec-writer · molde v${ATUAL} -->\n`, '')('spec-writer', '- the smallest change that meets the whole request;\n', '');
  m = p.confere();
  ok(m.ok, `montar --conferir: um papel sem o marcador conta como v0 e não é conferido pela base${m.ok ? '' : `: ${m.out}`}`);
  m = p.confere('--molde');
  ok(!m.ok && /spec-writer\.md não tem o marcador do molde na primeira linha/.test(m.out) && !/falta na seção/.test(m.out), 'montar --conferir --molde: o papel sem o marcador para pela versão');
  // sem o references/roles.md ao lado, o --conferir avisa que não conferiu a base e não falha
  const sozinho = mkdtempSync(join(tmpdir(), 'verificar-montar-sozinho-')), copia = join(sozinho, 'skills', 'build-with-team', 'scripts', 'assemble.mjs');
  temporarias.push(sozinho); mkdirSync(dirname(copia), { recursive: true }); writeFileSync(copia, readFileSync(MONTAR, 'utf8')); cpSync(join(dirname(MONTAR), 'locales'), join(dirname(copia), 'locales'), { recursive: true }); // o assemble.mjs pede as frases ao dicionário, que vai junto
  for (const f of ['secrets.mjs', 'check-access.mjs', 'schema.mjs', 'team-files.mjs']) cpSync(join(dirname(MONTAR), f), join(dirname(copia), f));
  p = projetoV9(); p.troca('revisor-codigo', '- the new files, whole;\n', '');
  const r = spawnSync(process.execPath, [copia, p.time, '--conferir'], { encoding: 'utf8' });
  ok(r.status === 0 && /aviso: não achei .*roles\.md, e não conferi a base do molde/.test(r.stderr) && /em dia com os arquivos do time/.test(r.stdout), `montar --conferir: sem o roles.md, avisa que não conferiu a base e não falha${r.status === 0 ? '' : `: ${r.stderr}`}`);
  // o roles.md ao lado, mas com um título em que o assemble.mjs não lê a versão (como depois de traduzir o título sem
  // trocar a leitura): o --conferir e o --molde param, em vez de passar sem ter conferido nada
  const semVersao = mkdtempSync(join(tmpdir(), 'verificar-montar-sem-versao-')), pasta2 = join(semVersao, 'skills', 'build-with-team');
  temporarias.push(semVersao); mkdirSync(join(pasta2, 'scripts'), { recursive: true }); mkdirSync(join(pasta2, 'references'), { recursive: true });
  writeFileSync(join(pasta2, 'scripts', 'assemble.mjs'), readFileSync(MONTAR, 'utf8')); cpSync(join(dirname(MONTAR), 'locales'), join(pasta2, 'scripts', 'locales'), { recursive: true });
  for (const f of ['secrets.mjs', 'check-access.mjs', 'schema.mjs', 'team-files.mjs']) cpSync(join(dirname(MONTAR), f), join(join(pasta2, 'scripts'), f));
  const outroTitulo = MOLDE.replace(/^# Molde dos papéis \(v\d+\)/, `# Role templates (v${ATUAL})`);
  writeFileSync(join(pasta2, 'references', 'roles.md'), outroTitulo);
  ok(outroTitulo !== MOLDE, 'o molde de teste tem o título trocado');
  p = projetoV9();
  for (const args of [['--conferir'], ['--conferir', '--molde']]) {
    const s = spawnSync(process.execPath, [join(pasta2, 'scripts', 'assemble.mjs'), p.time, ...args], { encoding: 'utf8' });
    ok(s.status !== 0 && /não li a versão do molde/.test(s.stderr), `montar ${args.join(' ')}: com um título de molde em que a versão não é lida, para e diz que não leu${s.status !== 0 ? '' : ', mas passou em silêncio'}`);
  }
}

// ---------- 8) as páginas finais do setup, do update e da retro no Chrome headless ----------
console.log('\n8) no navegador');
const perfil = mkdtempSync(join(tmpdir(), 'verify-setup-chrome-'));
temporarias.push(perfil);
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--window-size=729,900', 'about:blank'], { stdio: 'ignore' });
process.prependListener('exit', () => chrome.kill());
chrome.on('error', (e) => { ok(false, `abrir o Chrome headless (${e.message}); defina CHROME=<caminho do executável>`); process.exit(1); });
const dorme = (ms) => new Promise((res) => setTimeout(res, ms));
// espera até a expressão dar verdadeiro, no máximo 'max' ms
const ate = async (ev, expr, max = 10000) => { for (let t = 0; t < max; t += 200) { if (await ev(expr)) return true; await dorme(200); } return false; };
let alvo;
for (let i = 0; i < 75 && !alvo; i++) {
  await dorme(200);
  try { const porta = readFileSync(join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]; alvo = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).find((t) => t.type === 'page'); } catch {}
}
if (!alvo) ok(false, 'falar com o Chrome headless');
else {
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((res) => ws.addEventListener('open', res));
  let seq = 0; const pend = new Map(), erros = [];
  ws.addEventListener('message', (m) => {
    m = JSON.parse(m.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) erros.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  const cdp = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.result?.value;
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Page.navigate', { url: pathToFileURL(join(c.SAIDA, 'setup.html')).href });
  await ate(ev, `document.readyState === 'complete' && document.querySelectorAll('.fluxo svg.ligas path').length > 0`);
  const fluxos = await ev(`[...document.querySelectorAll('.fluxo')].map((f) => f.querySelectorAll('svg.ligas path').length)`);
  ok(fluxos?.length > 0 && fluxos.every((k) => k >= 6), `setas desenhadas em todos os fluxos (${JSON.stringify(fluxos)})`);
  // o "não · volta" sai da pílula do "Todos PASS?" em todos os fluxos
  const voltas = await ev(`[...document.querySelectorAll('.fluxo')].map((f) => {
    const p = f.querySelector('[data-no="pass"]').getBoundingClientRect(), f0 = f.getBoundingClientRect();
    const x = Number(f.querySelector('svg.ligas path.volta').getAttribute('d').match(/^M\\s*([\\d.-]+)/)[1]);
    return Math.abs(x - (p.left - f0.left)) < 1;
  })`);
  ok(voltas?.length > 0 && voltas.every(Boolean), `a volta sai da pílula do "Todos PASS?" em todos os fluxos da página (${JSON.stringify(voltas)})`);
  ok(await ev(`(({ top }) => top >= 0 && top < 100)(document.getElementById('atual').getBoundingClientRect()) || scrollY + innerHeight >= document.documentElement.scrollHeight - 2`), 'abre rolado até o passo atual (ou até o fim, quando ele é curto)');
  ok(await ev(`document.documentElement.scrollWidth <= innerWidth`), 'sem rolagem horizontal na largura do painel (729 px)');
  // o ensaio usa código dentro da pílula escura: ele tem a cor do texto da pílula, e não a do código comum
  ok(await ev(`(() => { const k = document.querySelector('.pilula.escura code'); return !!k && getComputedStyle(k).color === getComputedStyle(k.closest('.pilula')).color; })()`), 'o código dentro da pílula escura tem a cor do texto dela');
  // com o ensaio depois, o título do show recua como os do histórico, e o "Aceitar" da decisão tem o fundo da cor do agent
  ok(await ev(`getComputedStyle(document.getElementById('tshow')).color === getComputedStyle([...document.querySelectorAll('section.passo:not(.atual):not(.depois) h2')][0]).color`), 'o título do show, com o ensaio depois, tem a cor dos passos do histórico');
  ok(await ev(`(() => { const q = document.querySelector('.decide .quando:not(.nao)'); return !!q && !['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(q).backgroundColor); })()`), 'o "Aceitar" do cartão de decisão tem fundo');
  // depois do Gravado: o item do show, no padrão dos passos, abre o show do time num quadro na própria página
  ok(await ev(`!!document.querySelector('section.passo.depois h2')?.textContent.includes('Ver o time no show') && document.getElementById('quadro-show').hidden`), 'item "Ver o time no show" depois do Gravado, com o quadro fechado');
  await ev(`document.querySelector('.abrir-show').click()`);
  await ate(ev, `(document.querySelector('#quadro-show iframe').contentDocument?.querySelectorAll('.react-flow__node').length || 0) > 0`);
  await dorme(300);
  const show = await ev(`(() => { const d = document.querySelector('#quadro-show iframe').contentDocument;
    return { nos: d.querySelectorAll('.react-flow__node').length, sim: [...d.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label')).find((t) => /simula/i.test(t)),
      projeto: d.title, botao: document.querySelector('.abrir-show').textContent }; })()`);
  ok(show?.nos === 9 && show.botao === 'Fechar o show', `o clique abre o show do time no quadro: 4 agents e os 5 nós do laço (${JSON.stringify(show)})`);
  ok(show?.sim === 'Simular uma funcionalidade', 'o show abre parado, sem simulação rodando');
  // no update, o show abre o time já mudado: sem a lente UX, que saiu
  await cdp('Page.navigate', { url: pathToFileURL(join(u.SAIDA, 'update.html')).href });
  await ate(ev, `document.readyState === 'complete' && !!document.querySelector('.abrir-show')`);
  await ev(`document.querySelector('.abrir-show').click()`);
  await ate(ev, `(document.querySelector('#quadro-show iframe').contentDocument?.querySelectorAll('.react-flow__node').length || 0) > 0`);
  await dorme(300);
  const showU = await ev(`(() => { const d = document.querySelector('#quadro-show iframe').contentDocument;
    return { nos: d.querySelectorAll('.react-flow__node').length, ux: [...d.querySelectorAll('.react-flow__node')].some((n) => /Lente UX/.test(n.textContent)) }; })()`);
  ok(showU?.nos === 9 && !showU.ux, `update: o show abre com o time do rascunho final, sem a lente que saiu (${JSON.stringify(showU)})`);
  // numa tela larga, os revisores ficam numa linha: as setas ligam os 3 que rodam, e a lente que sai fica sem setas
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1800, height: 900, deviceScaleFactor: 1, mobile: false });
  ok(await ate(ev, `(() => { const f = [...document.querySelectorAll('.fluxo')].at(-1); return !f.querySelector('.leque').classList.contains('empilha') && f.querySelectorAll('svg.ligas path').length === 11; })()`), 'update: setas redesenhadas na tela larga');
  const setasU = await ev(`(() => { const f = [...document.querySelectorAll('.fluxo')].at(-1); return { linha: !f.querySelector('.leque').classList.contains('empilha'), setas: f.querySelectorAll('svg.ligas path').length, sai: f.querySelectorAll('.mini.sai').length }; })()`);
  ok(setasU?.linha && setasU.sai === 1 && setasU.setas === 11, `update: a lente que sai fica no desenho, sem setas (${JSON.stringify(setasU)}; 11 = 5 fixas + 2 por revisor que roda)`);
  // na retro, o show também abre ali mesmo, com o time do rascunho final
  await cdp('Emulation.clearDeviceMetricsOverride');
  await cdp('Page.navigate', { url: pathToFileURL(join(t.SAIDA, 'retro.html')).href });
  await ate(ev, `document.readyState === 'complete' && !!document.querySelector('.abrir-show')`);
  ok(await ev(`[...document.querySelectorAll('.linha-tempo .seta')].length > 0 && [...document.querySelectorAll('.linha-tempo .seta')].every((x) => getComputedStyle(x).display !== 'none')`), 'retro: as setas da linha do tempo aparecem abaixo de 900 px (o painel tem 729 px aqui)');
  await ev(`document.querySelector('.abrir-show').click()`);
  // 10 nós: os 5 agents do exemplo (o núcleo, a lente segurança e a UX) e os 5 nós fixos do laço
  ok(await ate(ev, `(document.querySelector('#quadro-show iframe').contentDocument?.querySelectorAll('.react-flow__node').length || 0) === 10`), 'retro: o clique abre o show do time, com os 5 agents');
  // o aceite: pass → aceite → resumo, e a volta "faltou" por fora da volta do "não", entrando no builder acima dela
  const setasAceite = async () => ev(`(() => { const f = [...document.querySelectorAll('.fluxo')].at(-1), f0 = f.getBoundingClientRect();
    const voltas = [...f.querySelectorAll('svg.ligas path.volta')].map((p) => p.getAttribute('d').match(/[\\d.-]+/g).map(Number));
    const A = f.querySelector('[data-no="aceite"]').getBoundingClientRect(), P = f.querySelector('[data-no="pass"]').getBoundingClientRect();
    const textos = [...f.querySelectorAll('svg.ligas text')].map((t) => t.textContent);
    return { setas: f.querySelectorAll('svg.ligas path').length, voltas: voltas.length, textos,
      sai: voltas.length === 2 && Math.abs(voltas[0][0] - (P.left - f0.left)) < 1 && Math.abs(voltas[1][0] - (A.left - f0.left)) < 1,
      // a vertical do "faltou" fica à esquerda da do "não", e entra no builder acima dela
      fora: voltas.length === 2 && voltas[1][6] < voltas[0][6] && voltas[1].at(-1) < voltas[0].at(-1) };
  })()`);
  await cdp('Page.navigate', { url: pathToFileURL(join(ac.SAIDA, 'setup.html')).href });
  await ate(ev, `document.readyState === 'complete' && [...document.querySelectorAll('.fluxo')].at(-1).querySelectorAll('svg.ligas path.volta').length === 2`);
  for (const [w, nome] of [[729, 'no painel (729 px)'], [1800, 'numa tela larga'], [375, 'no celular']]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false });
    await dorme(400);
    const s = await setasAceite();
    ok(s?.sai && s.fora && s.textos.includes('faltou · volta') && s.textos.includes('não · volta, máx. 2') && s.textos.includes('sim'), `aceite ${nome}: as duas voltas saem do "Todos PASS?" e do aceite, a do "faltou" por fora (${JSON.stringify(s)})`);
  }
  ok(await ev(`document.documentElement.scrollWidth <= innerWidth`), 'aceite no celular: sem rolagem horizontal');
  await cdp('Emulation.clearDeviceMetricsOverride');
  // o aceite que sai, no update: as setas ficam como sem aceite
  await cdp('Page.navigate', { url: pathToFileURL(join(uS.SAIDA, 'update.html')).href });
  await ate(ev, `document.readyState === 'complete' && [...document.querySelectorAll('.fluxo')].at(-1).querySelectorAll('svg.ligas path').length > 0`);
  ok(await ev(`(() => { const f = [...document.querySelectorAll('.fluxo')].at(-1); return f.querySelectorAll('svg.ligas path.volta').length === 1 && ![...f.querySelectorAll('svg.ligas text')].some((t) => /faltou/.test(t.textContent)); })()`),
    'aceite que sai: o fluxo fica com uma volta só, sem o "faltou"');
  ok(erros.length === 0, `console sem erros nem avisos${erros.length ? ': ' + erros.join(' | ') : ''}`);
  // o show com "Constructor" no "faz": desenha o time
  await cdp('Page.navigate', { url: pathToFileURL(join(T, 'team.html')).href });
  ok(await ate(ev, `document.querySelectorAll('.react-flow__node').length === 10`), 'show: um "faz" com a palavra "Constructor" não derruba o desenho');
  // o balão da lente: no time em português, a página monta "Eu entro quando…"; no time em inglês, mostra a "fala" dela
  const balaoUX = `[...document.querySelectorAll('.cartao')].find((c) => c.querySelector('.nome')?.textContent === 'Lente UX')?.querySelector('.fala')?.textContent`;
  const falaPt = await ev(balaoUX);
  ok(falaPt === 'Eu entro quando a mudança mexe nisso', `show, idioma: no time em português, o balão da lente diz "Eu entro quando…" (${falaPt})`);
  await cdp('Page.navigate', { url: pathToFileURL(join(TI, 'team.html')).href });
  await ate(ev, `document.querySelectorAll('.react-flow__node').length === 10`);
  const falaEn = await ev(balaoUX);
  ok(falaEn === FALA_LENTE, `show, idioma "en": o balão da lente mostra a "fala" dela, sem "Eu entro quando" (${falaEn})`);
  // o que der errado aparece no lugar do app, com a causa, e não como "navegador antigo"
  const html0 = readFileSync(join(T, 'team.html'), 'utf8');
  const quebrado = (nome, de, para) => { const f = join(T, nome); writeFileSync(f, html0.replace(de, para)); return pathToFileURL(f).href; };
  await cdp('Page.navigate', { url: quebrado('sem-biblioteca.html', /data-forma="gz">[^<]+</, 'data-forma="gz">AAAA<') });
  await ate(ev, `!!document.querySelector('#app .carregando.erro')`);
  const msgB = await ev(`document.querySelector('#app .carregando.erro')?.textContent`);
  ok(/^Não consegui abrir o visualizador \(/.test(msgB ?? '') && !/navegador recente/.test(msgB), `show: a biblioteca corrompida mostra a causa (${msgB})`);
  await cdp('Page.navigate', { url: quebrado('erro-render.html', '<${App} />', '<${() => { throw new Error("quebrei de propósito"); }} />') });
  await ate(ev, `!!document.querySelector('#app .carregando.erro')`);
  const msgR = await ev(`document.querySelector('#app .carregando.erro')?.textContent`);
  ok(/quebrei de propósito/.test(msgR ?? ''), `show: um erro ao desenhar aparece na página, em vez de deixá-la em branco (${msgR})`);
  ws.close();
}

// o Chrome fecha antes de a pasta do perfil ser apagada
if (chrome.exitCode === null) { chrome.kill(); await new Promise((res) => { chrome.once('exit', res); setTimeout(res, 3000); }); }
console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\ntudo ok');
process.exit(falhas.length ? 1 : 0);
