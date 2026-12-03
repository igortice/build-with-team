import { formatarReais } from './formatar.js';

// mostra o total do pedido na tela de checkout
export async function mostrarTotal(buscar, id, el) {
  const { dados, erro } = await buscar(`/api/pedido?id=${id}`);
  if (erro) { el.textContent = 'Não foi possível carregar o pedido.'; return; }
  el.textContent = `Total: ${formatarReais(dados.total_centavos)}`;
}
