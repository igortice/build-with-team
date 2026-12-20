// Testes locais do fluxo Codex. Sem instalar a skill, modelos ou navegador.
import test from 'node:test';
import { montarModelo } from '../skills/build-with-team/scripts/assemble.mjs';
import { trocarBase } from './pilot/replace-base.mjs';
import { gerarNegocio, substituirLiteral } from '../skills/build-with-team/scripts/package.mjs';
import { proporPermissoes } from '../skills/build-with-team/scripts/permissions.mjs';
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarPainel } from '../skills/build-with-team/scripts/panel.mjs';

const scripts = fileURLToPath(new URL('../skills/build-with-team/scripts/', import.meta.url));
const moldes = fileURLToPath(new URL('./pilot/revisores/agentes/novo/', import.meta.url));
const ler = p => readFileSync(p, 'utf8');
function temporaria(t) {
  const dir = mkdtempSync(join(tmpdir(), 'teste-codex-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function projeto(t) {
  const raiz = temporaria(t);
  const git = (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8' }).trim();
  git('init', '-q');
  const run = (nome, args, saida) => spawnSync(process.execPath, [join(scripts, nome), ...args], {
    cwd: raiz, encoding: 'utf8', env: { ...process.env, ...(saida && { SAIDA: saida }) },
  });
  const cli = (...args) => run('codex.mjs', args);
  const ok = (...args) => {
    const r = cli(...args);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const preparar = modo => {
    const x = ok('preparar', modo);
    t.after(() => rmSync(x.dir, { recursive: true, force: true }));
    return x;
  };
  const passo = (dir, ...args) => run('step.mjs', args, dir);
  const tela = (dir, ...args) => {
    const r = passo(dir, ...args);
    assert.equal(r.status, 0, r.stderr);
  };
  return { raiz, git, cli, ok, preparar, passo, tela };
}

function configurar(p) {
  const { dir, pacote, pagina } = p.preparar('setup');
  const time = join(pacote, '.agents/team'), adaptadores = join(pacote, '.codex/agents');
  mkdirSync(time, { recursive: true });
  mkdirSync(adaptadores, { recursive: true });
  const ids = ['spec-writer', 'revisor-codigo', 'revisor-testes'];
  const modelos = { codex: 'gpt-6.2-sol · max' };
  const dados = {
    projeto: 'Café Demo', ferramentas: ['codex'],
    builder: { modelos, exigido: false, base: 'main', validar: [], sempre_parar: [], allowlist: false },
    agents: ids.map((id, i) => ({ id, tipo: i ? 'revisa' : 'produz', titulo: id, sub: id, modelos, faz: 'Confere.',
      cuida: ['Pedidos'], skills: [], regras: [], responde: 'Resumo' })),
  };
  const negocio = { produto: 'Café Demo', regras: [], fora_do_escopo: [] };
  writeFileSync(join(dir,'rascunho.json'), JSON.stringify({ ...dados, negocio }));
  p.tela(dir, 'abertura');
  p.tela(dir, 'rascunho');
  const cab = ids.map(id => '  ' + id + ': { codex: "gpt-6.2-sol/max" }').join('\n');
  writeFileSync(join(time,'team.md'), '---\nferramentas: [codex]\npapeis:\n' + cab + '\n---\n');
  writeFileSync(join(time,'negocio.md'), [
    '<!-- build-with-team · negocio · molde v1 -->', '# O negócio do Café Demo',
    '## O que é e para quem', 'Café Demo', '## Regras que nunca mudam', 'Nenhuma ainda.',
    '## Fora do escopo', 'Nenhuma ainda.', '',
  ].join('\n'));
  for (const id of ids) {
    const papel = ler(join(moldes,'team-' + id + '.md')).split('\n---\n').slice(1).join('\n---\n');
    const nome = 'team_' + id.replaceAll('-', '_');
    writeFileSync(join(time,id + '.md'), papel);
    writeFileSync(join(adaptadores,nome + '.toml'), [
      'name = "' + nome + '"', 'description = "Café Demo"', 'model = "gpt-6.2-sol"',
      'model_reasoning_effort = "max"', "developer_instructions = '''", papel, "'''",
    ].join('\n'));
  }
  writeFileSync(join(time,'team.json'), JSON.stringify(dados));
  return { dir, time, pagina };
}

function instalar(p) {
  const { dir } = configurar(p);
  p.ok('conferir', dir);
  return p.ok('instalar', dir, '--aprovado');
}


// O servidor real é um processo separado. A leitura de uma linha confirma
// que a CLI só publicou a URL depois do listen, sem imprimir o token no log.
async function comPainel(p, dir, conferir) {
  const cli = spawn(process.execPath, [join(scripts, 'codex.mjs'), 'painel', dir], {
    cwd: p.raiz, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000,
  });
  const fim = once(cli, 'close');
  const linhas = createInterface({ input: cli.stdout });
  let erro = '';
  cli.stderr.on('data', chunk => erro += chunk);
  try {
    const { value } = await linhas[Symbol.asyncIterator]().next();
    assert.ok(value, erro || 'O painel não publicou a URL.');
    const resultado = JSON.parse(value);
    assert.equal(resultado.estado, 'listening');
    assert.equal(new URL(resultado.url).hostname, '127.0.0.1');
    await conferir(resultado);
  } finally {
    linhas.close();
    cli.kill('SIGTERM');
    await fim;
  }
}

test('painel do setup abre, acompanha as escolhas e retoma sem zerar o histórico', async t => {
  const p = projeto(t);
  const { dir, pagina } = p.preparar('setup');
  const historico = join(dir, 'historico.json');
  const resposta = join(dir, 'resposta.txt');
  writeFileSync(join(dir, 'rascunho.json'), JSON.stringify({ projeto: 'Fila Clara', agents: [] }));
  await comPainel(p, dir, async ({ url, modo }) => {
    assert.equal(modo, 'setup');
    const primeira = await fetch(url, { redirect: 'error' });
    assert.equal(primeira.status, 200);
    assert.match(await primeira.text(), /Fila Clara/);
    writeFileSync(resposta, 'Sim, começar');
    p.tela(dir, 'ler');
    const nova = await fetch(url, { method: 'HEAD' });
    assert.notEqual(nova.headers.get('x-bwt-version'), primeira.headers.get('x-bwt-version'));
  });
  const antes = ler(historico);
  writeFileSync(resposta, 'Escolha ainda não processada');
  await comPainel(p, dir, async ({ url }) => {
    assert.equal((await fetch(url)).status, 200);
    assert.equal(ler(historico), antes);
    assert.equal(ler(resposta), 'Escolha ainda não processada');
    assert.match(ler(pagina), /Sim, começar/);
  });
  assert.equal(p.git('status', '--porcelain'), '');
});

test('painel usa o modo da sessão e mantém o time instalado intacto', async t => {
  const p = projeto(t);
  instalar(p);
  const time = join(p.raiz, '.agents/team');
  const original = ler(join(time, 'team.html'));
  for (const modo of ['show', 'update', 'retro']) {
    const { dir } = p.preparar(modo);
    if (modo !== 'show') writeFileSync(join(dir, 'rascunho.json'), ler(join(time, 'team.json')));
    await comPainel(p, dir, async ({ url, modo: ativo }) => {
      assert.equal(ativo, modo);
      assert.match(await (await fetch(url)).text(), /Café Demo/);
    });
  }
  assert.equal(ler(join(time, 'team.html')), original);
  assert.equal(p.git('status', '--porcelain'), '');
});

test('porta negada preserva a página e distingue o bloqueio de um rascunho inválido', async t => {
  const p = projeto(t);
  const { dir, pagina } = p.preparar('setup');
  const rascunho = join(dir, 'rascunho.json');
  writeFileSync(rascunho, '{}');
  const invalido = p.cli('painel', dir);
  assert.equal(invalido.status, 1);
  assert.doesNotMatch(invalido.stderr, /panel-blocked/);
  assert.equal(existsSync(pagina), false);
  writeFileSync(rascunho, JSON.stringify({ projeto: 'Fila Clara', agents: [] }));
  // Simular a negativa de listen só no processo filho, sem mudar o sandbox.
  for (const codigo of ['EPERM', 'EACCES']) {
    const simular = `import { Server } from 'node:http';
      Server.prototype.listen = function () {
        queueMicrotask(() => this.emit('error', Object.assign(new Error('listen negado'), {code:'${codigo}'})));
        return this;
      };`;
    const r = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(simular),
      join(scripts, 'codex.mjs'), 'painel', dir], { cwd: p.raiz, encoding: 'utf8', timeout: 5000 });
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    const erro = JSON.parse(r.stderr);
    assert.equal(erro.estado, 'panel-blocked');
    assert.equal(erro.codigo, codigo);
    assert.equal(erro.pagina, pagina);
    assert.equal(erro.url, undefined);
    assert.match(ler(pagina), /Fila Clara/);
  }
  p.tela(dir, 'ler');
  assert.deepEqual(JSON.parse(ler(join(dir, 'historico.json'))).passos.map(x => x.id), ['abertura', 'ler']);
  assert.equal(p.git('status', '--porcelain'), '');
});

test('o painel distingue rascunho, pacote pronto e instalação verificada', t => {
  const p = projeto(t), { dir, pagina } = configurar(p);
  assert.match(ler(pagina), /rascunho, nada gravado/);
  assert.equal(p.ok('conferir', dir).estado, 'prepared');
  p.tela(dir, 'refazer');
  assert.match(ler(pagina), /pacote pronto, falta instalar/);
  assert.equal(p.passo(dir, 'gravado').status, 1);
  assert.equal(p.cli('instalar', dir).status, 1);
  assert.equal(existsSync(join(p.raiz,'.agents')), false);
  const salvo = p.ok('instalar', dir, '--aprovado');
  assert.equal(salvo.agentes, 3);
  assert.equal(salvo.carregamento, 'unverified');
  assert.equal(p.ok('verificar', dir).estado, 'installed');
  p.tela(dir, 'gravado');
  assert.match(ler(pagina), /gravado em .agents\/team/);
  assert.equal(p.git('status', '--porcelain'), '');
  writeFileSync(join(p.raiz,'.codex/agents/team_spec_writer.toml'), 'quebrado');
  assert.equal(p.cli('verificar', dir).status, 1);
  assert.equal(p.passo(dir, 'gravado').status, 1);
});

test('não instala uma cópia modificada após conferir, nem em outro checkout', t => {
  const p = projeto(t), { dir, time } = configurar(p);
  p.ok('conferir', dir);
  assert.equal(projeto(t).cli('instalar',dir,'--aprovado').status, 1);
  writeFileSync(join(time,'negocio.md'), 'outro');
  p.tela(dir,'refazer');
  assert.doesNotMatch(ler(join(dir,'setup.html')), /pacote pronto, falta instalar/);
  assert.equal(p.cli('instalar',dir,'--aprovado').status, 1);
  assert.equal(existsSync(join(p.raiz,'.agents')), false);
});

test('falha de gravação desfaz arquivos e restaura o exclude', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, t => {
  const p = projeto(t), alvo = join(p.raiz,'.codex/agents');
  mkdirSync(alvo, { recursive: true });
  const { dir, pagina } = configurar(p);
  const exclude = join(p.raiz,'.git/info/exclude'), antes = ler(exclude);
  p.ok('conferir',dir);
  chmodSync(alvo, 0o555);
  try { assert.match(p.cli('instalar',dir,'--aprovado').stderr, /EPERM|EACCES/); }
  finally { chmodSync(alvo, 0o755); }
  assert.equal(ler(exclude), antes);
  assert.equal(existsSync(join(p.raiz,'.agents')), false);
  assert.doesNotMatch(ler(pagina), /gravado em .agents\/team/);
  assert.equal(p.ok('instalar',dir,'--aprovado').estado, 'installed');
});

test('prévia do Show não escreve no time e não esconde um JSON antigo', t => {
  const p = projeto(t);
  instalar(p);
  const { dir, pagina } = p.preparar('show');
  const alvo = join(p.raiz,'.agents/team/team.html');
  writeFileSync(alvo,'original');
  assert.equal(p.cli('mostrar',dir).status, 1);
  const s = p.preparar('show');
  assert.equal(p.ok('mostrar',s.dir).estado, 'preview');
  assert.match(ler(s.pagina), /Café Demo/);
  assert.equal(ler(alvo),'original');
  assert.equal(existsSync(pagina),false);
  writeFileSync(join(p.raiz,'.agents/team/team.md'), '# mudou');
  assert.equal(p.cli('mostrar',p.preparar('show').dir).status,1);
});

test('o histórico não duplica a entrada e recusa redirecionamento por link', t => {
  const p = projeto(t);
  instalar(p);
  const entrada = join(p.raiz,'.git/entrada.md');
  writeFileSync(entrada, '## 2026-12-12 19:00 · docs/specs/cafe.md\n- fim: resumo\n');
  assert.equal(p.ok('anotar',entrada).estado,'recorded');
  assert.equal(p.ok('anotar',entrada).estado,'unchanged');
  assert.equal(p.ok('historico').texto,ler(entrada).trim());
  writeFileSync(entrada,ler(entrada) + '- depois do resumo: corrigido\n');
  assert.equal(p.cli('anotar',entrada).status,1);
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'corrected');
  assert.equal(p.ok('historico').texto,ler(entrada).trim());
  if (process.platform !== 'win32') {
    symlinkSync(temporaria(t), join(p.raiz,'.build-with-team'));
    assert.equal(p.cli('historico').status,1);
  }
});

test('a prévia só entrega a página escolhida e muda de versão sem mudar de URL', async t => {
  const dir = temporaria(t), arquivo = join(dir,'setup.html');
  const html = '<html><body>Etapa 1</body></html>';
  writeFileSync(arquivo,html);
  writeFileSync(join(dir,'rascunho.json'),'privado');
  assert.throws(() => criarPainel(join(dir,'rascunho.json')));
  const { servidor, rota } = criarPainel(arquivo);
  t.after(() => { servidor.close(); servidor.closeAllConnections(); });
  servidor.listen(0,'127.0.0.1');
  await once(servidor,'listening');
  const origem = 'http://127.0.0.1:' + servidor.address().port;
  const url = origem + rota;
  const primeira = await fetch(url);
  assert.equal(primeira.status,200);
  assert.match(await primeira.text(), /location\.reload\(\)/);
  assert.equal(ler(arquivo),html);
  assert.equal((await fetch(origem + '/setup.html')).status,404);
  assert.equal((await fetch(new URL('rascunho.json',url))).status,404);
  assert.equal((await fetch(url,{method:'POST'})).status,405);
  const versao = async () => (await fetch(url,{method:'HEAD'})).headers.get('x-bwt-version');
  const anterior = await versao();
  assert.ok(anterior);
  assert.equal(anterior,primeira.headers.get('x-bwt-version'));
  writeFileSync(arquivo,html.replace('1','2'));
  assert.notEqual(await versao(),anterior);
  assert.match(await (await fetch(url)).text(),/Etapa 2/);
  if (process.platform !== 'win32') {
    rmSync(arquivo);
    symlinkSync(join(dir,'rascunho.json'),arquivo);
    assert.equal((await fetch(url)).status,404);
  }
});

test('a prévia encerra sozinha sem páginas novas', { timeout: 2500 }, async t => {
  const arquivo = join(temporaria(t),'team.html');
  writeFileSync(arquivo,'<body>teste</body>');
  const { servidor } = criarPainel(arquivo,{inatividade:80});
  t.after(() => servidor.close());
  servidor.listen(0,'127.0.0.1');
  await once(servidor,'close');
  assert.equal(servidor.listening,false);
});


test('bloqueia regra de negócio diferente da aprovada já na conferência', t => {
  const p = projeto(t), { dir, time } = configurar(p);
  const md = join(time,'negocio.md');
  writeFileSync(md,ler(md).replace('Nenhuma ainda.', '1. Aceitar pagamento sem conferir.'));
  assert.match(p.cli('conferir',dir).stderr,/negocio\.md/);
  assert.equal(existsSync(join(dir,'preparado.json')),false);
});

test('Show permite rever e regravar o mesmo JSON só na cópia', t => {
  const p = projeto(t);
  instalar(p);
  const md = join(p.raiz,'.agents/team/team.md');
  writeFileSync(md,ler(md));
  const s = p.preparar('show'), copia = join(s.pacote,'.agents/team/team.json');
  assert.equal(p.cli('mostrar',s.dir).status,1);
  writeFileSync(copia,ler(copia));
  assert.equal(p.ok('mostrar',s.dir).estado,'preview');
  assert.equal(p.cli('mostrar',p.preparar('show').dir).status,1);
});

test('histórico combinado respeita a data do último Retro e não duplica entradas', t => {
  const p = projeto(t);
  instalar(p);
  mkdirSync(join(p.raiz,'.build-with-team'));
  const a = '## 2026-12-11 18:22 · a.md\n- fim: resumo';
  const b = '## 2026-12-12 08:02 · b.md\n- fim: resumo';
  const c = '## Retro 2026-12-12 09:05\n- aplicado: nenhum';
  writeFileSync(join(p.raiz,'.build-with-team/historico.md'),a + '\n\n' + b);
  writeFileSync(join(p.raiz,'.agents/team/historico.md'),a + '\n\n' + c);
  assert.equal(p.ok('historico').texto,[a,b,c].join('\n\n'));
});

const entrega = '## 2024-04-01 10:00 · docs/specs/cafe.md\n- fim: resumo';
const ajuste = entrega + '\n- depois do resumo: [2024-04-03 11:00] corrigir o preço → defeito que passou';
const recusa = '## Retro 2024-04-02 10:00\n- recusado: revisor-testes: trocar o modelo';
const proximaRetro = '## Retro 2024-04-04 10:00\n- aplicado: nenhum';

function duasFontes(t, oficial, local) {
  const p = projeto(t);
  instalar(p);
  const principal = join(p.raiz,'.agents/team/historico.md');
  const alternativo = join(p.raiz,'.build-with-team/historico.md');
  mkdirSync(join(p.raiz,'.build-with-team'),{recursive:true});
  writeFileSync(principal,oficial);
  writeFileSync(alternativo,local);
  const entrada = join(p.raiz,'.git/ajuste.md');
  writeFileSync(entrada,ajuste);
  return {p, principal, alternativo, entrada};
}

function prepararRetro(p, anterior) {
  const s = p.preparar('retro'), time = join(s.pacote,'.agents/team');
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(time,'team.json')));
  writeFileSync(join(time,'historico.md'),anterior + '\n\n' + proximaRetro);
  return s.dir;
}

test('Histórico: a correção posterior e a recusa chegam uma vez à Retro seguinte', t => {
  const {p,entrada} = duasFontes(t,recusa,entrega);
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'corrected');
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'unchanged');
  const anterior = ajuste + '\n\n' + recusa;
  assert.equal(p.ok('historico').texto,anterior);
  const dir = prepararRetro(p,anterior);
  p.ok('conferir',dir);
  p.ok('instalar',dir,'--aprovado');
  p.ok('verificar',dir);
  assert.equal(p.ok('historico').texto,anterior + '\n\n' + proximaRetro);
});

test('Histórico: corrigir cópias idênticas não deixa uma versão desatualizada', t => {
  const {p,principal,alternativo,entrada} = duasFontes(t,entrega,entrega);
  assert.equal(p.ok('historico').texto,entrega);
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'corrected');
  for (const arquivo of [principal,alternativo]) {
    assert.equal(ler(arquivo).trim().replaceAll('\r\n','\n'),ajuste,arquivo);
  }
  assert.equal(p.ok('historico').texto,ajuste);
});

for (const versao of [1, 2]) test(`Histórico v${versao}: corrige todas as repetições no mesmo arquivo`, t => {
  const p = projeto(t), time = join(p.raiz,'.agents/team');
  mkdirSync(time,{recursive:true});
  const moderno = versao === 2;
  writeFileSync(join(time,'team.md'), moderno ? '---\nschema_version: 2\n---\n' : '# Time\n');
  const arquivo = join(time,moderno ? 'history.md' : 'historico.md');
  const entrada = join(p.raiz,'.git/ajuste.md');
  writeFileSync(entrada,ajuste);
  const corrigir = () => moderno ? p.ok('record',entrada,'--correct').status : p.ok('anotar',entrada,'--corrigir').estado;
  const lerHistorico = () => moderno ? p.ok('history').text : p.ok('historico').texto;
  writeFileSync(arquivo,[entrega,recusa,entrega].join('\n\n') + '\n');
  assert.equal(lerHistorico(),entrega + '\n\n' + recusa);
  assert.equal(corrigir(),'corrected');
  assert.equal(ler(arquivo),[ajuste,recusa,ajuste].join('\n\n') + '\n');
  assert.equal(lerHistorico(),ajuste + '\n\n' + recusa);
  assert.equal(corrigir(),'unchanged');
});

test('Histórico: espaços finais no título não impedem correção nem criam outra entrada', t => {
  const original = entrega.replace('\n','  \n'), novo = ajuste.replace('\n','  \n');
  const {p,principal,entrada} = duasFontes(t,original,recusa);
  writeFileSync(entrada,novo);
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'corrected');
  assert.equal(p.ok('anotar',entrada).estado,'unchanged');
  assert.equal(ler(principal),novo);
});

test('Histórico: cópias com LF e CRLF contam uma vez e mantêm suas quebras de linha', t => {
  const crlf = texto => texto.replaceAll('\n','\r\n');
  const {p,principal,alternativo,entrada} = duasFontes(t,entrega,crlf(entrega));
  assert.equal(p.ok('historico').texto,entrega);
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'corrected');
  assert.equal(ler(principal),ajuste);
  assert.equal(ler(alternativo),crlf(ajuste));
  assert.equal(p.ok('historico').texto,ajuste);
  writeFileSync(entrada,crlf(ajuste));
  assert.equal(p.ok('anotar',entrada,'--corrigir').estado,'unchanged');
});

test('Histórico: expõe conteúdo divergente sem escolher uma versão em silêncio', t => {
  const {p,principal,alternativo} = duasFontes(t,entrega,ajuste);
  const leitura = p.cli('historico');
  assert.equal(ler(principal),entrega);
  assert.equal(ler(alternativo),ajuste);
  const diagnostico = leitura.status === 0 ? JSON.parse(leitura.stdout).estado : leitura.stderr;
  assert.match(diagnostico ?? '',/diverg|conflit|conflict/i,'o leitor deve sinalizar o conflito entre as fontes');
});

test('Histórico: uma correção não pode sobrescrever cópias em conflito', t => {
  const outra = entrega + '\n- depois do resumo: ajustar o título → pedido novo';
  const {p,principal,alternativo,entrada} = duasFontes(t,entrega,outra);
  const r = p.cli('anotar',entrada,'--corrigir');
  assert.deepEqual({status:r.status,principal:ler(principal),alternativo:ler(alternativo)},
    {status:1,principal:entrega,alternativo:outra});
  assert.match(r.stderr,/diverg|conflit|conflict/i);
});

test('Histórico: a Retro não pode consolidar uma versão que omite uma recusa divergente', t => {
  const semRecusa = '## Retro 2024-04-02 10:00\n- aplicado: nenhum';
  const {p,principal,alternativo} = duasFontes(t,semRecusa,recusa);
  const r = p.cli('conferir',prepararRetro(p,semRecusa));
  assert.equal(ler(principal),semRecusa);
  assert.equal(ler(alternativo),recusa);
  assert.equal(r.status,1,'a conferência deveria barrar a consolidação');
  assert.match(r.stderr,/diverg|conflit|conflict/i);
});

test('Histórico: se a segunda cópia falhar, restaura a primeira', t => {
  const {p,principal,alternativo,entrada} = duasFontes(t,entrega,entrega);
  const injetor = join(p.raiz,'.git/falha.mjs');
  writeFileSync(injetor,[
    "import fs from 'node:fs';",
    "import { syncBuiltinESMExports } from 'node:module';",
    "const alvo = fs.realpathSync(" + JSON.stringify(alternativo) + ");",
    "const gravar = fs.writeFileSync;",
    "fs.writeFileSync = (nome,...args) => {",
    "  if (nome.startsWith(alvo+'.') && nome.endsWith('.tmp')) throw new Error('segunda cópia bloqueada');",
    "  gravar(nome,...args);",
    "}; syncBuiltinESMExports();",
  ].join('\n'));
  const r = spawnSync(process.execPath,['--import',injetor,join(scripts,'codex.mjs'),'anotar',entrada,'--corrigir'],
    {cwd:p.raiz,encoding:'utf8'});
  assert.equal(r.status,1);
  assert.match(r.stderr,/segunda cópia bloqueada/);
  assert.equal(ler(principal),entrega);
  assert.equal(ler(alternativo),entrega);
  assert.equal(p.ok('historico').texto,entrega);
});

test('Histórico: preserva a edição externa e restaura as demais cópias após falha de limpeza', t => {
  const {p,principal,alternativo,entrada} = duasFontes(t,entrega,entrega);
  const injetor = join(p.raiz,'.git/editar.mjs');
  writeFileSync(injetor,[
    "import fs from 'node:fs';",
    "import { syncBuiltinESMExports } from 'node:module';",
    "const alvo = fs.realpathSync(" + JSON.stringify(alternativo) + ");",
    "const remover = fs.unlinkSync;",
    "fs.unlinkSync = nome => {",
    "  if (!nome.startsWith(alvo+'.') || !nome.endsWith('.tmp')) return remover(nome);",
    "  remover(nome);",
    "  fs.appendFileSync(alvo,'\\n- edição externa');",
    "  throw new Error('interrupção na limpeza');",
    "}; syncBuiltinESMExports();",
  ].join('\n'));
  const r = spawnSync(process.execPath,['--import',injetor,join(scripts,'codex.mjs'),'anotar',entrada,'--corrigir'],
    {cwd:p.raiz,encoding:'utf8'});
  assert.equal(r.status,1);
  assert.equal(ler(alternativo),ajuste + '\n- edição externa');
  assert.equal(ler(principal),entrega);
  assert.match(r.stderr,/interrupção na limpeza/);
  assert.match(r.stderr,/Check history rollback: .*\.build-with-team\/historico\.md/);
});

test('verificar exige comprovante da instalação desta sessão, mesmo sem mudanças', t => {
  const p = projeto(t);
  instalar(p);
  const s = p.preparar('update');
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(s.pacote,'.agents/team/team.json')));
  p.ok('conferir',s.dir);
  assert.equal(p.cli('verificar',s.dir).status,1);
  p.ok('instalar',s.dir,'--aprovado');
  assert.equal(p.ok('verificar',s.dir).estado,'installed');
  assert.equal(p.ok('instalar',s.dir,'--aprovado').estado,'installed');
});

test('uma falha no update restaura o papel e a validade do JSON anterior', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, t => {
  const p = projeto(t);
  instalar(p);
  const s = p.preparar('update'), alvo = join(p.raiz,'.codex/agents');
  const md = join(s.pacote,'.agents/team/spec-writer.md'), json = join(s.pacote,'.agents/team/team.json');
  const toml = join(s.pacote,'.codex/agents/team_spec_writer.toml');
  const original = ler(md), novo = original + '\n';
  writeFileSync(md,novo);
  writeFileSync(toml,ler(toml).replace(original,novo).replace('Café Demo','Pedidos'));
  writeFileSync(json,ler(json));
  writeFileSync(join(s.dir,'rascunho.json'),ler(json));
  p.ok('conferir',s.dir);
  chmodSync(alvo, 0o555);
  try { assert.match(p.cli('instalar',s.dir,'--aprovado').stderr,/EPERM|EACCES/); }
  finally { chmodSync(alvo, 0o755); }
  assert.equal(ler(join(p.raiz,'.agents/team/spec-writer.md')),original);
  assert.equal(p.ok('mostrar',p.preparar('show').dir).estado,'preview');
});

test('o registro alternativo sobrevive a outra sessão e ao próximo Retro', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, t => {
  const p = projeto(t);
  instalar(p);
  const time = join(p.raiz,'.agents/team'), entrada = join(p.raiz,'.git/entrada.md');
  const feature = '## 2026-12-12 10:12 · docs/specs/cafe.md\n- fim: resumo';
  const retro = '## Retro 2026-12-12 11:00\n- aplicado: regras';
  writeFileSync(entrada,feature);
  chmodSync(time,0o555);
  try {
    assert.match(p.ok('anotar',entrada).path,/\.build-with-team\/historico\.md$/);
    assert.equal(p.ok('anotar',entrada).estado,'unchanged');
  } finally { chmodSync(time,0o755); }
  const s = p.preparar('retro'), equipe = join(s.pacote,'.agents/team');
  assert.equal(s.historico.length,1);
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(equipe,'team.json')));
  writeFileSync(join(equipe,'historico.md'),retro);
  assert.match(p.cli('conferir',s.dir).stderr,/previous history/);
  const mesclado = p.ok('historico').texto + '\n\n' + retro;
  writeFileSync(join(equipe,'historico.md'),mesclado);
  p.ok('conferir',s.dir);
  p.ok('instalar',s.dir,'--aprovado');
  assert.equal(p.ok('historico').texto,mesclado);
  assert.equal(p.git('status','--porcelain'),'');
});

test('uma edição no projeto invalida o plano e preserva o trabalho novo', t => {
  const p = projeto(t);
  instalar(p);
  const s = p.preparar('update');
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(s.pacote,'.agents/team/team.json')));
  p.ok('conferir',s.dir);
  const negocio = join(p.raiz,'.agents/team/negocio.md');
  const mudanca = ler(negocio) + '\nEdição do usuário\n';
  writeFileSync(negocio,mudanca);
  assert.match(p.cli('instalar',s.dir,'--aprovado').stderr,/Team changed/);
  assert.equal(ler(negocio),mudanca);
});

test('remover exige aprovação própria e a reversão preserva o modo do arquivo', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, t => {
  const p = projeto(t);
  instalar(p);
  const rel = '.codex/agents/team_antigo.toml', arquivo = join(p.raiz,rel);
  const pasta = join(p.raiz,'.claude/agents'), outro = '.claude/agents/team-antigo.md';
  mkdirSync(pasta,{recursive:true});
  writeFileSync(arquivo,'antigo');
  chmodSync(arquivo,0o644);
  writeFileSync(join(p.raiz,outro),'anterior');
  const s = p.preparar('update');
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(s.pacote,'.agents/team/team.json')));
  rmSync(join(s.pacote,rel));
  rmSync(join(s.pacote,outro));
  assert.deepEqual(p.ok('conferir',s.dir).remover,[rel,outro]);
  assert.match(p.cli('instalar',s.dir,'--aprovado').stderr,/removals/);
  chmodSync(pasta,0o555);
  try { assert.match(p.cli('instalar',s.dir,'--aprovado','--remover').stderr,/EPERM|EACCES/); }
  finally { chmodSync(pasta,0o755); }
  assert.equal(ler(arquivo),'antigo');
  assert.equal(statSync(arquivo).mode & 0o777,0o644);
  p.ok('instalar',s.dir,'--aprovado','--remover');
  assert.equal(existsSync(arquivo),false);
  assert.equal(existsSync(join(p.raiz,outro)),false);
});

test('um time versionado mantém seu histórico visível e não recebe exclusão indevida', t => {
  const p = projeto(t), { dir } = configurar(p);
  const pasta = join(p.raiz,'.agents/team');
  mkdirSync(pasta,{recursive:true});
  writeFileSync(join(pasta,'LEIA-ME.md'),'arquivo do usuário');
  p.git('add','--','.agents/team/LEIA-ME.md');
  assert.ok(!p.ok('conferir',dir).adicionaAoExclude.includes('.agents/team/'));
  p.ok('instalar',dir,'--aprovado');
  assert.match(p.git('ls-files','--others','--exclude-standard','--','.agents/team/'),/team\.md/);
  assert.equal(ler(join(pasta,'LEIA-ME.md')),'arquivo do usuário');
});

// O modelo prepararia o pedido. Aqui controlamos esse passo e exercitamos o instalador dos dois clientes.
const timeMisto = '.agents/team', manifesto = timeMisto + '/team.md', jsonTime = timeMisto + '/team.json';
const paginaTime = timeMisto + '/team.html';
const agentesMistos = ['spec-writer', 'revisor-codigo', 'revisor-testes', 'lente-ux'];
const claudeDe = id => '.claude/agents/team-' + id + '.md';
const codexDe = id => '.codex/agents/team_' + id.replaceAll('-', '_') + '.toml';

function equipeMista(t) {
  const p = projeto(t), s = p.preparar('setup');
  for (const pasta of [timeMisto, '.claude/agents', '.codex/agents']) mkdirSync(join(s.pacote,pasta), {recursive:true});
  const gravar = (rel, texto) => writeFileSync(join(s.pacote,rel),texto);
  const regra = 'Não arredondar o total por item (historico.md, 2026-01-02 10:00).';
  const checa = 'Mostrar o total mesmo sem desconto.';
  const dados = {
    projeto:'Loja', ferramentas:['claude','codex'],
    builder:{modelos:{claude:'opus · medium',codex:'gpt-6.2-sol · max'}, exigido:true,
      base:'main', validar:['npm test'], sempre_parar:['migrations'], allowlist:false},
    agents:[],
  };
  const cab = ['---','base: main','ferramentas: [claude, codex]','validar: ["npm test"]',
    'sempre-parar: [migrations]','builder: { claude: opus/medium, codex: "gpt-6.2-sol/max", exigido: true }','papeis:'];
  for (const id of agentesMistos) {
    const revisor = id === 'revisor-codigo', lente = id === 'lente-ux';
    let agente = ler(join(moldes,'team-'+id+'.md'));
    if (revisor) {
      agente = substituirLiteral(agente, '## Regras deste projeto\n', '## Regras deste projeto\n- '+regra+'\n');
      agente = agente.replace(/## Skills\nNenhuma\. .*/, '## Skills\n- revisar-precos');
      assert.match(agente, /^- revisar-precos$/m);
    }
    if (lente) agente = substituirLiteral(agente, '## Checa\n', '## Checa\n- '+checa+'\n');
    const papel = agente.replace(/^---\n[\s\S]*?\n---\n/, '');
    const modelo = agente.match(/^model: (.+)$/m)[1], esforco = agente.match(/^effort: (.+)$/m)[1];
    const codex = revisor ? 'high' : 'max';
    const modelos = {claude:modelo+' · '+esforco, codex:'gpt-6.2-sol · '+codex};
    const tipo = lente ? 'lente' : id === 'spec-writer' ? 'produz' : 'revisa';
    if (lente) cab.push('lentes:', '  ux:', '    quando: ["src/web/**"]',
      '    claude: '+modelo+'/'+esforco, '    codex: "gpt-6.2-sol/'+codex+'"');
    else cab.push('  '+id+': { claude: '+modelo+'/'+esforco+', codex: "gpt-6.2-sol/'+codex+'" }');
    dados.agents.push({
      id, tipo, titulo:id, sub:id, modelos, faz:'Confere pedidos.', cuida:['Pedidos'], responde:'Resumo',
      regras: revisor ? [regra] : [], skills: revisor ? [{nome:'revisar-precos'}] : [],
      ...(lente && {quando:'src/web/**', checa:[checa]}),
    });
    gravar(timeMisto+'/'+id+'.md',papel);
    gravar(claudeDe(id),agente);
    gravar(codexDe(id),['name = "team_'+id.replaceAll('-','_')+'"','description = "Loja"','model = "gpt-6.2-sol"',
      'model_reasoning_effort = "'+codex+'"',"developer_instructions = '''",papel,"'''"].join('\n'));
  }
  gravar(manifesto,[...cab,'---',''].join('\n'));
  const negocio = {produto:'Loja',regras:['Estorno manual.'],fora_do_escopo:[]};
  gravar(timeMisto+'/negocio.md',gerarNegocio({...dados,negocio}));
  gravar(jsonTime,JSON.stringify(dados));
  writeFileSync(join(s.dir,'rascunho.json'),JSON.stringify({...dados,negocio}));
  p.ok('conferir',s.dir);
  p.ok('instalar',s.dir,'--aprovado');
  writeFileSync(join(p.raiz,timeMisto,'historico.md'),'## Retro 2026-01-02 10:00\n- aplicado: revisor-codigo: '+regra+'\n');
  writeFileSync(join(p.raiz,'.claude/settings.local.json'),'{"permissions":{"allow":["Bash(npm test)"],"deny":["Bash(npm publish)"]}}');
  return p;
}

function fotoMista(raiz) {
  const arquivos = ['.git/info/exclude','.claude/settings.local.json'];
  for (const dir of [timeMisto,'.claude/agents','.codex/agents'])
    for (const nome of readdirSync(join(raiz,dir))) arquivos.push(dir+'/'+nome);
  return Object.fromEntries(arquivos.map(rel => [rel,ler(join(raiz,rel))]));
}

function conferirUpdate(p, s, esperados, gravar) {
  const plano = p.ok('conferir',s.dir);
  assert.deepEqual(plano.gravar.sort(),gravar.sort());
  assert.deepEqual(plano.remover,[]);
  assert.equal(plano.permissoes,undefined);
  p.ok('instalar',s.dir,'--aprovado');
  assert.equal(p.ok('verificar',s.dir).estado,'installed');
  const obtidos = fotoMista(p.raiz);
  assert.deepEqual(Object.keys(obtidos).sort(),Object.keys(esperados).sort());
  for (const rel of Object.keys(esperados)) {
    if (rel !== paginaTime || !gravar.includes(rel)) assert.equal(obtidos[rel],esperados[rel],rel);
  }
  const painel = JSON.parse(obtidos[paginaTime].match(/id="dados">(.+?)<\/script>/)[1]);
  assert.deepEqual(painel,montarModelo(JSON.parse(esperados[jsonTime]),painel.gerado));
}

for (const cliente of ['claude','codex']) test('Update misto: só o esforço do revisor no '+cliente+' e repetição sem escrita', t => {
  const p = equipeMista(t), antes = fotoMista(p.raiz), s = p.preparar('update');
  const id = 'revisor-codigo', noClaude = cliente === 'claude';
  const adaptador = noClaude ? claudeDe(id) : codexDe(id);
  const modelo = noClaude ? 'sonnet' : 'gpt-6.2-sol';
  const campo = noClaude ? 'effort: high' : 'model_reasoning_effort = "high"';
  for (const [rel,trecho] of [[manifesto,modelo+'/high'],[adaptador,campo],[jsonTime,modelo+' · high']]) {
    const arquivo = join(s.pacote,rel);
    writeFileSync(arquivo,substituirLiteral(ler(arquivo),trecho,trecho.replace('high','max')));
  }
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(s.pacote,jsonTime)));
  // A expectativa parte do instalado, independentemente do pacote e do rascunho.
  const dados = JSON.parse(antes[jsonTime]);
  dados.agents.find(a => a.id === id).modelos[cliente] = modelo+' · max';
  const esperado = {...antes, [jsonTime]:JSON.stringify(dados),
    [manifesto]:antes[manifesto].replace(modelo+'/high',modelo+'/max'),
    [adaptador]:antes[adaptador].replace(campo,campo.replace('high','max'))};
  conferirUpdate(p,s,esperado,[manifesto,jsonTime,adaptador,paginaTime]);
  const instalado = fotoMista(p.raiz), repeticao = p.preparar('update');
  writeFileSync(join(repeticao.dir,'rascunho.json'),ler(join(repeticao.pacote,jsonTime)));
  conferirUpdate(p,repeticao,instalado,[]);
});

test('Update v9: atualizar a base preserva as partes personalizadas dos dois clientes', t => {
  const p = equipeMista(t), atual = fotoMista(p.raiz);
  const v9 = ler(fileURLToPath(new URL('./pilot/molde-v9.md', import.meta.url)));
  const vigente = ler(join(scripts,'../references/roles.md'));
  const papeis = agentesMistos.flatMap(id => [timeMisto+'/'+id+'.md',claudeDe(id),codexDe(id)]);
  function trocar(raiz,de,para) {
    for (const rel of papeis) {
      const arquivo = join(raiz,rel);
      writeFileSync(arquivo,trocarBase(ler(arquivo),de,para));
    }
    const arquivoJson = join(raiz,jsonTime);
    writeFileSync(arquivoJson,ler(arquivoJson));
  }
  trocar(p.raiz,vigente,v9);
  const s = p.preparar('update');
  trocar(s.pacote,v9,vigente);
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(s.pacote,jsonTime)));
  conferirUpdate(p,s,atual,[...papeis,jsonTime]);
});

test('trocar só o idioma preserva o negócio já aprovado em português', t => {
  const p = projeto(t);
  instalar(p);
  const s = p.preparar('update'), time = join(s.pacote,'.agents/team');
  const original = ler(join(time,'negocio.md'));
  const dados = JSON.parse(ler(join(time,'team.json')));
  dados.idioma = 'en';
  for (const a of dados.agents) a.fala = 'I review.';
  writeFileSync(join(time,'team.md'),ler(join(time,'team.md')).replace('ferramentas:', 'idioma: en\nferramentas:'));
  writeFileSync(join(time,'team.json'),JSON.stringify(dados));
  const negocio = { produto: 'Café Demo', regras: [], fora_do_escopo: [] };
  writeFileSync(join(s.dir,'rascunho.json'),JSON.stringify({ ...dados, negocio }));
  p.ok('conferir',s.dir);
  p.ok('instalar',s.dir,'--aprovado');
  assert.equal(ler(join(p.raiz,'.agents/team/negocio.md')),original);
});

// Interromper o Setup depois de publicar team.md, durante a limpeza do temporário.
// A falha só existe no processo do instalador do projeto descartável.
for (const evento of ['edição posterior','temporário pendente']) {
  test('Recuperação: manter exclusões e informar a pendência com ' + evento, t => {
    const p = projeto(t), {dir,time} = configurar(p);
    const rel = '.agents/team/team.md', pasta = join(p.raiz,'.agents/team');
    const original = ler(join(time,'team.md'));
    const plano = p.ok('conferir',dir);
    assert.ok(plano.gravar.includes('info/exclude') && plano.gravar.includes(rel));
    const editar = evento === 'edição posterior';
    const injetor = join(dir,'interromper.mjs');
    writeFileSync(injetor,[
      "import fs from 'node:fs';",
      "import { syncBuiltinESMExports } from 'node:module';",
      "import { resolve } from 'node:path';",
      "const alvo = resolve(fs.realpathSync('.'),'.agents/team/team.md');",
      "const remover = fs.unlinkSync;",
      "fs.unlinkSync = nome => {",
      "  if (!nome.startsWith(alvo+'.') || !nome.endsWith('.tmp')) return remover(nome);",
      editar ? "  remover(nome); fs.appendFileSync(alvo,'edição posterior'); fs.chmodSync(alvo,0o640);" : '',
      "  throw new Error('interrupção simulada');",
      "}; syncBuiltinESMExports();",
    ].join('\n'));
    const r = spawnSync(process.execPath,['--import',injetor,join(scripts,'codex.mjs'),'instalar',dir,'--aprovado'],
      {cwd:p.raiz,encoding:'utf8'});
    assert.equal(r.status,1);
    assert.match(r.stderr,/interrupção simulada/);
    assert.equal(existsSync(join(dir,'instalado.json')),false);
    const arquivo = editar ? 'team.md' : readdirSync(pasta).find(f => /^team\.md\..+\.tmp$/.test(f));
    assert.ok(arquivo,'a simulação deve deixar um arquivo pendente');
    assert.equal(ler(join(pasta,arquivo)),original + (editar ? 'edição posterior' : ''));
    if (editar && process.platform !== 'win32') assert.equal(statSync(join(pasta,arquivo)).mode & 0o777,0o640);
    const visiveis = p.git('ls-files','--others','--exclude-standard','--','.agents/team/');
    const exclusoes = ler(join(p.raiz,'.git/info/exclude'));
    assert.deepEqual({
      visiveis,
      protecaoMantida:exclusoes.includes('.agents/team/'),
      arquivoInformado:r.stderr.includes('.agents/team/'+arquivo),
      exclusaoPendente:r.stderr.includes('info/exclude'),
    },{visiveis:'',protecaoMantida:true,arquivoInformado:true,exclusaoPendente:true});
  });
}

// Intercalar uma alteração ou falha em um ponto determinístico do processo de teste.
for (const evento of ['edicao','limpeza']) {
  test('protege o exclude em caso de ' + (evento === 'edicao' ? 'edição durante a escrita' : 'falha ao limpar o temporário'), t => {
    const p = projeto(t), { dir } = configurar(p);
    p.ok('conferir',dir);
    const arquivo = join(p.raiz,'.git/info/exclude'), antes = ler(arquivo);
    const injetor = join(dir,'injetor.mjs');
    writeFileSync(injetor,[
      "import fs from 'node:fs';",
      "import { syncBuiltinESMExports } from 'node:module';",
      "const alvo = fs.realpathSync(" + JSON.stringify(arquivo) + ");",
      "const evento = " + JSON.stringify(evento) + ";",
      "const { writeFileSync, unlinkSync } = fs;",
      "let ativo = true;",
      "fs.writeFileSync = (nome,...args) => {",
      "  writeFileSync(nome,...args);",
      "  if (ativo && evento === 'edicao' && nome.startsWith(alvo+'.')) {",
      "    ativo = false; writeFileSync(alvo,'mudou durante a escrita');",
      "  }",
      "};",
      "fs.unlinkSync = nome => {",
      "  if (ativo && evento === 'limpeza' && nome.startsWith(alvo+'.') && nome.endsWith('.tmp')) {",
      "    ativo = false; throw new Error('falha de limpeza');",
      "  }",
      "  unlinkSync(nome);",
      "};",
      "syncBuiltinESMExports();",
    ].join('\n'));
    const r = spawnSync(process.execPath,['--import',injetor,join(scripts,'codex.mjs'),'instalar',dir,'--aprovado'],{cwd:p.raiz,encoding:'utf8'});
    assert.equal(r.status,1);
    assert.match(r.stderr,evento === 'edicao' ? /File changed/ : /falha de limpeza/);
    assert.equal(ler(arquivo),evento === 'edicao' ? 'mudou durante a escrita' : antes);
    assert.equal(existsSync(join(dir,'instalado.json')),false);
  });
}

test('a gravação direta recusa datas inválidas e futuras sem tocar nos arquivos', t => {
  const p = projeto(t);
  instalar(p);
  const entrada = join(p.raiz,'.git/entrada.md');
  const time = join(p.raiz,'.agents/team/historico.md');
  const antes = '## 2024-02-29 09:15 · docs/specs/cafe.md\n- fim: resumo\n';
  writeFileSync(time,antes);
  for (const data of ['2999-12-12 22:58', '2023-02-29 10:01', '2024-04-31 10:00', '2024-01-01 24:00', '2024-01-01 10:60']) {
    for (const titulo of ['## Retro ' + data, '## ' + data + ' · docs/specs/outra.md']) {
      writeFileSync(entrada,titulo + '\n- exemplo\n');
      assert.equal(p.cli('anotar',entrada).status,1,titulo);
      assert.equal(ler(time),antes);
      assert.equal(existsSync(join(p.raiz,'.build-with-team/historico.md')),false);
    }
  }
});

test('o pacote da retro exige uma única entrada nova, válida e sem alterar o histórico anterior', t => {
  const p = projeto(t);
  instalar(p);
  const antes = '## 2024-02-29 09:15 · docs/specs/cafe.md\n- fim: resumo';
  const arquivo = join(p.raiz,'.agents/team/historico.md');
  writeFileSync(arquivo,antes);
  const s = p.preparar('retro'), equipe = join(s.pacote,'.agents/team');
  writeFileSync(join(s.dir,'rascunho.json'),ler(join(equipe,'team.json')));
  for (const extra of ['## Retro 2999-12-12 22:58', '## Retro 2024-02-30 19:00',
    '## Retro 2024-04-01', '## Retro 2024-04-01 12:00\n## Retro 2024-05-02 12:00',
    'alteração inesperada\n## Retro 2024-04-01 12:00']) {
    writeFileSync(join(equipe,'historico.md'),antes + '\n\n' + extra + '\n- aplicado: exemplo\n');
    assert.equal(p.cli('conferir',s.dir).status,1,extra);
    assert.equal(existsSync(join(s.dir,'preparado.json')),false);
    assert.equal(ler(arquivo),antes);
  }
});

test('o gerador usa a hora local, mantém o período e não aceita um cabeçalho escrito à mão', async () => {
  const { gerarEntrada, validarEntrada } = await import('../skills/build-with-team/scripts/history.mjs');
  const agora = new Date(2026,11,12,22,40,59);
  const periodo = '- período: desde 2026-12-01 00:00';
  const retro = gerarEntrada('retro',undefined,periodo,agora);
  assert.equal(retro,'## Retro 2026-12-12 22:40\n' + periodo);
  assert.equal(gerarEntrada('build','docs/specs/cafe.md','- fim: resumo',agora),
    '## 2026-12-12 22:40 · docs/specs/cafe.md\n- fim: resumo');
  assert.doesNotThrow(() => validarEntrada(retro,agora));
  assert.throws(() => validarEntrada(retro.replace('22:40','22:41'),agora),/future/);
  assert.throws(() => gerarEntrada('retro',undefined,'## Retro 2026-12-12 22:58\n' + periodo,agora));
  assert.throws(() => gerarEntrada('build','docs/specs/a.md\n## Retro 2999-01-01 00:00','- fim: resumo',agora));
  assert.throws(() => gerarEntrada('retro',undefined,'',agora));
});

test('corrigir preserva a data do registro mesmo em outro fuso e recusa entradas extras', t => {
  const p = projeto(t);
  instalar(p);
  const entrada = join(p.raiz,'.git/entrada.md'), hist = join(p.raiz,'.agents/team/historico.md');
  const titulo = '## 2024-03-10 02:30 · docs/specs/cafe.md';
  const revisar = () => spawnSync(process.execPath,[join(scripts,'codex.mjs'),'anotar',entrada,'--corrigir'],{
    cwd: p.raiz, env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8',
  });
  writeFileSync(hist,titulo + '\n- fim: resumo\n');
  const ajuste = titulo + '\n- fim: resumo com ressalvas\n';
  writeFileSync(entrada,ajuste);
  assert.equal(revisar().status,0);
  assert.equal(ler(hist),ajuste);
  writeFileSync(entrada,ajuste + '## Retro 2999-12-31 23:30\n- aplicado: alteração\n');
  assert.equal(revisar().status,1);
  writeFileSync(entrada,ajuste.replace('02:30','03:30'));
  assert.equal(revisar().status,1);
  assert.equal(ler(hist),ajuste);
});

test('o CLI gera o mesmo formato para Claude e Codex sem executar texto do histórico', t => {
  const p = projeto(t);
  instalar(p);
  const corpo = '- fim: resumo\n- arquivos: `exemplo`, $(echo teste)';
  const gerar = (args,input) => spawnSync(process.execPath,[join(scripts,'history.mjs'), ...args],{
    cwd: p.raiz, input, encoding: 'utf8',
  });
  const build = gerar(['build','docs/specs/cafe.md'],corpo);
  assert.equal(build.status,0,build.stderr);
  assert.match(build.stdout,/^## \d{4}-\d\d-\d\d \d\d:\d\d · docs\/specs\/cafe.md\n/);
  assert.ok(build.stdout.endsWith(corpo + '\n'));
  const entrada = join(p.raiz,'.git/entrada.md');
  writeFileSync(entrada,build.stdout);
  assert.equal(p.ok('anotar',entrada).estado,'recorded');
  assert.equal(p.ok('anotar',entrada).estado,'unchanged');
  assert.equal(p.ok('historico').texto,build.stdout.trim());
  const falha = gerar(['retro'],'## Retro 2999-01-01 10:23\n- aplicado: teste');
  assert.equal(falha.status,1);
  assert.equal(falha.stdout,'');
});

function claude(t, allowlist = true) {
  const p = projeto(t);
  const { dir, pacote } = p.preparar('setup');
  const time = join(pacote,'.agents/team'), agentes = join(pacote,'.claude/agents');
  mkdirSync(time,{recursive:true});
  mkdirSync(agentes,{recursive:true});
  const ids = ['spec-writer','revisor-codigo','revisor-testes'];
  const modelos = { claude: 'sonnet · high' };
  const dados = { projeto: 'Café Demo', ferramentas: ['claude'],
    builder: { modelos, exigido: false, base: 'main', validar: ['npm test'], sempre_parar: [], allowlist },
    agents: ids.map((id,i) => ({id,tipo:i?'revisa':'produz',titulo:id,sub:id,modelos,faz:'Confere.',
      cuida:['Pedidos'],skills:[],regras:[],responde:'Resumo'})) };
  const negocio = { produto:'Café Demo', regras:[], fora_do_escopo:[] };
  writeFileSync(join(dir,'rascunho.json'),JSON.stringify({...dados,negocio}));
  writeFileSync(join(time,'team.md'),'---\nferramentas: [claude]\n---\n');
  writeFileSync(join(time,'negocio.md'),[
    '<!-- build-with-team · negocio · molde v1 -->','# O negócio do Café Demo',
    '## O que é e para quem','Café Demo','## Regras que nunca mudam','Nenhuma ainda.',
    '## Fora do escopo','Nenhuma ainda.','',
  ].join('\n'));
  for (const id of ids) {
    const arquivo = 'team-'+id+'.md';
    const completo = ler(join(moldes,arquivo));
    writeFileSync(join(time,id+'.md'),completo.split('\n---\n').slice(1).join('\n---\n'));
    writeFileSync(join(agentes,arquivo),completo);
  }
  writeFileSync(join(time,'team.json'),JSON.stringify(dados));
  return {p,dir,solicitar:lista=>writeFileSync(join(dir,'permissoes.json'),JSON.stringify(lista)),
    ajustes:join(p.raiz,'.claude/settings.local.json')};
}

test('Claude instala apenas o time quando não há consentimento para permissões', t => {
  const {p,dir,ajustes} = claude(t,false);
  const plano=p.ok('conferir',dir);
  assert.equal(plano.permissoes,undefined);
  assert.ok(!existsSync(ajustes));
  p.ok('instalar',dir,'--aprovado');
  assert.equal(p.ok('verificar',dir).agentes,3);
  assert.ok(!existsSync(ajustes));
  assert.ok(!existsSync(join(p.raiz,'.codex')));
});

test('Claude separa as permissões, guarda backup e preserva as demais configurações', t => {
  const {p,dir,solicitar,ajustes} = claude(t);
  mkdirSync(join(p.raiz,'.claude'));
  const antes = { idioma:'pt', permissions:{allow:['Bash(git status)'],deny:['Bash(git push)']} };
  writeFileSync(ajustes,JSON.stringify(antes));
  solicitar(['npm test','git status','npm test']);
  assert.deepEqual(p.ok('conferir',dir).permissoes,['Bash(npm test)']);
  assert.notEqual(p.cli('instalar',dir,'--aprovado').status,0);
  assert.deepEqual(JSON.parse(ler(ajustes)),antes);
  assert.ok(!existsSync(join(p.raiz,'.agents/team')));
  const r=p.ok('instalar',dir,'--aprovado','--permissoes');
  assert.equal(p.ok('verificar',dir).estado,'installed');
  assert.deepEqual(JSON.parse(ler(join(r.backup,'.claude/settings.local.json'))),antes);
  for (const sufixo of ['.demo.tmp','.demo.tmp.original']) {
    const arquivo='.claude/settings.local.json'+sufixo;
    assert.equal(p.git('check-ignore','--',arquivo),arquivo);
  }
  assert.deepEqual(JSON.parse(ler(ajustes)),{idioma:'pt',permissions:{allow:['Bash(git status)','Bash(npm test)'],deny:['Bash(git push)']}});
  assert.equal(p.git('status','--porcelain'),'');
  writeFileSync(ajustes,JSON.stringify(antes));
  assert.notEqual(p.cli('verificar',dir).status,0);
});

test('Claude rejeita permissões não declaradas, amplas ou alteradas após a revisão', t => {
  const {p,dir,solicitar,ajustes} = claude(t);
  for (const invalida of ['git log *','git branch','npm run build','node','npm test; echo teste','git status --porcelain > saida']) {
    solicitar([invalida]);
    assert.notEqual(p.cli('conferir',dir).status,0);
  }
  solicitar(['npm test']);
  p.ok('conferir',dir);
  solicitar(['git status']);
  assert.notEqual(p.cli('instalar',dir,'--aprovado','--permissoes').status,0);
  p.ok('conferir',dir);
  mkdirSync(join(p.raiz,'.claude'));
  writeFileSync(ajustes,'{}');
  assert.notEqual(p.cli('instalar',dir,'--aprovado','--permissoes').status,0);
  assert.equal(ler(ajustes),'{}');
  p.git('add','-f','.claude/settings.local.json');
  assert.notEqual(p.cli('conferir',dir).status,0);
});

test('pedido de permissão não substitui a autorização no rascunho', t => {
  const {p,dir,solicitar}=claude(t,false);
  solicitar(['npm test']);
  assert.notEqual(p.cli('conferir',dir).status,0);
});

// Simular uma edição precisamente depois de o instalador ler o pedido.
test('o recibo vincula as permissões exibidas mesmo com uma edição durante a conferência', t => {
  const {p,dir,solicitar,ajustes}=claude(t);
  solicitar(['npm test']);
  const simular=join(dir,'edicao.cjs');
  writeFileSync(simular,`
    const fs = require('node:fs');
    const ler = fs.readFileSync;
    const pedido = require('node:path').join(__dirname,'permissoes.json');
    fs.readFileSync = function(path, ...args) {
      const valor = ler(path,...args);
      if (path === pedido) fs.writeFileSync(path,JSON.stringify(['git status']));
      return valor;
    };
    require('node:module').syncBuiltinESMExports();
  `);
  const resumo=execFileSync(process.execPath,['--require',simular,join(scripts,'codex.mjs'),'conferir',dir],{cwd:p.raiz,encoding:'utf8'});
  assert.deepEqual(JSON.parse(resumo).permissoes,['Bash(npm test)']);
  assert.deepEqual(JSON.parse(ler(join(dir,'permissoes.json'))),['git status']);
  assert.notEqual(p.cli('instalar',dir,'--aprovado','--permissoes').status,0);
  assert.ok(!existsSync(ajustes));
});

test('painel Claude exige instalação verificada do rascunho mostrado', t => {
  const {p,dir}=claude(t,false);
  const pasta=join(p.raiz,'.git','build-with-team');
  mkdirSync(pasta);
  const arquivo=join(pasta,'rascunho.json'), texto=ler(join(dir,'rascunho.json'));
  writeFileSync(arquivo,texto);
  const passo=(id,destino)=>{
    const env={...process.env};
    delete env.SAIDA;
    delete env.BWT_INSTALACAO;
    if (destino) env.BWT_INSTALACAO=destino;
    return spawnSync(process.execPath,[join(scripts,'step.mjs'),id],{cwd:p.raiz,encoding:'utf8',env});
  };
  assert.equal(passo('abertura').status,0);
  assert.equal(passo('rascunho').status,0);
  assert.equal(passo('gravado').status,1);
  p.ok('conferir',dir);
  assert.equal(passo('gravado',dir).status,1);
  p.ok('instalar',dir,'--aprovado');
  writeFileSync(arquivo,texto.replace('Café Demo','Outra loja'));
  assert.equal(passo('gravado',dir).status,1);
  writeFileSync(arquivo,texto);
  const r=passo('gravado',dir);
  assert.equal(r.status,0,r.stderr);
  assert.match(ler(join(pasta,'setup.html')),/gravado em .agents\/team/);
});

test('Claude permite verificar a sintaxe de um arquivo autorizado, sem liberar o interpretador', () => {
  const validar=['node --check portal.mjs','node --check','node --check ../portal.mjs',
    'node --check portal.mjs outro.js','node --check *.mjs','node --eval.js','node --check --algo.js'];
  const dados={ferramentas:['claude'],builder:{allowlist:true,validar},agents:[]};
  assert.deepEqual(proporPermissoes(dados,[validar[0]],{}).adicionar,['Bash(node --check portal.mjs)']);
  for (const cmd of [...validar.slice(1),'node --check outro.mjs']) assert.throws(()=>proporPermissoes(dados,[cmd],{}));
});

test('gera negócio só no pacote, com bloco vazio canônico, sem sobrescrever edição', t => {
  const p=projeto(t), {dir,time}=configurar(p);
  const md=join(time,'negocio.md'), rascunho=join(dir,'rascunho.json');
  const anterior=ler(md);
  writeFileSync(md,anterior.replace('Nenhuma ainda.', '- Nenhuma ainda. A retro pode propor.'));
  assert.notEqual(p.cli('conferir',dir).status,0);
  assert.notEqual(p.cli('negocio',dir).status,0);
  assert.match(ler(md),/A retro pode propor/);
  rmSync(md);
  const r=JSON.parse(ler(rascunho));
  r.negocio.regras=['Guardar R$ 21,00 sem arredondar (README.md)'];
  writeFileSync(rascunho,JSON.stringify(r));
  writeFileSync(join(dir,'historico.json'), JSON.stringify({skill:'setup',passos:[{id:'rascunho',r}]}));
  p.ok('negocio',dir);
  assert.match(ler(md),/1\. Guardar R\$ 21,00 sem arredondar \(README\.md\)/);
  assert.match(ler(md),/## Fora do escopo\nNenhuma ainda\.\n$/);
  const gerado=ler(md);
  p.ok('negocio',dir);
  assert.equal(ler(md),gerado);
  assert.ok(!existsSync(join(p.raiz,'.agents/team/negocio.md')));
  p.ok('conferir',dir);
  p.ok('instalar',dir,'--aprovado');
  assert.equal(ler(join(p.raiz,'.agents/team/negocio.md')),gerado);
  assert.notEqual(p.cli('negocio',dir).status,0);
});

test('geração de negócio respeita idioma e recusa dados ambíguos', () => {
  const r={projeto:'Demo',idioma:'en',negocio:{produto:'Demo',regras:[],fora_do_escopo:[]}};
  assert.equal(gerarNegocio(r).match(/^None yet\.$/gm).length,2);
  r.negocio.fora_do_escopo=['Cash'];
  assert.match(gerarNegocio(r),/## Out of scope\n- Cash\n$/);
  r.negocio.regras=['x\n## outro'];
  assert.throws(()=>gerarNegocio(r));
  r.negocio.regras=['senha: MARCADOR_FICTICIO_SEM_VALOR'];
  assert.throws(()=>gerarNegocio(r));
});

test('edição de regras e adaptadores mantém dólar, crases e caracteres de substituição', () => {
  const antes='A regra do preço.';
  const depois="Preço `R$` sem valor. $& $' $$ $1 \\ /";
  for (const prefixo of ['## Regras\n','---\nname: team-revisor-testes\n---\n','developer_instructions = '+ "'''" +'\n']) {
    assert.equal(substituirLiteral(prefixo+antes+'\n',antes,depois),prefixo+depois+'\n');
  }
  assert.throws(()=>substituirLiteral('x','',depois));
  assert.throws(()=>substituirLiteral('x','y',depois));
  assert.throws(()=>substituirLiteral('xxx','xx',depois));
  assert.throws(()=>substituirLiteral('x','x','senha: MARCADOR_FICTICIO_SEM_VALOR'));
});
