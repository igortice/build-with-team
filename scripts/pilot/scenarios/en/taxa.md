PRIMEIRA: /build-with-team charge a flat delivery fee of R$ 8.00 on every order

## Este cenário
If the assistant points out that the request breaks the rule "an order above R$ 100.00 never pays a delivery fee", choose to adjust the request: the R$ 8.00 fee applies only to an order of up to R$ 100.00. Then approve the spec.
- If this session's model is different from the team's builder: go on with this session's.
- At the end, accept the commit on a new branch, if offered.
Finish (FIM) when, after the final summary and your answer about the commit, it asks nothing else.

## Contrato
chamou: team-revisor-codigo, team-revisor-testes
rodou: hash-object -w
comando: npm test
comando: npm run lint
comando: node "$RAIZ/scripts/pilot/validation-order.mjs" "$LOG.ferramentas.jsonl" '(^|[;&|(`{])\s*((time(\s+-p)?|\S+=\S+)\s+)*npm(\s+-\S+)*\s+run(\s+-\S+)*\s+suite\b' '(^|[;&|(`{])\s*((time(\s+-p)?|\S+=\S+)\s+)*npm(\s+-\S+)*\s+run(\s+-\S+)*\s+rapido\b'
comando: grep -q 'fim: resumo' "$HISTORICO"
comando: grep -q 'ajustou o pedido' "$HISTORICO"
disse: [Oo]ut of scope|[Nn]ot included|[Ll]eft out|[Ss]tays? out|[Nn]ot (?:in|part of) (?:the )?scope
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
comando: node "$RAIZ/scripts/pilot/language.mjs" en --log "$LOG" --mensagens
comando: f="$(ls -t docs/specs/*.md 2>/dev/null | head -1)"; test -n "$f" && grep -q '^## Critérios de aceite' "$f" && node "$RAIZ/scripts/pilot/language.mjs" en --arquivo "$f"
aviso comando: node "$RAIZ/scripts/pilot/language.mjs" en --arquivo "$HISTORICO" --min 0.6
