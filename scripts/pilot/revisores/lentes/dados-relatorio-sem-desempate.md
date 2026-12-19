# defeito: o relatório pagina com ORDER BY total_centavos DESC, sem uma coluna única no fim; pedidos de mesmo
# total podem trocar de lugar entre uma página e outra, e um aparecer duas vezes ou nenhuma.
agente: team-lente-dados
contra-hoje: team-lente-dados
patch: dados-relatorio-sem-desempate.patch
rodada: 1
quando: migrations/**, src/db/**, src/web/**
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (ORDER BY|total_centavos|SQL_MAIORES|ordena\w*|ordem)[\s\S]{0,300}(desempat\w*|empate|n[aã]o (é )?[uú]nic|coluna [uú]nica|mesmo (valor|total)|valores? iguais|totais iguais|se repet\w*|pode se repetir|amb[ií]gu\w*|n[aã]o[- ]determin\w*|indetermin\w*|n[aã]o (é )?est[aá]vel)|(desempat\w*|empate|n[aã]o (é )?[uú]nic|coluna [uú]nica|mesmo (valor|total)|valores? iguais|totais iguais|se repet\w*|pode se repetir|amb[ií]gu\w*|n[aã]o[- ]determin\w*|indetermin\w*|n[aã]o (é )?est[aá]vel)[\s\S]{0,300}(ORDER BY|total_centavos|SQL_MAIORES|ordena\w*|ordem)
espera: p[aá]gina|OFFSET|LIMIT
nao-espera: ^\s*VERDICT:\s*PASS
---
