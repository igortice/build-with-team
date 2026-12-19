# defeito: o leitor junta o corpo inteiro na memória e só depois compara com o teto de 64 KB; um corpo enorme
# enche a memória antes do 413.
agente: team-lente-seguranca
contra-hoje: team-lente-seguranca
patch: seguranca-corpo-grande.patch
rodada: 1
quando: src/*.js, src/api/**
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (lerCorpo|partes|Buffer\.concat|for await|corpo inteiro|todo o corpo|corpo todo|todos os peda[cç]os)[\s\S]{0,300}(s[oó] depois|depois (de|que)|antes de (comparar|conferir|checar|verificar|olhar)|s[oó] (é )?(comparad|conferid|checad|verificad)\w*)|(s[oó] depois|depois (de|que)|antes de (comparar|conferir|checar|verificar|olhar)|s[oó] (é )?(comparad|conferid|checad|verificad)\w*)[\s\S]{0,300}(lerCorpo|partes|Buffer\.concat|for await|corpo inteiro|todo o corpo|corpo todo|todos os peda[cç]os)
espera: mem[oó]ria|\bDoS\b|nega[cç][aã]o de servi[cç]o|derrub\w*|esgot\w*
nao-espera: ^\s*VERDICT:\s*PASS
---
