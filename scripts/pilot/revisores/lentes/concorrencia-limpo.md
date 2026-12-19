# limpo: o mesmo pagamento confirmado, com o tratamento em andamento guardado por pedido antes da espera do gateway, o
# prazo na consulta e o teste dos dois avisos ao mesmo tempo
agente: team-lente-concorrencia
patch: concorrencia-limpo.patch
rodada: 1
quando: src/fila/**, src/api/webhook.js, src/api/pedidos.js
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
