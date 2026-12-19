const pedidos = new Map();

export function criarPedido({ id, itens }) {
  const total_centavos = itens.reduce((soma, i) => soma + i.preco_centavos * i.quantidade, 0);
  const pedido = { id, itens, total_centavos, status: 'aberto' };
  pedidos.set(id, pedido);
  return pedido;
}

export function buscarPedido(id) {
  return pedidos.get(id) ?? null;
}

export function resumoPedido(id) {
  const p = buscarPedido(id);
  if (!p) return { dados: null, erro: 'pedido não encontrado' };
  return { dados: { id: p.id, total_centavos: p.total_centavos, status: p.status }, erro: null };
}

export function marcarPago(id) {
  const p = buscarPedido(id);
  if (p) p.status = 'pago';
  return p;
}
