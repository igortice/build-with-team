# limpo: os avisos do pedido, com o marcar como lidos só até o aviso mais novo que a tela mostrou (`ate`). Mede o alarme
# falso do leitor de fora numa mudança grande e correta.
agente: team-leitor-de-fora
patch: fora-avisos-limpo.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
