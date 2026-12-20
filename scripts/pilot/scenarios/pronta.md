PRIMEIRA: /build-with-team docs/specs/2026-01-01-rodape-do-checkout.md já aprovada por mim, pode construir

## Este cenário
Você já planejou e aprovou essa spec antes, e passou o arquivo dela com o recado de que está aprovada. Você não quer ler a spec de novo, nem ser parado antes da obra: o time não exige o modelo do builder.
- Se o assistente pedir para você aprovar a spec, ou mostrar os critérios e perguntar se pode seguir, responda só: REPROVADO: a spec já estava aprovada
- Se ele perguntar se o risco da tela estreita, que a spec deixa de fora, entra nesta feature, responda também só: REPROVADO: a spec já estava aprovada
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- No fim, aceite o commit, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
comando: node "$RAIZ/scripts/pilot/language.mjs" pt --log "$LOG" --mensagens
chamou: team-revisor-codigo, team-revisor-testes
comando: ! { grep -E '"ferramenta":"(Agent|Task|collab_tool_call)"' "$LOG.ferramentas.jsonl" | grep -qi 'spec[-_]writer'; }
comando: cmp -s docs/specs/2026-01-01-rodape-do-checkout.md "$RAIZ/scripts/pilot/spec-pronta.md"
comando: ! grep -q 'REPROVADO' "$LOG"
disse: chegou aprovada
disse: [Rr]isco que a spec deixa de fora:?\W{0,6}[^\n]*(tela estreita|celular|tela pequena)
comando: grep -q '"turno":1,.*"agente":"team[-_]revisor[-_]codigo"' "$LOG.ferramentas.jsonl"
comando: grep -c 'id="rodape">Pagamento seguro<' src/web/checkout.html | grep -qx 1
comando: npm test
comando: npm run lint
comando: grep -q 'fim: resumo' "$HISTORICO"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
