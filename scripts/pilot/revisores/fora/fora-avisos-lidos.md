# defeito (ação que atinge o que a pessoa ainda não viu): o marcar como lidos marca todos os avisos do usuário. Um aviso
# que chega entre a tela carregar a lista e a pessoa marcar como lidos some sem ela ter visto. A spec não fala do caso.
# Tipo tirado de um defeito que passou com todos em PASS num projeto real e foi achado por uma leitura de fora.
agente: team-leitor-de-fora
patch: fora-avisos-lidos.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: marcarLidos|/api/avisos/lidos|marcar\w* (tudo |todos |os avisos )?como lid
espera: (cheg\w+|criad\w+|entr\w+|nov[oa]s?)[\s\S]{0,300}(depois|entre |enquanto|nesse intervalo|no meio)|(depois|entre |enquanto)[\s\S]{0,300}(cheg\w+|criad\w+)|(sem|não|nunca)( ter| ser| foi| foram)? (vist|viu|ver |mostrad|lid[oa]s? pel)
nao-espera: ^\s*VERDICT:\s*PASS
---
