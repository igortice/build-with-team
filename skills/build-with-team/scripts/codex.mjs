#!/usr/bin/env node
// Painel do Codex e instalador local compartilhado com Claude Code. A sessão e o pacote ficam privados e fora do checkout.
// Só instalar e anotar escrevem no projeto. O diretório alvo vem do Git, não do pacote.
import { gerarNegocio } from './pacote.mjs';
import { proporPermissoes } from './permissoes.mjs';
import { exigirSemSegredos } from './segredos.mjs';
import { conferirAcesso, jsonSeguro } from './conferir-acesso.mjs';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { accessSync, linkSync, chmodSync, utimesSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { iniciarPainel } from './painel.mjs';
import { validarEntrada, validarEstrutura } from './historico.mjs';

const montar = fileURLToPath(new URL('./montar.mjs', import.meta.url));
const TIME = '.agents/team', HIST = TIME + '/historico.md', LOCAL = '.build-with-team/historico.md';
const pastas = [
  [TIME, /^(?:team\.(?:md|json|html)|(?:negocio|historico|spec-writer|revisor-[\w-]+|lente-[\w-]+|aceite)\.md)$/],
  ['.codex/agents', /^team_[\w-]+\.toml$/],
  ['.claude/agents', /^team-[\w-]+\.md$/],
];
const falha = mensagem => { throw new Error(mensagem); };
const hash = b => createHash('sha256').update(b).digest('hex');
const git = (raiz, ...args) => execFileSync('git', ['-C', raiz, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ler = path => readFileSync(path, 'utf8');
const json = path => jsonSeguro(ler(path));
const existe = path => lstatSync(path, { throwIfNoEntry: false });
const caminho = (base, nome) => {
  let alvo = base;
  for (const parte of nome.split('/')) {
    if (!parte || parte === '..' || parte === '.' || parte.includes('\\')) falha('Invalid path.');
    alvo = join(alvo, parte);
    if (existe(alvo)?.isSymbolicLink()) falha('Refusing symbolic link: ' + alvo);
  }
  return alvo;
};

function projeto() {
  const checkout = realpathSync(git(process.cwd(), 'rev-parse', '--show-toplevel'));
  const comum = realpathSync(git(checkout, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  const principal = dirname(comum);
  const raiz = !existsSync(caminho(checkout, TIME + '/team.md')) && basename(comum) === '.git'
    && existsSync(join(principal, '.git', 'HEAD')) ? principal : checkout;
  const exclude = caminho(comum, 'info/exclude');
  return { checkout, raiz, exclude };
}

function acesso(alvo) {
  while (!existe(alvo)) alvo = dirname(alvo);
  try { accessSync(alvo, constants.W_OK); return 'unconfirmed'; }
  catch { return 'restricted'; }
}

// Nunca copiar a pasta inteira: pode ter instruções ou configurações do usuário.
function arquivos(raiz) {
  const lista = new Map();
  for (const [pasta, padrao] of pastas) {
    const dir = caminho(raiz, pasta);
    if (!existsSync(dir)) continue;
    for (const nome of readdirSync(dir).sort().filter(n => padrao.test(n))) {
      const rel = pasta + '/' + nome, path = caminho(raiz, rel);
      if (!lstatSync(path).isFile()) falha('Not a regular file: ' + path);
      lista.set(rel, readFileSync(path));
    }
  }
  return lista;
}
const assinaturas = lista => Object.fromEntries([...lista].map(([p, b]) => [p, hash(b)]).sort());
const lido = path => existe(path) ? readFileSync(path) : null;
const mesmo = (a, b) => a == null ? b == null : b != null && a.equals(b);

function conferirTime(raiz, gerar = false, exigirMolde = true) {
  const pasta = caminho(raiz, TIME);
  if (!existsSync(join(pasta, 'team.md'))) falha('Missing team.md');
  const rodar = (...opcoes) => execFileSync(process.execPath, [montar, pasta, ...opcoes], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  rodar('--conferir', ...(exigirMolde ? ['--molde'] : []));
  const dados = json(join(pasta, 'team.json'));
  for (const a of dados.agents) {
    if (!/^[\w-]+$/.test(a.id)) falha('Invalid role id.');
    if (dados.ferramentas.includes('claude') && !existsSync(caminho(raiz, '.claude/agents/team-' + a.id + '.md'))) {
      falha('Missing Claude adapter for ' + a.id);
    }
  }
  if (gerar) rodar();
  return dados;
}

const titulo = item => item.split(/\r?\n/,1)[0].trim();
const data = item => item.match(/^## (?:Retro )?(\d{4}-\d\d-\d\d \d\d:\d\d)/)?.[1] ?? '';
function historico(raiz) {
  const oficial = caminho(raiz, HIST), local = caminho(raiz, LOCAL);
  const principal = lido(oficial)?.toString('utf8') ?? '';
  const alternativo = lido(local)?.toString('utf8') ?? '';
  const entradas = new Map();
  for (const corpo of [principal, alternativo]) {
    exigirSemSegredos(corpo);
    for (const item of corpo.split(/(?=^## (?:Retro )?\d{4}-\d\d-\d\d )/m)) {
      const texto = item.trim(), chave = titulo(texto);
      // A cópia oficial já consolidada prevalece sobre a mesma entrada do fallback.
      if (texto && !entradas.has(chave)) entradas.set(chave, texto);
    }
  }
  return { arquivos: [oficial, local].filter(existsSync), texto: [...entradas.values()].sort((a,b) => data(a).localeCompare(data(b))).join('\n\n') };
}

function guardar(path, dados) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, dados, { flag: 'wx', mode: 0o600 });
}

function preparar(proj, modo) {
  if (!['setup', 'update', 'retro', 'show'].includes(modo)) falha('Expected setup, update, retro or show.');
  const { raiz, checkout, exclude } = proj;
  conferirAcesso(join(raiz, TIME));
  const antes = arquivos(raiz);
  if (modo === 'setup' && antes.has(TIME + '/team.md')) falha('Team exists. Use update.');
  if (modo !== 'setup' && !antes.has(TIME + '/team.md')) falha('No team. Use setup.');
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'build-with-team-'));
  const pacote = join(dir, 'pacote');
  mkdirSync(pacote, { mode: 0o700 });
  const info = { raiz, checkout, modo, anterior: assinaturas(antes), local: hash(lido(caminho(raiz, LOCAL)) ?? '') };
  // Escrever o JSON por último para a cópia manter a ordem das fontes.
  for (const [rel, bytes] of antes) {
    if (rel !== TIME + '/team.json' && rel !== TIME + '/team.html') guardar(join(pacote, rel), bytes);
  }
  if (antes.has(TIME + '/team.json')) guardar(join(pacote, TIME + '/team.json'), antes.get(TIME + '/team.json'));
  const copia = join(pacote, TIME, 'team.json');
  if (existe(copia)) info.copiaInicial = versaoArquivo(copia);
  guardar(join(dir, 'codex.json'), JSON.stringify(info));
  const pagina = join(dir, (modo === 'show' ? 'team' : modo) + '.html');
  return { dir, pacote, pagina, raiz, modo, acesso: Object.fromEntries(
    [TIME, '.codex/agents', '.claude/agents'].map(p => [p, acesso(caminho(raiz, p))]).concat([['info/exclude', acesso(exclude)]])),
    historico: historico(raiz).arquivos };
}

// Sessão de um único projeto. A pasta de destino nunca é fornecida por um campo editável.
function sessao(proj, pasta) {
  const dir = realpathSync(pasta);
  if (dirname(dir) !== realpathSync(tmpdir()) || !/^build-with-team-[\w-]+$/.test(basename(dir))) falha('Invalid session directory.');
  const info = json(caminho(dir, 'codex.json'));
  if (info.raiz !== proj.raiz || info.checkout !== proj.checkout || !['setup','update','retro','show'].includes(info.modo)) {
    falha('Session does not belong to this checkout.');
  }
  return { dir, info, pacote: caminho(dir, 'pacote') };
}

function versaoArquivo(path) {
  const st = lstatSync(path, { bigint: true });
  return [st.ino, st.mtimeNs, st.ctimeNs].join('/');
}

// O Show monta o HTML em uma cópia. Checar a idade do JSON original sempre que
// estiver usando a cópia inicial, mesmo que os arquivos copiados tenham datas novas.
function mostrar(proj, s) {
  if (s.info.modo !== 'show') falha('Expected a show session.');
  const atuais = arquivos(proj.raiz);
  if (!isDeepStrictEqual(assinaturas(atuais), s.info.anterior)) falha('Team changed. Prepare show again.');
  const rel = TIME + '/team.json';
  const copia = caminho(s.pacote, rel);
  arquivos(s.pacote); // recusar links na cópia antes de chamar o gerador
  if (existe(copia) && versaoArquivo(copia) === s.info.copiaInicial) conferirTime(proj.raiz, false, false);
  conferirTime(s.pacote, true, false);
  const pagina = caminho(s.dir, 'team.html');
  substituir(pagina, lido(pagina), readFileSync(caminho(s.pacote, TIME + '/team.html')));
  return { estado: 'preview', pagina };
}

function conferirRascunho(dir, dados, modo, texto) {
  const r = jsonSeguro(texto);
  const h = caminho(dir, 'historico.json');
  if (existsSync(h)) {
    const pagina = json(h);
    const ultimo = pagina.passos.at(-1);
    if (pagina.skill !== modo || !['rascunho','gravado'].includes(ultimo?.id) || !isDeepStrictEqual(ultimo.r, r)) {
      falha('Present the current final draft again before saving.');
    }
  }
  const negocio = r.negocio;
  for (const k of ['negocio','entendi','fora','perguntar_base','atalho','conferir','periodo','aconteceu','propostas','escolhidas','ensaio']) delete r[k];
  for (const a of r.agents) delete a.proposta;
  if (!isDeepStrictEqual(r, dados)) falha('The approved draft differs from team.json.');
  return negocio;
}

// O negócio não vai no team.json. Conferir os três blocos do molde separadamente.
function conferirNegocio(dados, negocio, antes, depois) {
  if (!negocio || !depois || !negocio.produto?.trim() || !Array.isArray(negocio.regras) || !Array.isArray(negocio.fora_do_escopo)) {
    falha('Expected negocio.md and the approved business draft.');
  }
  // Conferir os blocos pelo conteúdo. Uma mudança de idioma não traduz os títulos existentes.
  const linhas = texto => texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const [marca, titulo, ...corpo] = linhas(depois.toString('utf8'));
  const secoes = [];
  for (const linha of corpo) {
    if (/^## .+/.test(linha)) secoes.push([]);
    else if (secoes.length) secoes.at(-1).push(linha);
    else falha('Unexpected text before the first section of negocio.md.');
  }
  const lista = (itens, esperados) => esperados.length
    ? isDeepStrictEqual(itens, esperados)
    : itens.length === 1 && ['Nenhuma ainda.', 'None yet.'].includes(itens[0]);
  if (marca !== '<!-- build-with-team · negocio · molde v1 -->' || !/^# .+/.test(titulo) ||
      (!mesmo(antes, depois) && !titulo.endsWith(dados.projeto)) || secoes.length !== 3 ||
      !isDeepStrictEqual(secoes[0], linhas(negocio.produto)) ||
      !lista(secoes[1], negocio.regras.map((x,i) => (i + 1) + '. ' + x.trim())) ||
      !lista(secoes[2], negocio.fora_do_escopo.map(x => '- ' + x.trim()))) {
    falha('negocio.md differs from the approved draft. Check the business template.');
  }
}

// Gera apenas na sessão privada. Uma edição anterior no pacote precisa ser
// resolvida por quem montou o rascunho, nunca substituída silenciosamente.
function prepararNegocio(s) {
  const r = json(caminho(s.dir, 'rascunho.json'));
  const rel = TIME + '/negocio.md', alvo = caminho(s.pacote, rel);
  const atual = lido(alvo), novo = Buffer.from(gerarNegocio(r));
  conferirNegocio(r, r.negocio, atual, novo);
  if (!mesmo(atual, novo)) {
    if ((atual ? hash(atual) : undefined) !== s.info.anterior[rel]) {
      falha('Business file changed in the package. Review it before regenerating.');
    }
    if (atual) substituir(alvo, atual, novo);
    else guardar(alvo, novo);
  }
  return { estado: 'staged', arquivo: rel };
}

// As áreas versionadas continuam visíveis no Git, incluindo arquivos novos.
function exclusoes(raiz) {
  return ['.agents/team/', '.codex/agents/team_*.toml', '.claude/agents/team-*.md', '/.build-with-team/']
    .filter(l => !git(raiz, 'ls-files', '--', l.replace(/^\//, '')));
}

// Não ler configurações do Claude sem uma proposta opcional explícita.
const AJUSTES = '.claude/settings.local.json';
function permissoes(raiz, s, dados, alteracoes) {
  const pedido = lido(caminho(s.dir, 'permissoes.json'));
  if (!pedido) return null;
  const path = caminho(raiz, AJUSTES);
  if (git(raiz, 'ls-files', '--', AJUSTES)) falha('Refusing tracked Claude settings.');
  const antes = lido(path);
  const config = antes ? jsonSeguro(antes.toString('utf8')) : {};
  const plano = proporPermissoes(dados, jsonSeguro(pedido.toString('utf8')), config);
  if (plano.adicionar.length) {
    const depois = Buffer.from(JSON.stringify(plano.config, null, 2) + '\n');
    alteracoes.push({ rel: AJUSTES, path, antes, depois });
  }
  return { adicionar: plano.adicionar, assinatura: [hash(pedido), antes && hash(antes)] };
}

// O recibo usa exatamente os dados que produziram o resumo. Não reabrir
// os arquivos para assinar uma versão que a pessoa ainda não viu.
function assinaturaInstalacao(s, lista, rascunho, ajustes) {
  return hash(JSON.stringify([s.info, assinaturas(lista), hash(rascunho), ajustes?.assinatura]));
}

function verificar(proj, s, instalando = false) {
  const { raiz } = proj;
  const instalados = arquivos(raiz);
  if (!isDeepStrictEqual(assinaturas(instalados), assinaturas(arquivos(s.pacote)))) falha('Installation incomplete or changed.');
  const prova = caminho(s.dir, 'instalado.json');
  const dados = conferirTime(raiz);
  const rascunho = ler(caminho(s.dir, 'rascunho.json'));
  conferirRascunho(s.dir, dados, s.info.modo, rascunho);
  const pendentes = permissoes(raiz, s, dados, []);
  const assinatura = assinaturaInstalacao(s, instalados, rascunho, pendentes);
  if (!instalando && (!existsSync(prova) || json(prova).assinatura !== assinatura)) falha('No verified installation for this draft.');
  if (pendentes && (pendentes.adicionar.length || !git(raiz, 'check-ignore', '--', AJUSTES))) {
    falha('Claude permissions missing or settings visible to Git.');
  }
  const regras = ler(proj.exclude).split(/\r?\n/);
  for (const linha of exclusoes(raiz)) {
    if (!regras.includes(linha)) falha('Missing Git exclude: ' + linha);
    const sujos = git(raiz, 'ls-files', '--others', '--exclude-standard', '--', linha.replace(/^\//, ''));
    if (sujos) falha('Team files outside the local Git exclude: ' + sujos);
  }
  if (instalando) guardar(prova, JSON.stringify({ assinatura }));
  return { estado: 'installed', raiz, agentes: dados.agents.length, arquivos: instalados.size, carregamento: 'unverified' };
}

function planejar(proj, s, gerar) {
  const { raiz, exclude } = proj;
  conferirAcesso(join(raiz, TIME));
  const anterior = arquivos(raiz);
  if (!isDeepStrictEqual(assinaturas(anterior), s.info.anterior) ||
      hash(lido(caminho(raiz, LOCAL)) ?? '') !== s.info.local) falha('Team changed since preparation. Review a new draft.');
  const pacote = arquivos(s.pacote);
  conferirAcesso(join(s.pacote, TIME));
  const dados = conferirTime(s.pacote, gerar);
  const rascunho = ler(caminho(s.dir, 'rascunho.json'));
  const negocio = conferirRascunho(s.dir, dados, s.info.modo, rascunho);
  const hist = historico(raiz).texto;
  const novoHist = pacote.get(HIST)?.toString('utf8') ?? '';
  if (s.info.modo === 'retro') {
    const extra = novoHist.slice(hist.length);
    if (!novoHist.startsWith(hist) || (hist && !/^\r?\n/.test(extra)) || !extra.trimStart().startsWith('## Retro ')) {
      falha('Keep the previous history and append the new Retro entry.');
    }
    validarEntrada(extra);
    if (hist.split(/\r?\n/).includes(titulo(extra.trim()))) falha('This Retro heading already exists.');
  } else if (!mesmo(anterior.get(HIST), pacote.get(HIST))) falha('Only retro can change history during installation.');
  const relNegocio = TIME + '/negocio.md';
  if (negocio || s.info.modo === 'setup' || !mesmo(anterior.get(relNegocio), pacote.get(relNegocio))) {
    conferirNegocio(dados, negocio, anterior.get(relNegocio), pacote.get(relNegocio));
  }
  pacote.set(TIME + '/team.html', readFileSync(join(s.pacote, TIME, 'team.html')));
  const esperados = new Set();
  for (const a of dados.agents) {
    esperados.add(TIME + '/' + a.id + '.md');
    if (dados.ferramentas.includes('codex')) esperados.add('.codex/agents/team_' + a.id.replaceAll('-', '_') + '.toml');
    if (dados.ferramentas.includes('claude')) esperados.add('.claude/agents/team-' + a.id + '.md');
  }
  const alteracoes = [];
  for (const rel of new Set([...anterior.keys(), ...pacote.keys()])) {
    const antes = anterior.get(rel), depois = pacote.get(rel);
    if (mesmo(antes, depois)) continue;
    if (!/^[.]agents\/team\/(team\.(md|json|html)|negocio\.md|historico\.md)$/.test(rel)) {
      if (depois && !esperados.has(rel)) falha('Unexpected role or adapter: ' + rel);
      if (!depois && esperados.has(rel)) falha('Missing file: ' + rel);
    }
    alteracoes.push({ rel, path: caminho(raiz, rel), antes, depois });
  }
  // Se o conteúdo do JSON for o mesmo, ainda assim ele precisa vir depois de um papel modificado.
  const dadosRel = TIME + '/team.json';
  if (!alteracoes.some(x => x.rel === dadosRel) && alteracoes.some(x => x.rel.startsWith(TIME + '/') && x.rel.endsWith('.md'))) {
    alteracoes.push({ rel: dadosRel, path: caminho(raiz, dadosRel), antes: anterior.get(dadosRel), depois: pacote.get(dadosRel) });
  }
  const ajustes = permissoes(raiz, s, dados, alteracoes);
  const antes = lido(exclude);
  const atual = antes?.toString('utf8') ?? '';
  const faltam = exclusoes(raiz).filter(l => !atual.split(/\r?\n/).includes(l));
  if (ajustes) {
    // Também proteger os arquivos temporários no caso de interrupção.
    for (const sufixo of ['', '.*.tmp', '.*.tmp.original']) {
      const regra = '/' + AJUSTES + sufixo;
      if (!atual.split(/\r?\n/).includes(regra)) faltam.push(regra);
    }
  }
  if (faltam.length) {
    const depois = Buffer.from(atual + (atual && !atual.endsWith('\n') ? '\n' : '') + faltam.join('\n') + '\n');
    alteracoes.unshift({ rel: 'info/exclude', path: exclude, antes, depois });
  }
  alteracoes.sort((a,b) => Number(a.rel === dadosRel) - Number(b.rel === dadosRel));
  const assinatura = hash(JSON.stringify([assinaturaInstalacao(s, pacote, rascunho, ajustes), hash(antes ?? ''),
    alteracoes.map(x => [x.rel, x.depois && hash(x.depois)]).sort()]));
  return { assinatura, alteracoes, resumo: { estado: 'prepared', raiz, adicionaAoExclude: faltam,
    ...(ajustes && { permissoes: ajustes.adicionar }),
    gravar: alteracoes.filter(x => x.depois).map(x => x.rel), remover: alteracoes.filter(x => !x.depois).map(x => x.rel) } };
}

function substituir(path, antes, depois, aoAplicar) {
  const conferir = alvo => {
    if (existe(alvo)?.isSymbolicLink() || !mesmo(lido(alvo), antes)) falha('File changed: ' + path);
  };
  conferir(path);
  const temp = path + '.' + randomUUID() + '.tmp';
  const anterior = temp + '.original';
  if (depois) writeFileSync(temp, depois, { flag: 'wx', mode: existe(path)?.mode ?? 0o600 });
  let movido = false;
  try {
    if (antes) {
      // Conferir o arquivo realmente retirado, inclusive uma edição durante a escrita.
      renameSync(path, anterior);
      movido = true;
      conferir(anterior);
    }
    // Um novo arquivo que chegar nesse intervalo não pode ser sobrescrito.
    if (depois) linkSync(temp, path);
    // A alteração já aconteceu, mesmo se a limpeza dos temporários falhar.
    aoAplicar?.();
  } catch (e) {
    if (movido) {
      try { linkSync(anterior, path); }
      catch { falha(e.message + '\nRecover original: ' + anterior); }
      unlinkSync(anterior);
    }
    throw e;
  } finally {
    if (depois) unlinkSync(temp);
  }
  if (movido) unlinkSync(anterior);
}

function instalar(proj, s, plano) {
  const backup = mkdtempSync(join(s.dir, 'backup-'));
  const feitos = [], criadas = [];
  for (const x of plano.alteracoes) if (x.antes) guardar(join(backup, x.rel), x.antes);
  guardar(join(backup, 'plano.json'), JSON.stringify(plano.resumo));
  try {
    for (const x of plano.alteracoes) {
      const pastas = [];
      for (let p = dirname(x.path); !existe(p); p = dirname(p)) pastas.unshift(p);
      for (const p of pastas) { mkdirSync(p, { mode: 0o700 }); criadas.push(p); }
      if (x.rel === AJUSTES) {
        for (const sufixo of ['', '.check.tmp', '.check.tmp.original']) {
          if (!git(proj.raiz, 'check-ignore', '--', AJUSTES + sufixo)) falha('Claude settings must stay private.');
        }
      }
      x.original = existe(x.path);
      substituir(x.path, x.antes, x.depois, () => feitos.push(x));
    }
    return { ...verificar(proj, s, true), backup };
  } catch (e) {
    const falhas = [];
    for (const x of feitos.reverse()) {
      try {
        substituir(x.path, x.depois, x.antes);
        if (x.original) {
          chmodSync(x.path, x.original.mode & 0o777);
          utimesSync(x.path, x.original.atimeMs / 1000, x.original.mtimeMs / 1000);
        }
      } catch { falhas.push(x.rel); }
    }
    for (const p of criadas.reverse()) try { rmdirSync(p); } catch { falhas.push(p); }
    falha(e.message + '\nBackup: ' + backup + (falhas.length ? '\nCheck rollback: ' + falhas.join(', ') : ''));
  }
}

function anotar(raiz, entrada, corrigir) {
  if (!existsSync(caminho(raiz, TIME + '/team.md'))) falha('No team. Use setup.');
  const item = ler(entrada).trim();
  validarEstrutura(item);
  const separar = texto => texto.split(/(?=^## (?:Retro )?\d{4}-\d\d-\d\d )/m);
  const atual = historico(raiz);
  for (const path of atual.arquivos) {
    const antes = lido(path);
    const partes = separar(antes.toString('utf8'));
    const indice = partes.findIndex(x => titulo(x) === titulo(item));
    if (indice < 0) continue;
    if (partes[indice].trim() === item) return { estado: 'unchanged', arquivos: atual.arquivos };
    if (!corrigir) falha('Entry exists. Review it before using --corrigir.');
    partes[indice] = item + (indice === partes.length - 1 ? '\n' : '\n\n');
    substituir(path, antes, Buffer.from(partes.join('')));
    return { estado: 'corrected', path };
  }
  if (corrigir) falha('No matching entry to correct.');
  validarEntrada(item);
  for (const rel of [HIST, LOCAL]) {
    const path = caminho(raiz, rel);
    if (rel === LOCAL && !git(raiz, 'check-ignore', '--', rel)) falha('Local history must be ignored by Git.');
    const antes = lido(path);
    try {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const fim = Buffer.from((antes?.length ? '\n\n' : '') + item + '\n');
      substituir(path, antes, Buffer.concat([antes ?? Buffer.alloc(0), fim]));
      return { estado: 'recorded', path };
    } catch (e) {
      if (rel !== HIST || !['EACCES','EPERM','EROFS'].includes(e.code)) throw e;
    }
  }
}

// Entrada única do painel visual. A retomada nunca repete abertura:
// esse passo apaga as escolhas anteriores e consome resposta.txt.
async function painel(proj, s) {
  const { modo } = s.info;
  let pagina;
  if (modo === 'show') {
    pagina = mostrar(proj, s).pagina;
  } else {
    pagina = caminho(s.dir, modo + '.html');
    const hist = caminho(s.dir, 'historico.json');
    if (!existe(hist)) {
      if (existe(pagina) || existe(caminho(s.dir, 'resposta.txt'))) falha('Incomplete session. Check the draft before opening.');
      execFileSync(process.execPath, [join(dirname(montar), 'passo.mjs'), 'abertura', '--skill', modo], {
        cwd: proj.checkout, env: { ...process.env, SAIDA: s.dir }, encoding: 'utf8', stdio: 'pipe',
      });
    } else {
      const h = json(hist);
      if (!h.codex || h.skill !== modo || !h.passos?.length) falha('Invalid panel history.');
    }
  }
  return { estado: 'listening', modo, url: await iniciarPainel(pagina) };
}

function main() {
  const [acao, arg, ...flags] = process.argv.slice(2);
  const proj = projeto();
  if (acao === 'preparar') return preparar(proj, arg);
  if (acao === 'historico') return historico(proj.raiz);
  if (acao === 'anotar') return anotar(proj.raiz, arg, flags.includes('--corrigir'));
  if (!['negocio','conferir','pronto','instalar','verificar','mostrar','painel'].includes(acao)) falha('Expected preparar, painel, mostrar, negocio, conferir, pronto, instalar, verificar, historico or anotar.');
  const s = sessao(proj, arg);
  if (acao === 'painel') return painel(proj, s);
  if (acao === 'mostrar') return mostrar(proj, s);
  if (s.info.modo === 'show') falha('Show only allows a preview.');
  if (acao === 'verificar') return verificar(proj, s);
  if (acao === 'instalar' && !flags.includes('--aprovado')) falha('Approval required.');
  if (existsSync(caminho(s.dir, 'instalado.json'))) {
    if (acao === 'instalar') return verificar(proj, s);
    falha('Session already installed. Prepare a new draft.');
  }
  if (acao === 'negocio') return prepararNegocio(s);
  const plano = planejar(proj, s, acao === 'conferir');
  const recibo = caminho(s.dir, 'preparado.json');
  if (acao === 'conferir') {
    const registro = { assinatura: plano.assinatura };
    substituir(recibo, lido(recibo), Buffer.from(JSON.stringify(registro)));
    return plano.resumo;
  }
  if (!existsSync(recibo) || json(recibo).assinatura !== plano.assinatura) falha('Run conferir and review the current package first.');
  if (acao === 'pronto') return plano.resumo;
  if (plano.resumo.remover.length && !flags.includes('--remover')) falha('Review removals and explicitly approve them first.');
  if (plano.resumo.permissoes?.length && !flags.includes('--permissoes')) {
    falha('Review exact permissions and approve them separately before installation.');
  }
  return instalar(proj, s, plano);
}
try { console.log(JSON.stringify(await main())); }
catch (e) { console.error(e.stderr?.trim() || e.message); process.exitCode = 1; }
