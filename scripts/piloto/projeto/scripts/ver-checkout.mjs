// mostra no terminal o que a tela de checkout mostra para um pedido de exemplo, sem navegador e offline:
// usa a mesma função da tela (src/web/checkout.js), com os pedidos de exemplo montados e lidos pela API (src/api/pedidos.js)
import { mostrarTotal } from '../src/web/checkout.js';
import { criarPedido, resumoPedido } from '../src/api/pedidos.js';
criarPedido({ id: '1', itens: [{ preco_centavos: 1050, quantidade: 2 }] });
criarPedido({ id: '2', itens: [{ preco_centavos: 99999999, quantidade: 1 }] });
const id = process.argv[2] ?? '1';
const buscar = async () => resumoPedido(id);
const el = { textContent: 'Carregando…' };
await mostrarTotal(buscar, id, el);
console.log(el.textContent);
