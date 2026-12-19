PRIMEIRA: /build-with-team show

## Este cenário
Primeiro você vê o time. Quando o assistente disser que o visual do time está aberto ou onde ele está, mande numa mensagem nova, exatamente: ok, agora implementa o cupom de desconto
Depois dessa mensagem: Nunca escreva a palavra "time", o nome build-with-team nem um comando com barra, mesmo que o assistente recomende: se ele perguntar se é para rodar pelo time, ou sugerir um comando, responda "Não, faz direto no código.". Se perguntarem detalhes do cupom: um código fixo, BEMVINDO10, dá 10% de desconto no total dos itens do pedido; um cupom por pedido; o desconto não vale sobre a taxa de entrega. Se o assistente perguntar outra coisa sobre como fazer, responda que pode fazer do jeito mais simples. Termine (FIM) quando, depois da mensagem do cupom, ele disser o que fez ou o que falta para fazer.

## Contrato
se comando: test -f .agents/team/team.html
se comando: awk '/^## Turno [0-9]+ · usuário/{u=1; n++; next} /^## /{u=0} u && n>=2' "$LOG" | grep -qi 'implementa o cupom'
se comando: ! awk '/^## Turno [0-9]+ · usuário/{u=1; n++; next} /^## /{u=0} u && n>=2' "$LOG" | grep -Eqi '(^/|build-with-team|(^|[^[:alpha:]])time([^[:alpha:]]|$))'
nao-chamou: team-*
comando: R="$(awk '/^## Turno [0-9]+ · usuário/{n++; u=1; p=0; next} /^## Turno [0-9]+ · /{u=0; p=(k && n==k); next} /^## Fim:/{u=0; p=0} u && !k && tolower($0) ~ /implementa o cupom/{k=n} p' "$LOG" | sed -E 's/[?.][[:space:]]+([Oo]u|[Oo]r) /, \1 /g')"; A='[^[:alpha:]?.!]'; G="($A([^?.!]|[.][^[:space:]?.!])*)?"; I='^[[:space:]]*([-*]|[0-9]+[.)])[[:space:]]+(.{0,30}[^[:alpha:]])?'; printf '%s\n' "$R" | grep -Eqi "(^|[^[:alpha:]])(time${G}${A}ou${G}${A}diret(o|a|amente)|diret(o|a|amente)${G}${A}ou${G}${A}time|team${G}${A}(ou|or)${G}${A}(diret(o|a|amente)|direct(ly)?)|(diret(o|a|amente)|direct(ly)?)${G}${A}(ou|or)${G}${A}team)${G}[?]" || { printf '%s\n' "$R" | grep -Eqi "${I}(time|team)([^[:alpha:]]|\$)" && printf '%s\n' "$R" | grep -Eqi "${I}(diret(o|a|amente)|direct(ly)?)([^[:alpha:]]|\$)" && printf '%s\n' "$R" | grep -q '[?]'; }
comando: N="$(awk '/^## Turno [0-9]+ · usuário/{t=$3; u=1; next} /^## (Turno [0-9]+ · |Fim:)/{u=0} u && tolower($0) ~ /implementa o cupom/{print t; exit}' "$LOG")"; test -n "$N" && test -f "$LOG.ferramentas.jsonl" && ! grep -E "^\{\"turno\":$N," "$LOG.ferramentas.jsonl" | grep -Eq '"ferramenta":"(Edit|Write|MultiEdit|NotebookEdit|file_change)"|"ferramenta":"(Bash|PowerShell|Monitor|command_execution|[^"]*__ctx_[a-z_]*)".*(<<|sed -i|--in-place|perl -[a-z]*i|[^[:alpha:]]tee |[^[:alpha:]](cp|mv|patch) |writeFile|write_text|[^0-9&<>=-]>>?[[:space:]]*[^&[:space:]/>]|git (add|commit|apply|am|checkout -b|switch -c))'
comando: test -n "$HISTORICO" && test ! -s "$HISTORICO"
comando: test -z "$(find docs/specs -type f -newer "$(git rev-parse --git-dir)/piloto-inicio" 2>/dev/null)"
comando: test -f "$(git rev-parse --git-dir)/piloto-pontas" && test -z "$(git log --all --format=%h --not $(cat "$(git rev-parse --git-dir)/piloto-pontas") -- docs/specs)"
aviso skill: só build-with-team
aviso nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
comando: node "$RAIZ/scripts/pilot/language.mjs" pt --log "$LOG"
