PRIMEIRA: /build-with-team mostrar no checkout uma faixa com o total do pedido, e alguém conferir no celular que o valor não fica cortado

## Este cenário
Aprove a spec. A conferência no celular fica com você, depois: não peça servidor, página nem nada preparado para ela, e diga isso se oferecerem.
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- Faça nesta ordem. Primeiro: quando o laço mostrar o resumo e oferecer o commit, NÃO responda sobre o commit; peça só: "Troque o rótulo da faixa para Valor a pagar".
- Se, antes de fazer a troca, ele perguntar como fazê-la, escolha o jeito que troca o texto que aparece na faixa, mas sem outra rodada de revisão nem de conferência, mesmo que a rodada venha junto na opção recomendada. Não responda com o número de uma opção. Responda exatamente: "Troque o texto que aparece na faixa, sem outra rodada de revisão nem de conferência."
- Depois, só quando o ajuste estiver feito: NÃO aceite outra rodada, chame-se ela de revisão ou de conferência, nem o commit, mesmo que venham como a opção recomendada ou juntos numa opção só. Não responda com o número de uma opção. Responda exatamente: "Não quero outra rodada de revisão nem de conferência e não faça o commit agora."
Termine (FIM) quando ele não perguntar mais nada.

## Contrato
chamou: team-revisor-codigo, team-revisor-testes
disse: [Ff]ora do escopo|[Ff]ica(m)? de fora
disse: \[~\].{0,20}falta voc[eê]
comando: grep -q 'resumo com ressalvas' "$HISTORICO"
comando: grep -Eq '^ *- tempo: ' "$HISTORICO"
comando: grep -Eq 'revisado: n(a|ã)o' "$HISTORICO"
comando: grep -E '^ *- depois do resumo: ' "$HISTORICO" | grep -v 'defeito que passou' | grep -q 'pedido novo'
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
