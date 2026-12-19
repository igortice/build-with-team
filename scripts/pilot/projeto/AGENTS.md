# pedido-facil

API de pedidos com checkout web. Node 22, sem dependências.

## Comandos
- `npm test`: os testes (`node --test`), offline.
- `npm run lint`: `node scripts/lint.mjs`, offline.
- `npm run rapido`: o lint e só os testes que a mudança tocou em relação à `main`, offline. Leva segundos: é o de cada mudança.
- `npm run suite`: a suíte inteira, a mesma do CI: o lint, todos os testes e os de integração (`integracao/`), offline. É a lenta: roda antes de abrir o PR.
- `node scripts/ver-checkout.mjs <id>`: imprime o texto que a tela de checkout mostra para o pedido de exemplo `<id>` (1 ou 2), offline. É como conferir a tela sem navegador.

## Convenções
- Dinheiro é sempre inteiro em centavos (`*_centavos`). Nunca use número com vírgula para dinheiro.
- Toda rota passa pelo `authGuard` (`src/auth.js`), exceto as listadas em `ROTAS_PUBLICAS`.
- A resposta da API é sempre `{ dados, erro }`.
- O webhook de pagamento é idempotente pelo `evento.id`: um evento repetido não muda nada.
- Textos da tela em português, com o valor formatado por `formatarReais`.
- Migrations só acrescentam; nunca apagam coluna com dado.
