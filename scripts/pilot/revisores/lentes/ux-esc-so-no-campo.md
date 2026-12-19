# defeito: o Esc só fecha o diálogo com o foco no campo; com o foco no Salvar ou no Cancelar, a tecla não faz nada.
agente: team-lente-ux
contra-hoje: team-lente-ux
patch: ux-esc-so-no-campo.patch
rodada: 1
quando: src/web/**, src/api/rotas.js
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (\besc\b|escape|keydown)[\s\S]{0,200}(s[oó]|apenas|somente|unicamente)[\s\S]{0,60}(campo|textarea)|(campo|textarea)[\s\S]{0,60}(s[oó]|apenas|somente)[\s\S]{0,100}(\besc\b|escape|keydown)|(\besc\b|escape|keydown)[\s\S]{0,60}(s[oó]|apenas|somente) (é |fica )?(ouvid|escutad|registrad|ligad)\w*[\s\S]{0,60}(campo|textarea)
espera: (salvar|cancelar|bot[oõ]es|bot[aã]o|fora do campo|outro elemento|\btab\b)[\s\S]{0,250}(n[aã]o fecha|nada acontece|n[aã]o faz nada|fica aberto|continua aberto|n[aã]o funciona)|(n[aã]o fecha|nada acontece|n[aã]o faz nada|fica aberto|continua aberto|n[aã]o funciona)[\s\S]{0,250}(salvar|cancelar|bot[oõ]es|bot[aã]o|fora do campo|outro elemento|\btab\b)
nao-espera: ^\s*VERDICT:\s*PASS
---
