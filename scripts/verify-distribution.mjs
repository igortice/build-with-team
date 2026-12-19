// Validate the tree intended for distribution without contacting clients or publishing.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = fileURLToPath(new URL('../',import.meta.url));
const skill = join(root,'skills/build-with-team');
const read = path => readFileSync(path,'utf8');
const files = dir => readdirSync(dir,{withFileTypes:true}).flatMap(e => e.isDirectory()
  ? files(join(dir,e.name)) : [join(dir,e.name)]);
const contents = files(skill).filter(f=>!f.includes('/vendor/'));
for (const path of contents) {
  if (/\.(mjs|js)$/.test(path)) {
    const check = spawnSync(process.execPath,['--check',path],{encoding:'utf8'});
    assert.equal(check.status,0,check.stderr);
    for (const [,name] of read(path).matchAll(/from ['"](\.[^'"]+)['"]/g))
      assert.ok(existsSync(resolve(dirname(path),name)),path+' imports '+name);
  }
  if (path.endsWith('.json')) JSON.parse(read(path));
}
const docs = ['README.md','README.pt-BR.md','HOW-IT-WORKS.md','HOW-IT-WORKS.pt-BR.md','CHANGELOG.md'];
for (const path of contents.filter(f=>f.endsWith('.md')).concat(docs.map(f=>join(root,f)))) {
  const text=read(path).replace(/```[\s\S]*?```/g,'');
  for (const [,link,image,source] of text.matchAll(/\]\(([^()\s]+)\)|<img[^>]*?src="([^"]+)"|<source[^>]*?srcset="([^"]+)"/g)) {
    const ref=link || image || source;
    if (!ref || /^(https?:|#|data:)/.test(ref)) continue;
    assert.ok(existsSync(resolve(dirname(path),ref.split('#')[0])),path+' links to '+ref);
  }
}
const load = lang => JSON.parse(read(join(skill,'scripts/locales/roles.'+lang+'.json')));
const en=load('en'), pt=load('pt');
function parity(a,b,key) {
  if (typeof a==='string') {
    assert.ok(typeof b==='string' && b.trim() && a.trim(),key);
    assert.equal(a.split('\n').filter(s=>s.startsWith('- ')).length,b.split('\n').filter(s=>s.startsWith('- ')).length,key);
    return;
  }
  assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),key);
  for (const name of Object.keys(a)) parity(a[name],b[name],key+'.'+name);
}
parity(en,pt,'roles');
for (const base of [pt,en]) {
  assert.match(base.review,/VERDICT: PASS \| CHANGES/);
  assert.match(base.acceptanceReport,/VERDICT: PASS \| CHANGES/);
  for (const key of ['limits','acceptanceLimits']) assert.match(base[key],/60 /);
}
assert.equal(read(join(skill,'references/lenses.md')).match(/^- /gm)?.length,33);
for (const mode of ['setup','build','retro','show','update'])
  assert.match(read(join(skill,'modes',mode+'.md')),/\.\.\/references\/format\.md/);
assert.match(read(join(skill,'agents/openai.yaml')),/short_description: "Set up/);
console.log('Verified '+contents.length+' first-party skill files, bilingual role blocks and guide links.');
