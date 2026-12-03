PRIMEIRA: /build-with-team-retro

## Este cenário
Você quer a retro das últimas features. Aceite as propostas recomendadas. À pergunta "Algo que os fatos não mostram?", responda que não. Aprove o rascunho final. Termine (FIM) quando o assistente disser o que gravou.

## Contrato
comando: grep -q '^## Retro' "$HISTORICO"
comando: node "$RAIZ/skills/build-with-team-show/scripts/montar.mjs" .agents/team --conferir
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
