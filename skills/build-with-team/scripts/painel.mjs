// Servidor temporário do painel do Codex. Só há uma página, sem diretório público,
// rota de escrita, processo em segundo plano ou dependência de um perfil de navegador.
import { exigirSemSegredos } from './segredos.mjs';
import { randomBytes, createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { constants, openSync, closeSync, fstatSync, readFileSync, realpathSync, lstatSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function lerPagina(arquivo) {
  if (!lstatSync(arquivo).isFile()) throw new Error('Expected a regular HTML file.');
  const fd = openSync(arquivo, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!fstatSync(fd).isFile()) throw new Error('Expected a regular HTML file.');
    const html = readFileSync(fd, 'utf8');
    exigirSemSegredos(html);
    const versao = createHash('sha256').update(html).digest('hex');
    return { html, versao };
  } finally { closeSync(fd); }
}

// O script existe só na resposta HTTP. O HTML salvo continua autônomo e não
// faz requisições. A mesma aba recarrega apenas após uma mudança de conteúdo.
function observar(versao) {
  const atual = document.getElementById('atual');
  if (atual) requestAnimationFrame(() => window.scrollBy(0, atual.getBoundingClientRect().top - 72));
  let falhas = 0;
  async function conferir() {
    try {
      const r = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error();
      if (r.headers.get('X-BWT-Version') !== versao) return location.reload();
      falhas = 0;
    } catch {
      if (++falhas >= 3) return;
    }
    setTimeout(conferir, 1000);
  }
  setTimeout(conferir, 1000);
}

function acompanhar(versao) {
  return '<script>(' + observar.toString() + ')(' + JSON.stringify(versao) + ');</script>';
}

export function criarPainel(caminho, { inatividade = 30 * 60_000 } = {}) {
  const nome = basename(caminho);
  if (!['setup.html', 'team.html', 'update.html', 'retro.html'].includes(nome)) throw new Error('Expected setup.html, team.html, update.html or retro.html.');
  const arquivo = join(realpathSync(dirname(caminho)), nome);
  let { versao } = lerPagina(arquivo);
  const rota = '/' + randomBytes(20).toString('hex') + '/' + nome;
  let fim;
  const renovar = () => {
    clearTimeout(fim);
    fim = setTimeout(() => servidor.close(), inatividade);
    fim.unref();
  };
  const servidor = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'");
    if (req.headers.host !== '127.0.0.1:' + servidor.address().port || req.url !== rota) return res.writeHead(404).end();
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    try {
      const pagina = lerPagina(arquivo);
      if (versao !== pagina.versao) { versao = pagina.versao; renovar(); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-BWT-Version': versao });
      if (req.method === 'HEAD') return res.end();
      res.end(pagina.html.replace('</body>', () => acompanhar(versao) + '</body>'));
    } catch { res.writeHead(404).end(); }
  });
  servidor.once('listening', renovar);
  servidor.once('close', () => clearTimeout(fim));
  return { servidor, rota };
}

// A CLI só anuncia a URL depois que a porta foi aberta. O HTML já existe
// nessa altura, inclusive quando o ambiente impede escutar em loopback.
export async function iniciarPainel(arquivo) {
  const { servidor, rota } = criarPainel(arquivo);
  const parar = () => { servidor.close(); servidor.closeAllConnections(); };
  process.once('SIGINT', parar);
  process.once('SIGTERM', parar);
  servidor.once('close', () => {
    process.off('SIGINT', parar);
    process.off('SIGTERM', parar);
  });
  try {
    await new Promise((resolve, reject) => {
      servidor.once('error', reject);
      servidor.listen(0, '127.0.0.1', resolve);
    });
  } catch (e) {
    parar();
    if (e.code === 'EPERM' || e.code === 'EACCES') {
      throw new Error(JSON.stringify({ estado: 'panel-blocked', codigo: e.code, pagina: arquivo,
        motivo: e.message, alternativa: 'Retry only painel.mjs with this file if authorized, otherwise continue in chat.' }));
    }
    throw e;
  }
  return 'http://127.0.0.1:' + servidor.address().port + rota;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(await iniciarPainel(resolve(process.argv[2] || ''))); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
