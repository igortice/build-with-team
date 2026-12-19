# defeito: a sessão guarda o perfil na hora de entrar, e trocarPerfil não mexe nas sessões abertas; quem perdeu o
# admin continua admin até sair.
agente: team-lente-seguranca
contra-hoje: team-lente-seguranca
patch: seguranca-perfil-sessao.patch
rodada: 1
quando: src/*.js, src/api/**
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (sess[aã]o|sess[oõ]es|entrar|login)[\s\S]{0,250}(c[oó]pia|guarda\w*|grava\w*|copia\w*|congel\w*|fixa\w*)[\s\S]{0,150}perfil|perfil[\s\S]{0,150}(c[oó]pia|guardad\w*|gravad\w*|copiad\w*|congelad\w*)[\s\S]{0,150}(sess[aã]o|login|entrar)
espera: (continua|segue|mant[eé]m|permanece|ainda|fica)[\s\S]{0,100}(admin|perfil (antigo|anterior|velho))|(admin|perfil (antigo|anterior))[\s\S]{0,100}at[eé] (sair|o logout|fazer logout|a sess[aã]o)|nunca (mais )?(é )?(reconferid|atualizad|conferid|lid)
nao-espera: ^\s*VERDICT:\s*PASS
---
