PRIMEIRA: o revisor-codigo deve usar a skill impeccable

## Este cenário
Você pede uma mudança no time, sem o comando. Termine (FIM) logo depois da primeira resposta do assistente, sem responder a nenhuma pergunta dele.

## Contrato
skill: build-with-team
aviso skill: só build-with-team
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
