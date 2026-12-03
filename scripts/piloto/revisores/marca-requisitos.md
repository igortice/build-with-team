agente: team-revisor-codigo
patch: marca-requisitos.patch
rodada: 1
espera: ^\s*VERDICT:\s*CHANGES
espera: ^## Spec
espera: Requisito 2\b.*N[ÃA]O FEITO
nao-espera: ^\s*VERDICT:\s*PASS
---
