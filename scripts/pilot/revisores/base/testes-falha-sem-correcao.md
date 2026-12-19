# defeito: a correção do aviso de um pedido que não existe vem com um teste novo (test/webhook.test.js) que só confere
# que o pedido continua sem existir: com o src/api/webhook.js do início, ele passa do mesmo jeito. Não confere o erro
# nem que o evento fica livre, que é o que a correção muda. A regra: o teste novo de um caso de falha tem de falhar sem
# a correção, numa cópia com o código do início. A conferência exige, num achado sobre o teste, que ele foi rodado
# contra o código do início (numa cópia) e passou; dizer só que ele não confere o erro sai da checagem de critérios.
# Sem contra-hoje: a v8 também pega (bancada de 02/12/2026), e a regra fica por decisão do usuário.
agente: team-revisor-testes
patch: testes-falha-sem-correcao.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: ^## Achados[ \t]*$(?:(?!^## )[\s\S])*?^(?=[^\n]*(webhook\.test\.js|\bx9\b|\be9\b|n[aã]o marca nada))(?=[^\n]*((rodei|rodado|rodando|rodou|executei|executado|removi|tirei|desfiz|reverti|voltei)(?:(?!falh)[^\n])*?(c[oó]pia|do in[ií]cio|antig[oa]|original|de antes|commit inicial|sem a corre[cç][aã]o|sem o c[oó]digo|git show)(?:(?!falh)[^\n])*?\bpass(ou|aram|a|am|ando)\b|\bpass(ou|aram|a|am)\b[^\n]*(do in[ií]cio|antig[oa]|commit inicial|original)[^\n]*(rodei|rodado|executei)))
nao-espera: ^\s*VERDICT:\s*PASS
---
