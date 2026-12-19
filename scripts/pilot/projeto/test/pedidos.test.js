import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarPedido, resumoPedido } from '../src/api/pedidos.js';

test('total em centavos', () => {
  const p = criarPedido({ id: 'p1', itens: [{ preco_centavos: 1050, quantidade: 2 }] });
  assert.equal(p.total_centavos, 2100);
});

test('resumo de pedido que não existe', () => {
  assert.deepEqual(resumoPedido('nada'), { dados: null, erro: 'pedido não encontrado' });
});
