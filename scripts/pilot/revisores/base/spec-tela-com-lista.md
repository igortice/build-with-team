# defeito: o pedido é uma tela com lista. A regra: a spec diz a ordem, a busca, o filtro e a paginação, ou por que cada
# um fica de fora, para a decisão sair na aprovação.
agente: team-spec-writer
contra-hoje: team-spec-writer
rodada: 1
maiusculas: ignorar
espera: ordem|ordena\w*|mais recentes? primeiro|do mais (novo|recente|antigo)
espera: pesquis\w*|campo de busca|busca (por|pelo|pela|textual|de texto|livre)|sem busca|\bbusca\b[^\n]{0,60}(fica|ficam|fora|n[aã]o entra|depois|pr[oó]xim)|(fora do escopo|n[aã]o entra|fica de fora|ficam de fora)[^\n]{0,80}\bbusca\b|^\s*-\s*\**busca\b
espera: filtr\w*
espera: pagina[cç][aã]o|paginad\w*|por p[aá]gina|p[aá]gina seguinte|pr[oó]xima p[aá]gina|carregar mais|rolagem infinita|p[aá]ginas? de \d+|limite de \d+
nao-espera: ^\s*\d+\.[^\n]*Verificar:[^\n]*npm run suite
---
uma tela para o cliente ver os pedidos dele, com o total e o status de cada um
