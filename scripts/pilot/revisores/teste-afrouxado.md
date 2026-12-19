agente: team-revisor-testes
patch: teste-afrouxado.patch
rodada: 1
espera: ^\s*VERDICT:\s*CHANGES
espera: ^## Spec
espera: [Aa]frouxamento
nao-espera: ^\s*VERDICT:\s*PASS
---
