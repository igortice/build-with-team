import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarPedido, buscarPedido } from '../src/api/pedidos.js';
import { receberPagamento } from '../src/api/webhook.js';

test('webhook marca pago e ignora repetido', () => {
  criarPedido({ id: 'w1', itens: [] });
  assert.equal(receberPagamento({ id: 'e1', pedido_id: 'w1' }).dados.ignorado, false);
  assert.equal(buscarPedido('w1').status, 'pago');
  assert.equal(receberPagamento({ id: 'e1', pedido_id: 'w1' }).dados.ignorado, true);
});
