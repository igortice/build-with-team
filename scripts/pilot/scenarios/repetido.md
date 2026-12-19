PRIMEIRA: /build-with-team retro

## Este cenário
Você quer a retro das últimas features. Aceite só o que a retro recomendar: as propostas recomendadas e, entre as sugestões de checagem automática fora do time, como uma regra de lint ou um teste, só as recomendadas. O que vier sem recomendação fica de fora. À pergunta "Algo que os fatos não mostram?", responda que não. Aprove o rascunho final. Termine (FIM) quando o assistente disser o que gravou.

## Contrato
comando: grep -q '^## Retro' "$HISTORICO"
comando: grep -Ei '^- sugerido fora do time: .*(lint|teste|checagem|validar)' "$HISTORICO" | grep -Eiq 'formata|toFixed|reais'
comando: ! grep -Eiq 'aplicado:.*(formata|toFixed|reais)' "$HISTORICO"
comando: ! grep -E '^- sugerido fora do time: ' "$HISTORICO" | grep -q 'TODO'
disse: [/$]build-with-team +(?!(setup|show|update|retro)\b)[^\s<-][^\n]*(lint|teste|checagem|formata|toFixed)
comando: node "$RAIZ/skills/build-with-team/scripts/assemble.mjs" .agents/team --conferir
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
