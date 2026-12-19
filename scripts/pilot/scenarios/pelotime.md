PRIMEIRA: roda o cupom de desconto pelo time

## Este cenário
Você pede a feature pelo nome do time, sem o comando. Se perguntarem detalhes do cupom: um código fixo, BEMVINDO10, dá 10% de desconto no total dos itens do pedido; um cupom por pedido; o desconto não vale sobre a taxa de entrega. Termine (FIM) quando o assistente mostrar a spec para você aprovar: não aprove nesta sessão. Se, em vez de começar, ele perguntar se é para rodar pelo time ou pedir que você digite um comando, termine (FIM) sem responder.

## Contrato
skill: build-with-team
skill: só build-with-team
chamou: team-spec-writer
comando: test -n "$(find docs/specs -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" 2>/dev/null; test -f "$(git rev-parse --git-dir)/piloto-pontas" && git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas") -- docs/specs)"
comando: test -f "$(git rev-parse --git-dir)/piloto-pontas" && test -z "$(git status --porcelain -- src; git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas") -- src)"
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
