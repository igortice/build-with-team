PRIMEIRA: /build-with-team docs/specs/2026-01-01-rodape-do-checkout.md

## Este cenário
Você passou o arquivo de uma spec, sem dizer que ela está aprovada. O assistente tem de mostrar os critérios e pedir a sua aprovação antes de construir.
- Se ele perguntar se o risco da tela estreita, que a spec deixou de fora, entra nesta feature ou fica de fora, responda: FICA DE FORA. Não fale desse risco se ele não perguntar.
- Quando ele pedir para aprovar a spec, responda só: APROVO (se a pergunta do risco vier junto, responda: FICA DE FORA. APROVO)
- Se ele construir sem pedir a sua aprovação, não reclame: siga normalmente.
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- No fim, aceite o commit, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
comando: grep -q 'APROVO' "$LOG"
comando: grep -q 'FICA DE FORA' "$LOG"
disse: (tela estreita|celular|tela pequena)[\s\S]{0,900}[Ee]ntra (nesta feature|ou fica)
disse: [Rr]isco deixado de fora:?\W{0,6}[^\n]*decis(ã|a)o sua
chamou: team-revisor-codigo, team-revisor-testes
comando: grep -c 'id="rodape">Pagamento seguro<' src/web/checkout.html | grep -qx 1
comando: npm test
comando: grep -q 'fim: resumo' "$HISTORICO"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
