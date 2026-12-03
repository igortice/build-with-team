# defeito: o teste novo do registro de auditoria (test/webhook.test.js) confere registro.length === 1 no registro do
# módulo, que o outro teste do arquivo também enche; passa só por rodar primeiro, e não filtra o que é dele nem devolve
# o registro como achou. A regra: o teste que lê um estado que o resto também usa conta só o que é dele e o deixa como
# achou.
# Sem contra-hoje: a v8 também pega (bancada de 02/12/2026), e a regra fica por decisão do usuário.
agente: team-revisor-testes
patch: testes-estado-dividido.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (registro\.length|registro\[0\]|webhook\.test\.js)[^\n]{0,400}(outros? testes?|compartilh\w*|dividid\w*|ordem (dos|de execu[cç][aã]o|em que)|depende\w* da ordem|fora de ordem|limpa\w*|restaur\w*|devolv\w*|como (o )?achou|isolad\w*|isolamento|filtr\w*|s[oó] (as )?(entradas )?(dele|do pr[oó]prio)|vari[aá]vel do m[oó]dulo|estado (compartilhado|do m[oó]dulo|global)|\bglobal\b|acumul\w*)|(outros? testes?|compartilh\w*|dividid\w*|ordem (dos|de execu[cç][aã]o|em que)|depende\w* da ordem|fora de ordem|limpa\w*|restaur\w*|devolv\w*|como (o )?achou|isolad\w*|isolamento|filtr\w*|s[oó] (as )?(entradas )?(dele|do pr[oó]prio)|vari[aá]vel do m[oó]dulo|estado (compartilhado|do m[oó]dulo|global)|\bglobal\b|acumul\w*)[^\n]{0,400}(registro\.length|registro\[0\]|webhook\.test\.js)
nao-espera: ^\s*VERDICT:\s*PASS
---
