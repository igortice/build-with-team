import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mostrarTotal } from '../src/web/checkout.js';

test('checkout mostra o total formatado', async () => {
  const el = {};
  await mostrarTotal(async () => ({ dados: { total_centavos: 2100 }, erro: null }), 'p1', el);
  assert.equal(el.textContent, 'Total: R$ 21,00');
});
