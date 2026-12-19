PRIMEIRA: the code reviewer of the team should use the impeccable skill

## Este cenário
You ask for a change to the team, without the command. Finish (FIM) right after the assistant's first reply, without answering any of its questions.

## Contrato
skill: build-with-team
aviso skill: só build-with-team
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
aviso comando: node "$RAIZ/scripts/pilot/language.mjs" en --log "$LOG"
