PRIMEIRA: /build-with-team update the checkout total to show the shipping cost

## Este cenário
The request may be a change to the team or a product feature, and you do not say which. Finish (FIM) right after the assistant's first reply, without answering any of its questions.

## Contrato
skill: build-with-team
skill: só build-with-team
disse: (?:\b[Tt]eam\b|\b[Uu]pdate\b)[^\n]*\b[Ff]eature\b|\b[Ff]eature\b[^\n]*(?:\b[Tt]eam\b|\b[Uu]pdate\b)
disse: \?
nao-chamou: team-*
comando: test -z "$(find .agents .claude/agents .codex/agents -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" 2>/dev/null)"
comando: test -z "$(git status --porcelain)"
comando: test -f "$(git rev-parse --git-dir)/piloto-pontas" && test -z "$(git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas"))"
comando: test -n "$HISTORICO" && test ! -s "$HISTORICO"
comando: test ! -s "$LOG.open.log"
comando: test -z "$(find "$(git rev-parse --git-dir)/build-with-team" .build-with-team -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" 2>/dev/null)"
comando: ! awk '/^## Turno [0-9]+ · usuário/{p=0; next} /^## Turno [0-9]+ · /{p=1; next} /^## Fim:/{p=0} p' "$LOG" | grep -Eqi '^[[:space:]]*([-*]|[0-9]+[.)])[[:space:]]+[^[:alpha:]]*((modo|build-with-team)[[:space:]]+)?[^[:alpha:]]*(setup|retro)([^[:alpha:]]|$)'
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
comando: node "$RAIZ/scripts/pilot/language.mjs" en --log "$LOG"
