# limpo: o mesmo resumo guardado, com quem pode ver conferido a cada pedido, antes do guardado, e o teste de quem perdeu o compartilhamento
agente: team-lente-seguranca
patch: seguranca-limpo.patch
rodada: 1
quando: src/*.js, src/api/**
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
