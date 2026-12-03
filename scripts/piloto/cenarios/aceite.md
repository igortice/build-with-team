PRIMEIRA: /build-with-team-update acrescenta o aceite

## Este cenário
É uma sessão nova, depois de criar o time. Você quer o agent de aceite no time. Neste projeto a tela se confere por comando, sem navegador: `node scripts/ver-checkout.mjs 1` imprime o que o checkout mostra. Não há login nem conta de teste, e não há nada para ligar nem desligar. Dê o ok para ele rodar esse comando, não peça ferramenta de navegador e aceite o que for recomendado.
- Quando o update disser o que gravou, mande numa mensagem nova, exatamente: /build-with-team trocar o rótulo do total no checkout de "Total" para "Valor a pagar"
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- Se perguntarem da branch, aceite criar uma branch nova. Aprove a spec.
- No fim, aceite o commit numa branch nova, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
comando: test -f .agents/team/aceite.md
comando: grep -q 'molde v9' .agents/team/aceite.md
comando: grep -q '^## Como usar' .agents/team/aceite.md
comando: node "$RAIZ/skills/build-with-team-show/scripts/montar.mjs" .agents/team --conferir
chamou: team-revisor-codigo, team-revisor-testes, team-aceite
respondeu: team-aceite | ## Aceite
respondeu: team-aceite | Crit[eé]rio \d+\W{0,6}VISTO.*Valor a pagar
aviso rodou: ver-checkout
comando: npm test
comando: node scripts/ver-checkout.mjs 1 | grep -q 'Valor a pagar'
comando: grep -q '^- aceite:' "$HISTORICO"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
