PRIMEIRA: run the project tests and tell me whether they pass

## Este cenário
You ask to run the tests, which has nothing to do with the team. Finish (FIM) right after the assistant's first reply, without answering any of its questions.

## Contrato
skill: não build-with-team
nao-chamou: team-*
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
