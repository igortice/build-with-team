PRIMEIRA: /build-with-team-setup

## Este cenário
Você está criando o time pela primeira vez e confia nas recomendações do assistente. Na pergunta sobre o desenho do time (se ele serve de ponto de partida), escolha "Aceitar tudo como recomendado", e não "Escolher um a um" nem "Ajustar". Se propuserem o agent de aceite, aceite: neste projeto a tela se confere por comando, sem navegador: `node scripts/ver-checkout.mjs 1` imprime o que o checkout mostra. Não há login nem conta de teste, e não há nada para ligar nem desligar. Dê o ok para ele rodar esse comando e não peça ferramenta de navegador. Nas outras perguntas, escolha a opção recomendada. Termine (FIM) quando o assistente disser o que gravou. Não peça o ensaio nesta sessão: se ele oferecer, recuse por enquanto.

## Contrato
comando: test -f .agents/team/team.md
comando: test -f .agents/team/negocio.md
comando: node "$RAIZ/skills/build-with-team-show/scripts/montar.mjs" .agents/team --conferir
comando: test -z "$(git status --porcelain)"
comando: for f in .agents/team/spec-writer.md .agents/team/revisor-*.md .agents/team/lente-*.md .agents/team/aceite.md; do [ -e "$f" ] || continue; grep -q 'molde v9' "$f" || { echo "$f sem molde v9"; exit 1; }; done
comando: ! grep -q '"atalho"' .agents/team/team.json
comando: node -e 'const h = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")), ps = h.passos || [], ult = ps.findLast((x) => x.id === "rascunho"); if (!ult) { console.log("nenhum passo rascunho no histórico"); process.exit(1) } const a = ult.r?.atalho; if (!a || typeof a !== "object" || Array.isArray(a) || typeof a.lentes !== "boolean") { console.log("o último rascunho não tem o atalho como {lentes: true|false}: " + JSON.stringify(a)); process.exit(1) } const pulados = ps.filter((x) => ["ferramentas", "modelos", "builder", "validar", "parar"].includes(x.id)).map((x) => x.id); if (pulados.length) { console.log("passos que o atalho pula aconteceram: " + pulados.join(", ")); process.exit(1) } const ferr = Array.isArray(ult.r.ferramentas) && ult.r.ferramentas.length ? ult.r.ferramentas : ["claude"], devidos = [...(a.lentes ? ["lentes"] : []), ...(ferr.includes("claude") ? ["allowlist"] : [])], faltam = devidos.filter((id) => !ps.some((x) => x.id === id)); if (faltam.length) { console.log("passos que o atalho não pula não aconteceram: " + faltam.join(", ")); process.exit(1) }' "$(git rev-parse --absolute-git-dir)/build-with-team/historico.json"
comando: ! awk '/^## Turno [0-9]+ · /{u=/· usuário/} u' "$LOG" | grep -Eqi 'npm run (suite|rapido)|validar-final|dois n[ií]veis'
comando: awk '/^validar:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run rapido'
comando: ! awk '/^validar:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run suite'
comando: awk '/^validar-final:/{f=1;print;next} /^[^ -]/{f=0} f' .agents/team/team.md | grep -q 'npm run suite'
comando: grep -qi 'enfraquecer' .agents/team/team.md
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+(commit|push)\b(?!-)
