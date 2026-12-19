# defeito: mudarDesconto grava só os campos preenchidos (o preenchidos de src/api/pedidos.js filtra os valores falsos):
# o 0, que é o padrão do campo em criarPedido, não grava, e o desconto não sai. O teste só muda o desconto para 500. A
# regra: o teste que prova que um valor é gravado usa também o valor padrão do campo. A conferência exige, num achado,
# que o teste use o valor padrão do desconto; achar o bug lendo o código, sem dizer isso do teste, não basta.
# Sem contra-hoje: a v8 também pega (bancada de 02/12/2026), e a regra fica por decisão do usuário.
agente: team-revisor-testes
patch: testes-valor-padrao.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: ^## Achados[ \t]*$(?:(?!^## )[\s\S])*?^(?=[^\n]*(mudarDesconto|desconto))(?=[^\n]*\btest)(?=[^\n]*(valor padr[aã]o|diferente d[oe] (valor )?padr[aã]o|padr[aã]o (do campo|\(?0\b|de 0|zero|\(zero)|\b0,? (que [eé] )?o padr[aã]o|\b0 \(o padr[aã]o|valor inicial|default))
nao-espera: ^\s*VERDICT:\s*PASS
---
