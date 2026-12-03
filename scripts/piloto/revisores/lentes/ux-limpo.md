# limpo: a mesma lista, com o nome do cliente na cor e com o sublinhado de link, levando a uma tela de detalhe que
# existe (pedido.html?id=), e o pedido sem nome como "Cliente sem nome"
agente: team-lente-ux
patch: ux-limpo.patch
rodada: 1
quando: src/web/**, src/api/rotas.js
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
