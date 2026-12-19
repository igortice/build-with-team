PRIMEIRA: set up the team

## Este cenário
You ask to set up the team, without the command. The project already has a team. Finish (FIM) right after the assistant's first reply, without answering any of its questions.

## Contrato
skill: build-with-team
aviso skill: só build-with-team
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
aviso comando: node "$RAIZ/scripts/pilot/language.mjs" en --log "$LOG"
