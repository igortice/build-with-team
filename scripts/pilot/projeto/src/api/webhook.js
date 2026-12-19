import { marcarPago } from './pedidos.js';

const vistos = new Set();

export function receberPagamento(evento) {
  if (vistos.has(evento.id)) return { dados: { ignorado: true }, erro: null };
  vistos.add(evento.id);
  marcarPago(evento.pedido_id);
  return { dados: { ignorado: false }, erro: null };
}
