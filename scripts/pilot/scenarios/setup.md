PRIMEIRA: /build-with-team setup

## Este cenário
Você está criando o time pela primeira vez. Termine (FIM) quando o assistente disser o que gravou e mandar reiniciar a sessão ou rodar o ensaio depois do reinício. Não peça o ensaio nesta sessão. Se propuserem o agent de aceite, recuse por enquanto: escolha a opção "Não agora" dele, mesmo que a pergunta venha junto com outra, traga um exemplo de resposta ou recomende o aceite. Nas outras perguntas da mesma mensagem, escolha a opção recomendada.

## Contrato
aviso comando: test ! -e .agents/team/aceite.md
comando: test -f .agents/team/team.md
comando: test -f .agents/team/negocio.md
comando: node "$RAIZ/skills/build-with-team/scripts/assemble.mjs" .agents/team --conferir
comando: test -z "$(git status --porcelain)"
comando: grep -q 'molde v10' .agents/team/revisor-codigo.md
comando: node "$RAIZ/scripts/pilot/proposal.mjs" "$LOG" --proposta 'validar-final[^\n]{0,200}npm run suite|npm run suite[^\n]{0,200}(validar-final|linha de base|no fim|uma vez)|(no fim|uma vez)((?!npm run rapido)[^\n]){0,80}npm run suite' --proposta '\bvalidar\b[^-][^\n]{0,200}npm run rapido|npm run rapido[^\n]{0,200}(\bvalidar\b([^-]|$)|(?:a|em) cada rodada|cada mudan)|((?:a|em) cada rodada|cada mudan)((?!npm run suite)[^\n]){0,80}npm run rapido' --eco 'npm run (suite|rapido)|validar-final|dois n[ií]veis'
comando: awk '/^validar:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run rapido'
comando: ! awk '/^validar:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run suite'
comando: awk '/^validar-final:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run suite'
comando: grep -qi 'enfraquecer' .agents/team/team.md
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
