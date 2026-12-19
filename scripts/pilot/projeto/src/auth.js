export const ROTAS_PUBLICAS = ['GET /api/saude', 'POST /api/webhook/pagamento'];

export function authGuard(req) {
  const chave = `${req.metodo} ${req.caminho}`;
  if (ROTAS_PUBLICAS.includes(chave)) return null;
  if (!req.usuario) return { status: 401, corpo: { dados: null, erro: 'não autenticado' } };
  return null;
}
