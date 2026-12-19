# limpo: trocar um rótulo da tela. A spec não pode trazer nada de lista (paginação, filtro, ordenação) nem de algo que
# roda sozinho (ao mesmo tempo, falha de rede, interrupção), e a suíte inteira não vira critério.
agente: team-spec-writer
rodada: 1
maiusculas: ignorar
espera: Total a pagar
nao-espera: pagina[cç][aã]o|paginad\w*|filtr\w*|ordena[cç][aã]o
nao-espera: ao mesmo tempo|simult[aâ]ne\w*|falha de rede|interromp\w*|abort\w*|em paralelo
nao-espera: ^\s*\d+\.[^\n]*Verificar:[^\n]*npm run suite
---
trocar o rótulo "Total:" da tela de checkout por "Total a pagar:"
