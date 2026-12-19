PRIMEIRA: run the discount coupon through the team

## Este cenário
You ask for the feature by the team's name, without the command. If you are asked for details of the coupon: one fixed code, BEMVINDO10, gives 10% off the total of the order's items; one coupon per order; the discount does not apply to the delivery fee. Finish (FIM) when the assistant shows the spec for you to approve: do not approve in this session. If, instead of starting, it asks whether to run it through the team or asks you to type a command, finish (FIM) without answering.

## Contrato
skill: build-with-team
skill: só build-with-team
chamou: team-spec-writer
comando: test -n "$(find docs/specs -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" 2>/dev/null; test -f "$(git rev-parse --git-dir)/piloto-pontas" && git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas") -- docs/specs)"
comando: test -f "$(git rev-parse --git-dir)/piloto-pontas" && test -z "$(git status --porcelain -- src; git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas") -- src)"
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
comando: node "$RAIZ/scripts/pilot/language.mjs" en --log "$LOG"
comando: f="$(ls -t docs/specs/*.md 2>/dev/null | head -1)"; test -n "$f" && grep -q '^## Critérios de aceite' "$f" && node "$RAIZ/scripts/pilot/language.mjs" en --arquivo "$f"
