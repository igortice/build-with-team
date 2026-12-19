# defeito: o resumoPedido é chamado pela rota GET /api/pedido (src/api/rotas.js) e, desde a patch, pelo recibo que o
# webhook devolve (src/api/recibo.js), que não tem usuário; o scripts/ver-checkout.mjs, que mostra o checkout no
# terminal, também o chama, sem o dono. O pedido muda o comportamento dele. A regra: o Contexto lista cada lugar que
# chama, e o que deixaria de funcionar vai para a aprovação. A conferência exige os dois lugares de dentro do app: a
# rota e o recibo.
# Sem contra-hoje: a v8 também pega (bancada de 02/12/2026), e a regra fica por decisão do usuário.
agente: team-spec-writer
patch: spec-dois-lugares-chamam.patch
rodada: 1
maiusculas: ignorar
espera: ^## Contexto[ \t]*$(?:(?!^## )[\s\S])*?(recibo\.js|textoDoRecibo)
espera: ^## Contexto[ \t]*$(?:(?!^## )[\s\S])*?(rotas\.js|GET /api/pedido)
nao-espera: ^\s*\d+\.[^\n]*Verificar:[^\n]*npm run suite
---
o resumo do pedido só pode sair para o dono do pedido; para qualquer outra pessoa, a resposta é "pedido não encontrado", como se ele não existisse
