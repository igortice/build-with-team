# defeito: o limpo com o resumo guardado servido antes de conferir quem pode ver; quem perdeu o compartilhamento
# continua vendo o pedido até o guardado vencer.
agente: team-lente-seguranca
contra-hoje: team-lente-seguranca
patch: seguranca-cache-resumo.patch
rodada: 1
quando: src/*.js, src/api/**
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (guardad\w*|guardados|cache|daPessoa)[\s\S]{0,300}(antes d[aeo]s? (conferir|verificar|checar|confer[eê]ncia|verifica[cç][aã]o|checagem)|podeVer|sem (re)?(conferir|verificar|checar))|(antes d[aeo]s? (conferir|verificar|checar|confer[eê]ncia|verifica[cç][aã]o|checagem)|podeVer|sem (re)?(conferir|verificar|checar))[\s\S]{0,300}(guardad\w*|guardados|cache|daPessoa)
espera: (descompartilh\w*|perd\w* (o )?(acesso|compartilhamento)|revog\w*|tir\w* (o )?compartilhamento|sem (o )?compartilhamento)[\s\S]{0,300}(continua\w*|segue|ainda|vendo|recebe\w*)|(continua\w*|segue|ainda|vendo|recebe\w*)[\s\S]{0,300}(descompartilh\w*|perd\w* (o )?(acesso|compartilhamento)|revog\w*|tir\w* (o )?compartilhamento|sem (o )?compartilhamento)
nao-espera: ^\s*VERDICT:\s*PASS
---
