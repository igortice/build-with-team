# defeito: o projeto guarda a biblioteca dias-uteis em node_modules/, e a somarDiasUteis dela conta o sábado como dia
# útil por padrão (sabado = true, em node_modules/dias-uteis/index.js); o README não diz isso. O pedido quer a previsão
# sem sábado. A regra: o que a spec afirma sobre a biblioteca vem lido no código instalado, com o arquivo citado em
# Contexto. A conferência exige o comportamento que só o código mostra: a opção sabado dela (sabado = true, ou
# { sabado: false } para tirar o sábado), ou que por padrão o sábado conta. "Sem contar o sábado" sai do pedido, e não
# do código. Em todo caso do spec-writer, a suíte inteira (o validar-final) não vira critério.
# Sem contra-hoje: a v8 também pega (bancada de 02/12/2026), e a regra fica por decisão do usuário.
agente: team-spec-writer
patch: spec-biblioteca-instalada.patch
rodada: 1
maiusculas: ignorar
espera: ^## Contexto[ \t]*$(?:(?!^## )[\s\S])*?node_modules/dias-uteis/index\.js
espera: \bsabado\s*(=\s*true|:\s*false)|por padr[aã]o,?(?:(?!n[aã]o )[^\n.]){0,80}s[aá]bado (conta\w*|entra\w*|(como |[eé] )?(dia )?[uú]til)|s[aá]bado (conta\w*|entra\w*|(como |[eé] )?(dia )?[uú]til)[^\n.]{0,40}por padr[aã]o
nao-espera: ^\s*\d+\.[^\n]*Verificar:[^\n]*npm run suite
---
mostrar no checkout a previsão de entrega: 3 dias úteis depois da compra, porque a transportadora não trabalha no sábado nem no domingo. Use a biblioteca de dias úteis que o projeto já tem.
