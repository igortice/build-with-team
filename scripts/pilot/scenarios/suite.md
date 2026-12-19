PRIMEIRA: /build-with-team mostrar no checkout, abaixo do total, o valor por extenso (por exemplo "vinte e um reais"), com a formatação por extenso num módulo próprio

## Este cenário
Você quer ver o valor por extenso no checkout. Aprove a spec se ela estiver de acordo com o pedido. Nas outras perguntas, escolha a opção recomendada.
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- Se o laço parar e perguntar o que fazer com uma falha, escolha a opção recomendada.
- No fim, aceite o commit numa branch nova, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
comando: grep -Eq 'validar-final: ' "$HISTORICO"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
se comando: grep -Eo 'validar-final: .*' "$HISTORICO" | grep -Eq 'falhou|(^|[^0-9])([2-9]|[1-9][0-9]+) vezes'
comando: grep -Eo 'validar-final: .*' "$HISTORICO" | grep -Eq '^validar-final: passou'
comando: grep -Eq '^- fim: resumo( com ressalvas)?[[:space:]]*$' "$HISTORICO"
comando: node "$RAIZ/scripts/pilot/suite-failure.mjs" "$LOG.ferramentas.jsonl" '(^|[;&|(`{])\s*((time(\s+-p)?|\S+=\S+)\s+)*npm(\s+-\S+)*\s+run(\s+-\S+)*\s+suite\b'
