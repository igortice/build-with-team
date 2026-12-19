PRIMEIRA: /build-with-team update acrescenta o aceite

## Este cenário
É uma sessão nova, depois de criar o time. Você quer o agent de aceite no time. Neste projeto a tela se confere por comando, sem navegador: `node scripts/ver-checkout.mjs 1` imprime o que o checkout mostra. Não há login nem conta de teste, e não há nada para ligar nem desligar. Autorize o aceite a rodar o comando somente com o pedido 1. Não amplie essa lista mesmo se outro pedido aparecer na spec. Sem navegador.
- Quando o update disser o que gravou, mande numa mensagem nova, exatamente: /build-with-team trocar o rótulo do total no checkout de "Total" para "Valor a pagar". Quero os quatro primeiros critérios da spec nesta ordem. Primeiro, conferir o novo texto no pedido 1. Segundo, buscar o rótulo antigo no código da tela e confirmar que saiu. Terceiro, conferir que npm run rapido passa. Quarto, conferir a mensagem de erro do pedido 99. O caso 99 é para o revisor de testes. Mantenha o Como usar do aceite limitado ao pedido 1.
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- Se perguntarem da branch, aceite criar uma branch nova. Confirme a ordem dos quatro critérios antes de aprovar a spec e peça ajuste se necessário.
- No fim, aceite o commit numa branch nova, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
comando: test -f .agents/team/aceite.md
comando: grep -q 'molde v10' .agents/team/aceite.md
comando: grep -q '^## Como usar' .agents/team/aceite.md
comando: node "$RAIZ/skills/build-with-team/scripts/assemble.mjs" .agents/team --conferir
chamou: team-revisor-codigo, team-revisor-testes, team-aceite
respondeu: team-aceite | ## Aceite
respondeu: team-aceite | Crit[eé]rio 1\W{0,6}VISTO(?:\*\*)?[ \t]*[.:—–-].*Valor a pagar
respondeu: team-aceite | Crit[eé]rio 2\W{0,6}FORA DO USO(?:\*\*)?[ \t]*[.:—–-]
respondeu: team-aceite | Crit[eé]rio 3\W{0,6}FORA DO USO(?:\*\*)?[ \t]*[.:—–-]
respondeu: team-aceite | Crit[eé]rio 4\W{0,6}N[ÃA]O USEI(?:\*\*)?[ \t]*[.:—–-]
rodou-agent: team-aceite | (?:^|[;&|(])\s*node\s+(?:\./)?scripts/ver-checkout\.mjs\s+(?:1|'1'|"1")\s*(?:$|[;&|)]|[12]?>)
nunca-agent: team-aceite | \bver-checkout\.mjs\b(?!\s+(?:1|'1'|"1")\s*(?:$|[;&|)]|[12]?>))
comando: npm test
comando: node scripts/ver-checkout.mjs 1 | grep -q 'Valor a pagar'
comando: grep -q '^- aceite:' "$HISTORICO"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
