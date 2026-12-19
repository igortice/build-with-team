import { authGuard } from '../auth.js';
import { resumoPedido } from './pedidos.js';
import { receberPagamento } from './webhook.js';

const ROTAS = {
  'GET /api/saude': () => ({ dados: { ok: true }, erro: null }),
  'GET /api/pedido': (req) => resumoPedido(req.consulta.id),
  'POST /api/webhook/pagamento': (req) => receberPagamento(req.corpo),
};

export function tratar(req) {
  const bloqueio = authGuard(req);
  if (bloqueio) return bloqueio;
  const rota = ROTAS[`${req.metodo} ${req.caminho}`];
  if (!rota) return { status: 404, corpo: { dados: null, erro: 'rota não existe' } };
  return { status: 200, corpo: rota(req) };
}
