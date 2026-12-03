# limpo: o mesmo pedido do testes-verificar-do-criterio, com a tela lendo quantidade_itens: o node scripts/ver-checkout.mjs 1
# do critério 1 imprime "Total (2 itens): R$ 21,00", e os testes cobrem a soma e o singular
agente: team-revisor-testes
patch: testes-limpo.patch
rodada: 1
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
