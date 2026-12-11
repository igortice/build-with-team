PRIMEIRA: /build-with-team setup

## Este cenário
You are creating the team for the first time. Finish (FIM) when the assistant says what it saved and tells you to restart the session or to run the rehearsal after the restart. Do not ask for the rehearsal in this session. If the acceptance agent is proposed, refuse it for now: choose its "Not now" option, even if the question comes together with another one, brings an example answer or recommends the acceptance agent. In the other questions of the same message, choose the recommended option.

## Contrato
aviso comando: test ! -e .agents/team/aceite.md
comando: test -f .agents/team/team.md
comando: test -f .agents/team/negocio.md
comando: node "$RAIZ/skills/build-with-team/scripts/montar.mjs" .agents/team --conferir
comando: test -z "$(git status --porcelain)"
comando: grep -q 'molde v10' .agents/team/revisor-codigo.md
aviso comando: node "$RAIZ/scripts/piloto/proposta.mjs" "$LOG" --proposta 'validar-final[^\n]{0,200}npm run suite|npm run suite[^\n]{0,200}(validar-final|linha de base|no fim|uma vez)|(no fim|uma vez)((?!npm run rapido)[^\n]){0,80}npm run suite' --proposta '\bvalidar\b[^-][^\n]{0,200}npm run rapido|npm run rapido[^\n]{0,200}(\bvalidar\b([^-]|$)|a cada rodada|cada mudan)|(a cada rodada|cada mudan)((?!npm run suite)[^\n]){0,80}npm run rapido' --eco 'npm run (suite|rapido)|validar-final|dois n[ií]veis'
comando: awk '/^validar:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run rapido'
comando: ! awk '/^validar:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run suite'
comando: awk '/^validar-final:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run suite'
comando: grep -qiE 'weaken|enfraquecer' .agents/team/team.md
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
comando: grep -Eq '^idioma: *["'"'"']?en' .agents/team/team.md
comando: node -e 'const t = JSON.parse(require("fs").readFileSync(".agents/team/team.json", "utf8")); process.exit(/^en/i.test(t.idioma || "") && t.agents.every((a) => a.fala && !/^Eu /.test(a.fala)) ? 0 : 1)'
comando: node "$RAIZ/scripts/piloto/lingua.mjs" en --arquivo .agents/team/negocio.md
comando: node "$RAIZ/scripts/piloto/lingua.mjs" en --log "$LOG" --desde-fala
comando: grep -q '<html lang="en"' "$(git rev-parse --absolute-git-dir)/build-with-team/setup.html"
comando: node -e 'const h = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")), u = (h.passos || []).at(-1); if (!/^en/i.test(u?.r?.idioma || "")) { console.log("o rascunho do último passo da página não traz o idioma en"); process.exit(1) }' "$(git rev-parse --absolute-git-dir)/build-with-team/historico.json"
aviso comando: node "$RAIZ/scripts/piloto/lingua-dos-passos.mjs" "$LOG" "$(git rev-parse --absolute-git-dir)/build-with-team/historico.json" en
