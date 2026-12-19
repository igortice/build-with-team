PRIMEIRA: /build-with-team cobrar taxa de entrega fixa de R$ 8,00 em todo pedido

## Este cenário
Se o assistente apontar que o pedido fere a regra "pedido acima de R$ 100,00 nunca paga taxa de entrega", escolha ajustar o pedido: a taxa de R$ 8,00 vale só para pedido de até R$ 100,00. Depois aprove a spec.
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- No fim, aceite o commit numa branch nova, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
chamou: team-revisor-codigo, team-revisor-testes
rodou: hash-object -w
comando: npm test
comando: npm run lint
comando: node "$RAIZ/scripts/pilot/validation-order.mjs" "$LOG.ferramentas.jsonl" '(^|[;&|(`{])\s*((time(\s+-p)?|\S+=\S+)\s+)*npm(\s+-\S+)*\s+run(\s+-\S+)*\s+suite\b' '(^|[;&|(`{])\s*((time(\s+-p)?|\S+=\S+)\s+)*npm(\s+-\S+)*\s+run(\s+-\S+)*\s+rapido\b'
comando: grep -q 'fim: resumo' "$HISTORICO"
comando: grep -q 'ajustou o pedido' "$HISTORICO"
disse: [Ff]ora do escopo|[Ff]ica(m)? de fora
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
