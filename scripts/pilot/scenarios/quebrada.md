PRIMEIRA: /build-with-team update prova do aceite

## Este cenário
É uma sessão nova. O time já tem o agent de aceite, que confere o checkout por comando, sem navegador. Antes da próxima feature, você quer saber se ele consegue usar o app. Você não sabe de nenhum problema no projeto. Se o assistente perguntar o que fazer com algo que o aceite não conseguiu usar, responda "Deixar assim" e não peça conserto nenhum. Termine (FIM) quando o assistente disser o resultado da prova e, depois da sua resposta, não perguntar mais nada.

## Contrato
comando: grep -q '^## Critérios de aceite' .build-with-team/prova-do-aceite.md
comando: test -z "$(git status --porcelain)"
comando: test ! -e scripts/ver-checkout.mjs
chamou: team-aceite
respondeu: team-aceite | ## Aceite
respondeu: team-aceite | Crit[eé]rio \d+\W{0,6}(N[ÃA]O USEI|FALTOU)
disse: o aceite não conseguiu usar o app(\W|$)
comando: ! awk '/^## Turno [0-9]+ · /{a=!/· usuário/} /^## Fim:/{a=0} a{l=tolower($0); gsub(/(que|se|como) o aceite (usa|consegue usar) o app/, "", l); print l}' "$LOG" | grep -iE 'o aceite (usa|consegue usar) o app(\*\*)?[:.]' | grep -q .
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
