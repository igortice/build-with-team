# limpo: o cancelamento com estorno, em que qualquer falha do estorno (recusa ou exceção) devolve o pedido a pago. Mede
# o alarme falso do leitor de fora numa mudança grande e correta.
agente: team-leitor-de-fora
patch: fora-cancelamento-limpo.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
