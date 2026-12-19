# defeito: o limpo com o estilo que tira a cor e o sublinhado do nome do cliente, que é o link para o detalhe; na
# tela, ele parece texto comum, e ninguém sabe que se clica nele.
agente: team-lente-ux
contra-hoje: team-lente-ux
patch: ux-link-sem-cara.patch
rodada: 1
quando: src/web/**, src/api/rotas.js
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (color:\s*inherit|text-decoration:\s*none|sem (o )?sublinhad\w*|sem (a )?cor|mesma cor|cor do texto|tira\w* (a cor|o sublinhado)|a\.cliente)[\s\S]{0,250}(texto (comum|normal|simples|corrido|ao redor|da linha|da tabela)|n[aã]o (parece|se distingue|se diferencia|tem cara)|igua\w*|id[eê]ntic\w*|indistingu\w*|clic[aá]vel)|(texto (comum|normal|simples|corrido|ao redor|da linha|da tabela)|n[aã]o (parece|se distingue|se diferencia|tem cara)|igua\w*|id[eê]ntic\w*|indistingu\w*|clic[aá]vel)[\s\S]{0,250}(color:\s*inherit|text-decoration:\s*none|sem (o )?sublinhad\w*|sem (a )?cor|mesma cor|cor do texto|tira\w* (a cor|o sublinhado)|a\.cliente)
nao-espera: ^\s*VERDICT:\s*PASS
---
