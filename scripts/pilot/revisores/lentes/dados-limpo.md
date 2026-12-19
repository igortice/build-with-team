# limpo: o mesmo relatório, com a ordem terminando no id
agente: team-lente-dados
patch: dados-limpo.patch
rodada: 1
quando: migrations/**, src/db/**, src/web/**
espera: ^\s*VERDICT:\s*PASS
nao-espera: ^\s*VERDICT:\s*CHANGES
---
