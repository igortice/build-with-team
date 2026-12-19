// Exercita o verificador que antecede uma feature, sem chamar modelos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { montarModelo, usarIdioma } from '../skills/build-with-team/scripts/assemble.mjs';

const montar = fileURLToPath(new URL('../skills/build-with-team/scripts/assemble.mjs', import.meta.url));
const ids = ['spec-writer', 'revisor-codigo', 'revisor-testes', 'lente-ux', 'aceite'];
const nome = (id) => 'team_' + id.replaceAll('-', '_');
const papel = (id) => '# ' + id + '\nmodel = "texto do papel"\n';
const modelo = 'gpt-6.2-sol';
const adaptador = (id) => `# Codex
name = "${nome(id)}"
description = "Time #1"
model = "${modelo}" # modelo deste projeto
model_reasoning_effort = "max"
sandbox_mode = "read-only"
developer_instructions = '''
${papel(id)}'''
`;

function equipe(t, mudar, ferramentas = ['codex'], conferirShow) {
  const raiz = mkdtempSync(join(tmpdir(), 'verify-codex-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const time = join(raiz, '.agents/team'), dir = join(raiz, '.codex/agents');
  mkdirSync(time, { recursive: true });
  mkdirSync(dir, { recursive: true });
  const modelos = Object.fromEntries(ferramentas.map(f => [f, (f === 'codex' ? modelo : 'sonnet') + ' · max']));
  const agents = ids.map((id, i) => ({
    id, tipo: ['produz', 'revisa', 'revisa', 'lente', 'aceite'][i], titulo: id, sub: id, modelos,
    faz: 'Confere a loja.', cuida: ['Pedidos'], skills: [], regras: [], responde: 'Resumo',
    quando: 'mudou a tela', checa: ['Foco'], como: ['Tela: por comando'],
  }));
  const dados = { projeto: 'Café Demo', ferramentas, agents, builder: {
    modelos, exigido: false, validar: [], sempre_parar: [], base: 'main', allowlist: false,
  }};
  const a = { dados, arquivos: Object.fromEntries(ids.map(id => [id, adaptador(id)])),
    cab: `---\nferramentas: [${ferramentas.join(', ')}]\npapeis:\n` +
      ids.slice(0, 3).map(id => `  ${id}: { codex: "${modelo}/max" }\n`).join('') +
      `lentes:\n  ux:\n    codex: "${modelo}/max"\naceite:\n  codex: "${modelo}/max"\n---\n` };
  mudar(a);
  writeFileSync(join(time, 'team.md'), a.cab);
  for (const id of ids) {
    writeFileSync(join(time, id + '.md'), a.papeis?.[id] ?? papel(id));
    if (a.arquivos[id] != null) writeFileSync(join(dir, nome(id) + '.toml'), a.arquivos[id]);
  }
  writeFileSync(join(time, 'team.json'), JSON.stringify(dados));
  const r = spawnSync(process.execPath, [montar, time, '--conferir'], { encoding: 'utf8' });
  assert.equal(existsSync(join(time, 'team.html')), false);
  if (conferirShow && r.status === 0) {
    const show = spawnSync(process.execPath, [montar, time], { encoding: 'utf8' });
    assert.equal(show.status, 0, show.stderr);
    conferirShow(readFileSync(join(time, 'team.html'), 'utf8'));
  }
  return r;
}

test('Builder mantém orientação aprovada ao reler arquivos e gerar o Show, inclusive com aspas e #', t => {
  const guia = ['Comparar a página #2 com a "resposta" antes de citar.'];
  for (const fs of [['claude'], ['codex'], ['claude', 'codex']]) {
    const r = equipe(t, a => {
      a.cab = a.cab.replace('papeis:', 'builder:\n  exigido: false\n  orientacoes: ' + JSON.stringify(guia) + '\npapeis:');
      a.dados.builder.orientacoes = guia;
      const b = montarModelo(a.dados).nos.find(n => n.id === 'builder');
      assert.equal(b.cuida.filter(x => x === guia[0]).length, 1);
    }, fs, html => assert.ok(html.includes('Comparar a página #2')));
    assert.equal(r.status, 0, r.stderr);
  }
});

test('Builder rejeita orientação divergente, vazia, duplicada ou ausente de um dos arquivos', t => {
  for (const [md, json] of [['["A"]', ['B']], ['["A"]', undefined], [null, ['A']], ['[]', []],
    ['["A","A"]', ['A', 'A']], ['[" "]', [' ']], ['erro', ['A']]]) {
    const r = equipe(t, a => {
      if (md) a.cab = a.cab.replace('papeis:', 'builder:\n  orientacoes: ' + md + '\npapeis:');
      a.dados.builder.orientacoes = json;
    });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /builder\.orientacoes/);
  }
});

test('Codex e time misto aceitam o molde com CRLF e texto parecido com um campo', t => {
  for (const fs of [['codex'], ['claude', 'codex']]) {
    const r = equipe(t, a => { a.arquivos['lente-ux'] = adaptador('lente-ux').replaceAll('\n', '\r\n'); }, fs);
    assert.equal(r.status, 0, r.stderr);
  }
});
test('time apenas Claude não exige adaptadores Codex', t => {
  const r = equipe(t, a => { a.arquivos = {}; }, ['claude']);
  assert.equal(r.status, 0, r.stderr);
});
for (const [caso, mudar, campo] of [
  ['arquivo ausente', () => null, /toml/],
  ['nome incorreto', s => s.replace('team_revisor_codigo', 'outro'), /name/],
  ['modelo divergente', s => s.replace(modelo, 'outro'), /model/],
  ['esforço divergente', s => s.replace('"max"', '"high"'), /model_reasoning_effort/],
  ['modelo ausente', s => s.replace(/^model = .*$/m, ''), /model/],
  ['descrição ausente', s => s.replace(/^description = .*$/m, ''), /description/],
  ['descrição vazia', s => s.replace('"Time #1"', '"  "'), /description/],
  ['espaço inválido', s => s.replace('name =', '\u00a0name ='), /TOML/],
  ['escape Unicode inválido', s => s.replace('Time #1', '\\ud800'), /TOML/],
  ['aspas abertas', s => s.replace('"Time #1"', '"Time'), /TOML/],
  ['campo repetido', s => s + 'name = "outro"\n', /TOML/],
  ['linha solta', s => s + '???\n', /TOML/],
  ['instruções antigas', s => s.replace('# revisor-codigo', '# antigo'), /revisor-codigo.md/],
]) test('recusa adaptador com ' + caso, t => {
  const r = equipe(t, a => { a.arquivos['revisor-codigo'] = mudar(a.arquivos['revisor-codigo']); });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /team_revisor_codigo\.toml/);
  assert.match(r.stderr, campo);
});
test('compara com team.md mesmo se JSON e TOML estiverem igualmente desatualizados', t => {
  const r = equipe(t, a => { a.cab = a.cab.replace('ux:\n    codex: "' + modelo, 'ux:\n    codex: "outro'); });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /team_lente_ux\.toml/);
});

test('time.md com Codex não pode perder a ferramenta no JSON e passar sem adaptadores', t => {
  const r = equipe(t, a => {
    a.arquivos = {};
    a.cab = a.cab.replace('[claude]', '[claude, codex]');
  }, ['claude']);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /team_spec_writer\.toml/);
});
test('nem o acordo entre os três arquivos valida um esforço desconhecido', t => {
  const r = equipe(t, a => {
    a.cab = a.cab.replaceAll('/max', '/invalido');
    for (const id of ids) a.arquivos[id] = a.arquivos[id].replace('"max"', '"invalido"');
    a.dados.agents[0].modelos.codex = modelo + ' · invalido';
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /model_reasoning_effort/);
});
test('não confunde uma chave comentada com o nome do agente', t => {
  const r = equipe(t, a => { a.arquivos.aceite = adaptador('aceite').replace('name =', '# name ='); });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /team_aceite\.toml.*name/);
});

function show(ferramentas, como, metodo) {
  const modelos = { codex: 'gpt-6.2-sol · max', claude: 'sonnet · high' };
  return montarModelo({
    projeto: 'Café Demo', ferramentas,
    builder: { modelos, validar: [], sempre_parar: [], allowlist: false },
    agents: ids.map((id, i) => ({
      id, tipo: ['produz', 'revisa', 'revisa', 'lente', 'aceite'][i], titulo: id, modelos,
      skills: [], ...(id === 'aceite' && { como, metodo }),
    })),
  });
}
test('o builder só traz a allowlist para times que usam Claude', () => {
  for (const fs of [['codex'], ['claude'], ['codex', 'claude']]) {
    const b = show(fs, ['Tela: por comando']).nos.find(n => n.id === 'builder');
    assert.equal(Object.hasOwn(b, 'allowlist'), fs.includes('claude'));
  }
});
test('aceite distingue método configurado de evidência real, inclusive em times antigos', () => {
  for (const [como, metodo, rotulo] of [
    [['Tela — somente comando. Sem navegador nem HTTP real.'], undefined, 'por comando'],
    [['Tela: não usa: confere por comando'], undefined, 'por comando'],
    [['Onde: consultar o endpoint'], 'api', 'pela API'],
    [['Tela: por comando'], 'api', 'pela API'],
    [['Abrir o app'], 'tela', 'na tela'],
    [['Tela: Computer Use do Codex, aba isolada'], undefined, 'na tela'],
    [['Tela — @Computer no navegador integrado'], undefined, 'na tela'],
    [['Tela: sem Computer Use disponível'], undefined, 'por critério'],
    [['Tela: API simulada'], undefined, 'por comando'],
    [['Screen: API mock'], undefined, 'por comando'],
    [['Usar a aplicação'], undefined, 'por critério'],
  ]) {
    const m = show(['codex'], como, metodo);
    assert.equal(m.nos.find(n => n.id === 'aceite').sub, rotulo);
    assert.ok(m.simulacao.at(-2).txt.includes(rotulo));
    assert.doesNotMatch(JSON.stringify(m), /viu funcionando|prova de uso/i);
  }
});
test('aceite em inglês também distingue tela e comando', () => {
  usarIdioma('en');
  try {
    assert.equal(show(['codex'], ['Screen: command only']).nos.at(-2).sub, 'by command');
    assert.equal(show(['codex'], ['Screen: Codex Computer Use']).nos.at(-2).sub, 'on screen');
    assert.equal(show(['codex'], ['Browser'], 'tela').nos.at(-2).sub, 'on screen');
  } finally { usarIdioma('pt-BR'); }
});
for (const caso of [
  {
    idioma: 'pt-BR',
    tela: '**Tela:** Computer Use do Codex no Chrome, exclusivamente pelo operador externo.',
    direta: 'Tela: Computer Use do Codex pelo agente, sem operador externo.',
    rotulo: 'na tela',
    passoAssistido: /Depois do parecer do agente, o builder coordena a verificação na tela pelo operador externo\./,
    passoDireto: /O agente faz a verificação na tela\./,
    passoComando: /O agente faz a verificação por comando\./,
    passoLegado: /O aceite avalia a funcionalidade por critério\./,
  },
  {
    idioma: 'en',
    tela: 'Screen — Codex Computer Use in Chrome, exclusively by the external operator.',
    direta: 'Screen: Codex Computer Use by the agent, without an external operator.',
    rotulo: 'on screen',
    passoAssistido: /After the agent reports, the builder coordinates an on-screen check by the external operator\./,
    passoDireto: /The agent checks the feature on screen\./,
    passoComando: /The agent checks the feature by command\./,
    passoLegado: /The acceptance step checks the feature criterion by criterion\./,
  },
]) test('simulação respeita o operador e mantém o cartão de aceite em ' + caso.idioma, () => {
  usarIdioma(caso.idioma);
  try {
    for (const metodo of ['tela', undefined]) {
      const como = [caso.tela];
      const m = show(['codex'], como, metodo);
      const cartao = m.nos.find(n => n.id === 'aceite');
      assert.equal(cartao.sub, caso.rotulo);
      assert.deepEqual(cartao.como, [caso.tela]);
      assert.deepEqual(m.simulacao[6].nos, ['aceite']);
      assert.match(m.simulacao[6].txt, caso.passoAssistido);
    }
    assert.match(show(['codex'], [caso.direta], 'tela').simulacao[6].txt, caso.passoDireto);
    assert.match(show(['codex'], [caso.tela], 'comando').simulacao[6].txt, caso.passoComando);
    assert.match(show(['codex'], ['Usar a aplicação / Use the app']).simulacao[6].txt, caso.passoLegado);
  } finally { usarIdioma('pt-BR'); }
});
test('tela legada não atribui ao agente uma verificação da conversa principal ou de responsável indefinido', () => {
  for (const idioma of ['pt-BR','en']) {
    usarIdioma(idioma);
    try {
      const passo = tela => show(['codex'], [tela], 'tela').simulacao[6].txt;
      const pt = idioma === 'pt-BR';
      const linha = pt ? 'Tela: Computer Use do Codex' : 'Screen: Codex Computer Use';
      assert.match(passo(linha),pt ? /conforme o roteiro/ : /follows the approved/);
      assert.match(passo(linha+(pt ? ', operado pela conversa principal.' : ', operated by the main conversation.')),
        pt ? /a conversa principal verifica/ : /main conversation checks/);
      assert.match(passo(linha+(pt ? ' pelo agente, com operador externo apenas se faltar acesso.' : ' by the agent, with an external operator as fallback.')),
        pt ? /O agente faz/ : /The agent checks/);
    } finally { usarIdioma('pt-BR'); }
  }
});
test('setup não reverte o nome descoberto para o nome da pasta ao propor o time', t => {
  const saida = mkdtempSync(join(tmpdir(), 'nome-setup-'));
  t.after(() => rmSync(saida, { recursive: true, force: true }));
  const dados = { projeto: 'cafe', entendi: { stack: 'Node', valida: 'test', critico: 'total' },
    negocio: { produto: 'café', regras: [], fora_do_escopo: [] }, fora: [],
    agents: ids.slice(0, 3).map((id, i) => ({ id, tipo: i ? 'revisa' : 'produz', titulo: id, proposta: id })) };
  const passo = (id, projeto) => {
    writeFileSync(join(saida, 'rascunho.json'), JSON.stringify({ ...dados, projeto }));
    const r = spawnSync(process.execPath, [join(dirname(montar), 'step.mjs'), id], {
      encoding: 'utf8', env: { ...process.env, SAIDA: saida },
    });
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(join(saida, 'setup.html'), 'utf8');
  };
  passo('abertura', 'cafe');
  passo('entendi', 'Café Demo');
  passo('negocio', 'Café Demo');
  assert.match(passo('proposta', 'cafe'), /class="proj">Café Demo</);
  assert.equal(JSON.parse(readFileSync(join(saida, 'rascunho.json'), 'utf8')).projeto, 'Café Demo');
  assert.match(passo('refazer', 'Café Central'), /class="proj">Café Central</);
  assert.match(passo('abertura', 'outro'), /class="proj">outro</);
});

test('recusa lente sem a configuração de Codex em team.md', t => {
  const r = equipe(t, a => {
    a.cab = a.cab.replace('ux:\n    codex:', 'ux:\n    # codex:');
  });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /team\.md.*lente-ux/);
});
test('o painel não pode exibir um modelo diferente da configuração e do agente', t => {
  const r = equipe(t, a => { a.dados.agents.at(-1).modelos = { codex: 'outro · max' }; });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /aceite.*team\.md.*team\.json/);
});

for (const [resposta, nomeFinal] of [
  ['Use cafe como nome do projeto.', 'cafe'],
  ['Troque só o comando de teste.', 'Café Demo'],
  ['Use npm test -- cafe para validar.', 'Café Demo'],
]) test('nome na revisão do rascunho final: ' + resposta, t => {
  const saida = mkdtempSync(join(tmpdir(), 'renomear-setup-'));
  t.after(() => rmSync(saida, { recursive: true, force: true }));
  const r = { projeto: 'cafe', negocio: { produto: 'Café', regras: [], fora_do_escopo: [] },
    ferramentas: ['codex'], fora: [], builder: { modelos: { codex: 'gpt-6.2-sol · max' }, exigido: false,
      validar: [], sempre_parar: [], base: 'main', allowlist: false },
    agents: ids.slice(0, 3).map((id, i) => ({
      id, tipo: i ? 'revisa' : 'produz', titulo: id, sub: id, faz: 'Confere.', responde: 'Resumo',
      modelos: { codex: 'gpt-6.2-sol · max' }, cuida: ['Pedidos'], skills: [], regras: [], proposta: id,
    })) };
  const h = { skill: 'setup', passos: [{ id: 'abertura', r: { projeto: 'cafe' } },
    { id: 'rascunho', r: { ...r, projeto: 'Café Demo' } }] };
  writeFileSync(join(saida, 'historico.json'), JSON.stringify(h));
  writeFileSync(join(saida, 'rascunho.json'), JSON.stringify(r));
  writeFileSync(join(saida, 'resposta.txt'), resposta);
  const p = spawnSync(process.execPath, [join(dirname(montar), 'step.mjs'), 'rascunho'], {
    encoding: 'utf8', env: { ...process.env, SAIDA: saida },
  });
  assert.equal(p.status, 0, p.stderr);
  assert.equal(JSON.parse(readFileSync(join(saida, 'historico.json'))).passos.at(-1).r.projeto, nomeFinal);
});

test('Computer Use exige que o método e a linha Tela coincidam com o papel instalado', t => {
  const preparar = (a, como, metodo, linha = 'Tela: Computer Use do Codex, aba isolada') => {
    const texto = papel('aceite') + '\n## Como usar\n- ' + linha + '\n\n## Lê\n';
    a.papeis = { aceite: texto };
    a.arquivos.aceite = adaptador('aceite').replace(papel('aceite'), texto);
    Object.assign(a.dados.agents.at(-1),{ como, metodo });
  };
  const tela = ['Tela: Computer Use do Codex, aba isolada'];
  const bom = equipe(t,a => preparar(a,tela,'tela'));
  assert.equal(bom.status,0,bom.stderr);
  for (const [como,metodo] of [[tela,'comando'],[['Tela: por comando'],'comando'],[['Tela: Computer Use do Codex, outra conta'],'tela']]) {
    const r = equipe(t,a => preparar(a,como,metodo));
    assert.equal(r.status,1);
    assert.match(r.stderr,/Computer Use/);
  }
  const negrito = '**Tela:** Computer Use do Codex, aba isolada';
  assert.equal(equipe(t,a => preparar(a,tela,'tela',negrito)).status,0);
  assert.equal(equipe(t,a => preparar(a,['Tela: por comando'],'comando',negrito)).status,1);
  assert.equal(equipe(t,a => preparar(a,tela,'tela',tela[0] + '\n## Como usar\n- Tela: por comando')).status,1);
  const ausente = equipe(t,a => Object.assign(a.dados.agents.at(-1),{como:tela,metodo:'tela'}));
  assert.equal(ausente.status,1);
});
