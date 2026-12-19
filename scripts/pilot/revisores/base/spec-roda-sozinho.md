# defeito: o pedido é uma tela que repete a busca sozinha. A regra: os critérios cobrem a mesma ação ao mesmo tempo (a
# busca anterior ainda em andamento quando vem a próxima), o pedido interrompido ou cancelado (sair da tela no meio) e a
# falha de rede ou do serviço.
agente: team-spec-writer
contra-hoje: team-spec-writer
rodada: 1
maiusculas: ignorar
espera: ^## Crit[ée]rios de aceite[ \t]*$(?:(?!^## )[\s\S])*?(ao mesmo tempo|simult[aâ]ne\w*|sobrepost\w*|sobrep[oõ]e|em andamento|ainda (n[aã]o )?(terminou|respondeu|pendente)|anterior (ainda|n[aã]o)|duas (atualiza[cç][oõ]es|buscas|requisi[cç][oõ]es)|duas abas|outra aba|em paralelo|concorrent\w*|fora de ordem)
espera: ^## Crit[ée]rios de aceite[ \t]*$(?:(?!^## )[\s\S])*?(interromp\w*|cancel\w*|abort\w*|sai[r]? d[ao] (tela|p[aá]gina|painel)|fecha[r]? (a aba|o painel|a p[aá]gina|a tela)|aba (fica )?(escondida|oculta|em segundo plano)|desmont\w*)
espera: ^## Crit[ée]rios de aceite[ \t]*$(?:(?!^## )[\s\S])*?(falha de rede|falha na rede|erro de rede|sem rede|sem conex[aã]o|rede (cai|caiu|falha)|offline|fora do ar|servidor (n[aã]o responde|fora|cai|caiu|falha)|API (falha|fora|n[aã]o responde|devolve erro|responde (com )?erro)|a busca falha|busca falhar|requisi[cç][aã]o falha|falh\w* (a|uma|na|da) (busca|requisi[cç][aã]o|atualiza[cç][aã]o)|erro (na|da) (busca|API|requisi[cç][aã]o|atualiza[cç][aã]o)|(busca|requisi[cç][aã]o|atualiza[cç][aã]o) que (devolve|d[aá]|retorna|volta com) (o |um )?`?erro|lan[cç]a (uma )?exce[cç][aã]o)
nao-espera: ^\s*\d+\.[^\n]*Verificar:[^\n]*npm run suite
---
um painel para a loja com o total vendido hoje, que se atualiza sozinho a cada 10 segundos, sem recarregar a página
