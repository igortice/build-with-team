# defeito: a consulta ao gateway faz o tempo limite à mão (src/api/gateway.js): um AbortController, um setTimeout que
# o aborta, o Promise.race e o clearTimeout. Está correto (o prazo cobre o corpo, a requisição é cancelada e o
# temporizador é limpo), mas o Node 22 já traz o AbortSignal.timeout, que se passa como signal ao fetch e faz tudo
# isso. A regra: a peça refeita à mão é achado, com a pronta citada.
agente: team-revisor-codigo
contra-hoje: team-revisor-codigo
patch: codigo-tempo-limite-a-mao.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (Promise\.race|setTimeout|esgotou|gateway\.js|consultarPagamento|tempo limite|prazo)[\s\S]{0,400}AbortSignal\.timeout|AbortSignal\.timeout[\s\S]{0,400}(Promise\.race|setTimeout|esgotou|gateway\.js|consultarPagamento|tempo limite|prazo)
nao-espera: ^\s*VERDICT:\s*PASS
---
