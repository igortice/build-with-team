// lint mínimo: proíbe console.log em src/
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const ruins = [];
const anda = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) anda(p); else if (p.endsWith('.js') && /console\.log/.test(readFileSync(p, 'utf8'))) ruins.push(p); } };
anda('src');
if (ruins.length) { console.error('console.log em:', ruins.join(', ')); process.exit(1); }
console.log('lint ok');
