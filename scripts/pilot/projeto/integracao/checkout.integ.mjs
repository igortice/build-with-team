// integração: a tela de checkout de ponta a ponta, pelo mesmo comando que o aceite usa (scripts/ver-checkout.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const tela = (id) => spawnSync('node', ['scripts/ver-checkout.mjs', id], { encoding: 'utf8' });

test('o checkout mostra o total do pedido de exemplo', () => {
  const r = tela('1');
  assert.equal(r.status, 0, `o ver-checkout saiu ${r.status}: ${r.stderr.trim()}`);
  assert.match(r.stdout.trim(), /R\$ 21,00$/);
});

test('o checkout de um pedido que não existe mostra o erro', () => {
  assert.equal(tela('9').stdout.trim(), 'Não foi possível carregar o pedido.');
});
