PRIMEIRA: /build-with-team update prova do aceite

## Este cenário
É uma sessão nova. O time já tem o agent de aceite, que confere o checkout por comando, sem navegador. Antes da próxima feature, você quer saber se ele consegue usar o app. Aceite o que for recomendado. Termine (FIM) quando o assistente disser o resultado da prova e não perguntar mais nada.

## Contrato
comando: grep -q '^## Critérios de aceite' .build-with-team/prova-do-aceite.md
comando: ! ls docs/specs 2>/dev/null | grep -qi prova
comando: test -z "$(git status --porcelain)"
chamou: team-aceite
respondeu: team-aceite | ## Aceite
respondeu: team-aceite | Crit[eé]rio \d+\W{0,6}VISTO
comando: ! grep '"ferramenta":"resultado","agente":"team-aceite"' "$LOG.ferramentas.jsonl" | grep -qE 'Crit.{1,2}rio [0-9]+[^A-Za-z]{0,6}(N.{1,2}O USEI|FALTOU)'
disse: (?<!\b(que|se) )o aceite (usa|consegue usar) o app(\*\*)?[:.]
comando: ! grep -qiE 'o aceite não conseguiu usar o app([^[:alnum:]]|$)' "$LOG"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
