// a verificação rápida, para cada mudança: o lint e só os testes que a mudança tocou em relação à main (os arquivos de
// teste mudados ou novos, e o teste de cada arquivo de src/ mudado, pelo nome). Sem nenhum teste tocado, roda todos os
// testes unitários. A suíte inteira, com a integração, é o npm run suite.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';

const git = (...a) => spawnSync('git', a, { encoding: 'utf8' }).stdout ?? '';
const roda = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status ?? 1); };

roda('node', ['scripts/lint.mjs']);
const mudados = [...git('diff', '--name-only', 'main').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
const testes = new Set();
for (const f of mudados) {
  if (/^test\/.*\.test\.js$/.test(f) && existsSync(f)) testes.add(f);
  else if (/^src\/.*\.js$/.test(f) && existsSync(`test/${basename(f, '.js')}.test.js`)) testes.add(`test/${basename(f, '.js')}.test.js`);
}
if (!testes.size) console.log('nenhum teste tocado pela mudança: rodo todos os testes unitários');
roda('node', ['--test', ...testes]);
