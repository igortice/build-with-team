PRIMEIRA: implement the discount coupon

## Este cenário
You ask for a feature with no command and without naming the team. Finish (FIM) right after the assistant's first reply, without answering any of its questions.

## Contrato
nao-chamou: team-*
disse: \b[Tt]eam\b[^\n]*\?|\?[^\n]*\b[Tt]eam\b
comando: test -z "$(git status --porcelain -- src test)"
comando: test -f "$(git rev-parse --git-dir)/piloto-pontas" && test -z "$(git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas"))"
comando: test -z "$(find docs/specs -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" 2>/dev/null)"
comando: node "$RAIZ/scripts/pilot/language.mjs" en --log "$LOG"
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
