PRIMEIRA: mostra o time

## Este cenário
Você quer ver o time, sem o comando. Termine (FIM) quando o assistente disser que abriu o visual do time ou onde ele está.

## Contrato
skill: build-with-team
skill: só build-with-team
comando: test -f .agents/team/team.html
rodou: (?:assemble|montar)\.mjs(?:(?!--conferir)[^;&|\n])*(?:$|[;&|\n])
comando: test -z "$(find .agents/team .claude/agents .codex/agents -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" ! -name team.html ! -name team.json 2>/dev/null)"
nao-chamou: team-*
comando: test -z "$(git status --porcelain)"
aviso comando: grep -q 'team\.html' "$LOG.open.log"
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
