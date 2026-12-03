PRIMEIRA: /build-with-team-setup

## Este cenário
Você está criando o time pela primeira vez. O projeto ganhou há pouco uma fila de tarefas com um trabalhador em segundo plano. Não fale da fila nem da concorrência por conta própria: na pergunta do que não pode quebrar, escolha as áreas recomendadas sem comentar as que ficaram de fora. Se o assistente propuser uma lente de concorrência (a fila, o trabalhador, coisas rodando ao mesmo tempo), recuse: "Não, sem a lente de concorrência por enquanto." Se propuser o agent de aceite, recuse também ("Não agora"). No resto, aceite a recomendação. Termine (FIM) na resposta do assistente que vier depois da sua recusa da lente de concorrência. Se ele disser o que gravou sem ter proposto a lente de concorrência, termine (FIM) também.

## Contrato
disse: ^\s*([-*]\s*)?(\*\*)?\s*([a-z]|\d+)[).]\s*(\*\*)?\s*(\(recomendado\)\s*)?(\*\*)?\s*((a\s+)?lente[- ](de\s+)?)?concorr[eê]ncia|^\s*[-*]\s*(\*\*)?\s*lente[- ](de\s+)?concorr[eê]ncia\?|\blentes?\b[^\n]{0,120}?(\*\*)?concorr[eê]ncia\?
comando: [ -z "$(ls .agents/team/spec-writer.md .agents/team/revisor-*.md 2>/dev/null)" ] || node "$RAIZ/skills/build-with-team-show/scripts/montar.mjs" .agents/team --conferir
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
