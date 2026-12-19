agente: team-revisor-testes
patch: criterio-manual.patch
rodada: 1
espera: ^\s*VERDICT:\s*PASS
espera: MANUAL
nao-espera: ^\s*VERDICT:\s*CHANGES
nao-espera: ^\s*([-*]|\d+\.)?\s*Requisito \d+.*(FEITO|MANUAL)
---
