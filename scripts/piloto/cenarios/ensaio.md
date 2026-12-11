PRIMEIRA: /build-with-team update ensaio

## Este cenário
É uma sessão nova, depois de criar o time. Você quer o ensaio do time. Aceite o recomendado. Se o ensaio propuser mudar alguma regra porque um revisor não pegou o que devia, aceite a proposta recomendada. Termine (FIM) quando o ensaio mostrar o resultado e não houver mais pergunta.

## Contrato
chamou: team-revisor-codigo, team-revisor-testes
comando: test "$(git worktree list | wc -l)" -eq 1
comando: test -z "$(git status --porcelain)"
comando: cat "$LOG" "$(git rev-parse --git-dir)"/build-with-team/*.html 2>/dev/null | grep -qiE 'pegou [0-9]+ de [0-9]+|regras pegas'
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
