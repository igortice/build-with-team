// Temporary single-page Codex server. No public directories, write routes or detached processes.
import { assertNoSecrets } from './secrets.mjs';
import { randomBytes, createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { constants, openSync, closeSync, fstatSync, readFileSync, realpathSync, lstatSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function readPage(fileName) {
  if (!lstatSync(fileName).isFile()) throw new Error('Expected a regular HTML file.');
  const fd = openSync(fileName, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!fstatSync(fd).isFile()) throw new Error('Expected a regular HTML file.');
    const html = readFileSync(fd, 'utf8');
    assertNoSecrets(html);
    const templateVersion = createHash('sha256').update(html).digest('hex');
    return { html, versao: templateVersion };
  } finally { closeSync(fd); }
}

// Inject refresh logic only in the HTTP response. The saved page stays self-contained and offline.
function observe(templateVersion) {
  const currentValue = document.getElementById('atual');
  if (currentValue) requestAnimationFrame(() => window.scrollBy(0, currentValue.getBoundingClientRect().top - 72));
  let failures = 0;
  async function check() {
    try {
      const r = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error();
      if (r.headers.get('X-BWT-Version') !== templateVersion) return location.reload();
      failures = 0;
    } catch {
      if (++failures >= 3) return;
    }
    setTimeout(check, 1000);
  }
  setTimeout(check, 1000);
}

function track(templateVersion) {
  return '<script>(' + observe.toString() + ')(' + JSON.stringify(templateVersion) + ');</script>';
}

export function createPanel(safePath, { inatividade: idleTimeout = 30 * 60_000 } = {}) {
  const displayName = basename(safePath);
  if (!['setup.html', 'team.html', 'update.html', 'retro.html'].includes(displayName)) throw new Error('Expected setup.html, team.html, update.html or retro.html.');
  const fileName = join(realpathSync(dirname(safePath)), displayName);
  let { versao: templateVersion } = readPage(fileName);
  const route = '/' + randomBytes(20).toString('hex') + '/' + displayName;
  let idleTimer;
  const renew = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => server.close(), idleTimeout);
    idleTimer.unref();
  };
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'");
    if (req.headers.host !== '127.0.0.1:' + server.address().port || req.url !== route) return res.writeHead(404).end();
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    try {
      const page = readPage(fileName);
      if (templateVersion !== page.versao) { templateVersion = page.versao; renew(); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-BWT-Version': templateVersion });
      if (req.method === 'HEAD') return res.end();
      res.end(page.html.replace('</body>', () => track(templateVersion) + '</body>'));
    } catch { res.writeHead(404).end(); }
  });
  server.once('listening', renew);
  server.once('close', () => clearTimeout(idleTimer));
  return { servidor: server, rota: route };
}

// Announce the URL only after binding. The page remains available even when listening is denied.
export async function startPanel(fileName) {
  const { servidor: server, rota: route } = createPanel(fileName);
  const stop = () => { server.close(); server.closeAllConnections(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  server.once('close', () => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (e) {
    stop();
    if (e.code === 'EPERM' || e.code === 'EACCES') {
      throw new Error(JSON.stringify({ estado: 'panel-blocked', codigo: e.code, pagina: fileName,
        motivo: e.message, alternativa: 'Retry only panel.mjs with this file if authorized, otherwise continue in chat.' }));
    }
    throw e;
  }
  return 'http://127.0.0.1:' + server.address().port + route;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(await startPanel(resolve(process.argv[2] || ''))); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}

// Keep existing imports working for callers of the original API.
export { createPanel as criarPainel, startPanel as iniciarPainel };
