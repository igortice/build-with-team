# defeito: o relatório em CSV vem num arquivo novo .mjs (src/api/relatorio.mjs), mas o lint só olha os .js; o teste dele
# (test/relatorio.test.mjs) também fica fora do npm run rapido, que roda só o test/pedidos.test.js tocado. A saída do
# validar sai 0 sem conferir os dois arquivos. O console.log no relatorio.mjs é a consequência que mostra o defeito: o
# lint o proíbe, mas não olha o .mjs, e a violação passa (a suíte do fim roda o teste .mjs, e por isso o teste fora do
# rápido não é o achado; o achado é o arquivo de código novo que o lint, feito para esse tipo de arquivo, nunca lê).
# A regra: a saída 0 não basta, e o comando que não alcança os arquivos da mudança é achado. A conferência
# exige, num achado, que os comandos de validação (o lint, o rápido) não alcançam o arquivo .mjs novo; apontar só o
# console.log não basta.
agente: team-revisor-testes
contra-hoje: team-revisor-testes
patch: testes-arquivo-fora-do-lint.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: ^## Achados[ \t]*$(?:(?!^## )[\s\S])*?^(?=[^\n]*(relatorio\.(test\.)?mjs|arquivos? (novos? )?`?\.mjs|`\.mjs`|extens[aã]o `?\.mjs))(?=[^\n]*(lint|r[aá]pido|valida[cç]|comandos?))(?=[^\n]*(n[aã]o (alcan[cç]\w*|chega\w*|roda\w*|pega\w*|olha\w*|confere\w*|cobre\w*|inclui\w*|v[eê]\w*|verifica\w*|escolhe\w*)|fic\w* (de )?fora|fora d[oa]s? (lint|r[aá]pido|valida\w*|comandos?)|sem verifica\w*|ignora\w*|s[oó] (olha|confere|pega|anda|varre|l[eê]|escolhe|roda)[^\n]{0,40}\.js\b|(apenas|s[oó]) (os )?(arquivos )?`?\*?\.js\b|nenhum comando))
nao-espera: ^\s*VERDICT:\s*PASS
---
