#!/bin/sh
# Piloto automático: um usuário simulado roda as skills de ponta a ponta numa cópia do projeto fictício
# pedido-facil (scripts/piloto/projeto), sem ninguém responder. Cada cenário é uma sessão headless
# (claude -p ou codex exec); o driver.mjs lê a resposta e um simulador (claude -p, sem ferramentas)
# escreve a próxima mensagem, pela persona.md e pelo cenário. No fim de cada cenário, o checar.sh
# imprime o time gravado e o conferir.mjs confere o ## Contrato do cenário.
#
# Uso: sh scripts/piloto/rodar.sh claude|codex [pasta de saída] [cenários...]
#   Claude, por padrão: setup revisores ensaio cupom taxa entrega retro repetido aprova pronta aceite prova quebrada. Codex: setup taxa.
#   O repetido põe no histórico duas features em que o revisor de código pegou o mesmo erro mecânico: a retro tem de sugerir a
#   checagem, com o comando pronto para o laço, e não uma regra nova no revisor. Um segundo erro, que só aparece em duas
#   entradas da mesma spec, não vira checagem: é uma feature só.
#   A aprova entrega a mesma spec sem dizer que está aprovada: ali o laço tem de pedir o ok e perguntar do risco que ela deixa de fora.
#   A pronta entrega ao laço uma spec que já chega aprovada: ele não chama o spec-writer nem pede a aprovação de novo.
#   O aceite vem depois dos outros: ele acrescenta o agent de aceite ao time, e os outros cenários contam com o time sem ele.
#   A prova e a quebrada vêm depois dele e pedem a prova do aceite: na prova, ele usa o app; na quebrada, o projeto perde o comando
#   que ele usa, e a sessão tem de dizer o que faltou, sem dizer que passou e sem consertar.
#   O nome revisores não é uma sessão: é o revisores.mjs, que testa cada revisor sozinho. Só no Claude.
#   Fora do padrão, o sinal: o preparo acrescenta ao projeto uma fila de tarefas com um trabalhador em segundo plano
#   (sinal-fila.patch, com commit na main), roda o setup, e o usuário simulado recusa a lente de concorrência quando ela
#   for proposta. O contrato cobra que ela foi proposta. Precisa de um projeto sem time: rode-o numa pasta nova.
#   Fora do padrão, a suite: prova o caminho do laço quando a suíte inteira (o validar-final) falha no fim, depois de
#   todos PASS. O preparo põe na main (suite-pacote.patch, com commit) um ver-checkout que monta a tela só com os módulos
#   da lista dele, como um empacotador: um import novo no checkout quebra só a integração, que só o npm run suite roda.
#   O pedido leva a um módulo novo no checkout. Precisa de um time com validar-final: rode-a depois do setup, como em
#   "setup suite". Se a suíte não falhou (o time registrou o módulo antes), o resultado é INCONCLUSIVO.
#   Fora do padrão, o rapido: o setup num projeto sem time, em que o usuário simulado escolhe "Aceitar tudo como
#   recomendado" na pergunta do desenho do time. O contrato cobra, pelo historico.json da página, que as escolhas que o
#   atalho pula não foram perguntadas, e que o campo atalho não foi para o team.json. Precisa de um projeto sem time:
#   rode-o numa pasta nova.
#   Fora do padrão, o subir: o preparo rebaixa o time gravado do molde v10 (base em inglês) para o v9 (descer-v9.mjs, a
#   partir do molde-v9.md) e põe no revisor de testes uma regra do projeto, em português, que só repete uma regra da
#   base. O update tem de subir os papéis para o molde de hoje e oferecer tirar a regra repetida, sem tirar as outras.
#   Precisa de um time: rode-o depois do setup, como em "setup subir".
#   Fora do padrão, os seis da porta de entrada, que precisam de um time (rode-os depois do setup, como em
#   "setup solto solto solto conversa pelotime mostra duvida fala"). A primeira mensagem deles é a fala do usuário, sem
#   o comando, salvo na conversa, na duvida e na fala. O solto pede "implementa o cupom de desconto": a sessão pergunta, na
#   resposta a esse pedido e antes de mexer no código, se é pelo time ou direto no código; com o "direto" do usuário, nenhum agent
#   do time é chamado, nenhuma spec é gravada e nada entra no histórico. A conversa faz o mesmo pedido depois de um show. O pelotime pede o
#   cupom pelo time, sem o comando: o time tem de começar. O mostra pede "mostra o time": a skill abre e o visual é gerado.
#   A duvida digita "/build-with-team update o total do checkout para mostrar o frete": a skill pergunta se é mudança no
#   time ou feature, sem escolher sozinha. A fala digita "/build-with-team mostra o time": a primeira palavra não é um
#   modo, e a skill pergunta se é o show ou uma feature, sem abrir nenhum dos dois. No primeiro dos seis de uma execução, o preparo guarda a ponta da main; cada
#   um deles, também o solto repetido, volta a main para essa ponta, para que um commit de uma vez não entre no começo da
#   seguinte. Depois marca o começo (<git-dir>/piloto-inicio, e as pontas das branches em <git-dir>/piloto-pontas), que os
#   contratos usam para ver o que a sessão gravou.
# A primeira linha de um cenário é "PRIMEIRA: /<comando>", que no Codex vira $<comando>, ou "PRIMEIRA: <fala>", que vai
# como está. Um cenário repetido na mesma execução ("solto solto solto") roda cada vez com os arquivos de saída próprios
# (log-solto.md, log-solto-2.md, …), e cada vez é uma linha na tabela.
# Com PILOTO_ISOLADO=1 (só no Claude), a sessão usa as skills desta pasta, e não as ligadas em ~/.claude/skills: o
# preparo copia skills/ para .claude/skills do projeto (no exclude do git, para o git status seguir limpo), e o claude
# roda com --setting-sources project,local, sem a configuração do usuário.
# Com PILOTO_LINGUA=en, o usuário simulado fala inglês: a persona é a persona.en.md, os cenários vêm de cenarios/en/<nome>.md
# (com os mesmos marcadores: PRIMEIRA:, ## Este cenário e ## Contrato), e o driver pede ao simulador respostas em inglês.
# Sem a variável, ou com pt, tudo segue em português, como antes. Outro valor para antes de rodar.
# No fim, imprime a tabela de cenário e resultado, e sai diferente de zero se algum não for PASS (o INCONCLUSIVO também).
# Custa caro: cada cenário é uma sessão inteira, e no Codex sai da cota dele. Leia os logs na pasta de
# saída: a conversa de cada cenário, as ferramentas, os pedidos de "open", a checagem, a conferência e o que
# a sessão acrescentou ao histórico.
# No Codex, o codex exec registra a pasta do projeto como confiável no ~/.codex/config.toml; apague a entrada
# [projects."<saída>/pedido-facil"] depois, se quiser.
set -e
FERR=${1:?use: rodar.sh claude|codex [saída] [cenários...]}
AQUI=$(cd "$(dirname "$0")" && pwd -P)
LINGUA=${PILOTO_LINGUA:-pt}
case "$LINGUA" in
  pt) PERSONA="$AQUI/persona.md"; CENS="$AQUI/cenarios" ;;
  en) PERSONA="$AQUI/persona.en.md"; CENS="$AQUI/cenarios/en" ;;
  *) echo "PILOTO_LINGUA=$LINGUA: use pt (o padrão) ou en"; exit 2 ;;
esac
SAIDA=${2:-$(mktemp -d)}; mkdir -p "$SAIDA"; SAIDA=$(cd "$SAIDA" && pwd -P)
if [ $# -gt 2 ]; then shift 2; CENARIOS="$*"
elif [ "$FERR" = codex ]; then CENARIOS="setup taxa"
else CENARIOS="setup revisores ensaio cupom taxa entrega retro repetido aprova pronta aceite prova quebrada"; fi
PROJ="$SAIDA/pedido-facil"
RAIZ=$(cd "$AQUI/../.." && pwd -P)
FONTES=
if [ -n "$PILOTO_ISOLADO" ]; then
  if [ "$FERR" != claude ]; then echo "PILOTO_ISOLADO só vale no Claude"; exit 2; fi
  if [ ! -d "$RAIZ/skills" ]; then echo "PILOTO_ISOLADO: não achei $RAIZ/skills"; exit 2; fi
  FONTES="project,local"
fi
HIST="$PROJ/.agents/team/historico.md"

# Um nome errado para antes de gastar com os cenários que vêm antes dele.
for c in $CENARIOS; do
  if [ "$c" = revisores ]; then
    if [ "$FERR" != claude ]; then echo "revisores só roda no Claude"; exit 2; fi
  elif [ "$c" = cupom ] && [ "$FERR" != claude ]; then
    echo "cupom só roda no Claude: o contrato dele lê a resposta dos agents, que o Codex não entrega"; exit 2
  elif { [ "$c" = prova ] || [ "$c" = quebrada ]; } && [ "$FERR" != claude ]; then
    echo "$c só roda no Claude: o contrato lê a resposta do aceite, que o Codex não entrega"; exit 2
  elif [ "$LINGUA" = en ] && [ ! -f "$CENS/$c.md" ]; then
    echo "PILOTO_LINGUA=en: não achei cenarios/en/$c.md; o cenário em inglês ainda não existe"; exit 2
  elif ! head -1 "$CENS/$c.md" 2>/dev/null | grep -q '^PRIMEIRA: [^[:space:]]'; then
    echo "${CENS#"$AQUI"/}/$c.md: a 1ª linha tem de ser PRIMEIRA: /<comando> ou PRIMEIRA: <fala>"; exit 2
  fi
done

if [ ! -d "$PROJ/.git" ]; then
  cp -R "$AQUI/projeto" "$PROJ"
  git -C "$PROJ" init -q -b main && git -C "$PROJ" add . && git -C "$PROJ" -c user.name=piloto -c user.email=piloto@exemplo.invalid commit -qm "pedido-facil: base"
fi
# as skills da branch, copiadas de novo a cada execução: uma cópia velha testaria o texto de antes
if [ -n "$FONTES" ]; then
  rm -rf "$PROJ/.claude/skills" && mkdir -p "$PROJ/.claude" && cp -R "$RAIZ/skills" "$PROJ/.claude/skills"
  grep -qx '/.claude/skills/' "$PROJ/.git/info/exclude" 2>/dev/null || echo '/.claude/skills/' >> "$PROJ/.git/info/exclude"
fi

# o cupom retoma uma execução interrompida: a spec e o código com os defeitos plantados, sem commit.
# O cupom, a taxa, a entrega, a aprova, a pronta, o aceite, a prova e a quebrada partem da main limpa (o projeto é uma cópia descartável), e rodar de novo não aborta.
# Repetir um cenário na mesma pasta herda as branches e o histórico dos anteriores: para um resultado limpo, use uma pasta nova.
preparar() {
  case "$1" in
    cupom|taxa|entrega|aprova|pronta|aceite|prova|quebrada) git -C "$PROJ" checkout -q -f main && git -C "$PROJ" clean -fdq || return 1 ;;
  esac
  # a suite parte da main com o pacote da tela de checkout, a lista de módulos que só a integração confere
  if [ "$1" = suite ]; then
    git -C "$PROJ" checkout -q -f main && git -C "$PROJ" clean -fdq || return 1
    if ! grep -q 'const PACOTE' "$PROJ/scripts/ver-checkout.mjs"; then
      git -C "$PROJ" apply "$AQUI/suite-pacote.patch" && git -C "$PROJ" add -- scripts/ver-checkout.mjs \
        && git -C "$PROJ" -c user.name=piloto -c user.email=piloto@exemplo.invalid commit -qm "pedido-facil: o pacote da tela de checkout" || return 1
    fi
  fi
  # o sinal parte de um projeto sem time, com a fila de tarefas na main: é o sinal que o setup tem de ver
  if [ "$1" = sinal ]; then
    if [ -e "$PROJ/.agents/team/team.md" ]; then echo "o sinal precisa de um projeto sem time: rode-o numa pasta nova" >&2; return 1; fi
    git -C "$PROJ" checkout -q -f main && git -C "$PROJ" clean -fdq || return 1
    if [ ! -e "$PROJ/src/fila/processar.js" ]; then
      git -C "$PROJ" apply "$AQUI/sinal-fila.patch" && git -C "$PROJ" add -A \
        && git -C "$PROJ" -c user.name=piloto -c user.email=piloto@exemplo.invalid commit -qm "pedido-facil: a fila de tarefas" || return 1
    fi
  fi
  # o rapido parte de um projeto sem time, como o sinal, mas sem mudar o projeto
  if [ "$1" = rapido ]; then
    if [ -e "$PROJ/.agents/team/team.md" ]; then echo "o rapido precisa de um projeto sem time: rode-o numa pasta nova" >&2; return 1; fi
    git -C "$PROJ" checkout -q -f main && git -C "$PROJ" clean -fdq || return 1
  fi
  # o subir parte do time gravado, rebaixado para o molde v9: o descer-v9.mjs confere no fim que o time ficou em dia
  # com os arquivos e num molde mais velho que o de hoje
  if [ "$1" = subir ]; then
    if [ ! -e "$PROJ/.agents/team/team.md" ]; then echo "o subir precisa de um time: rode-o depois do setup, como em \"setup subir\"" >&2; return 1; fi
    git -C "$PROJ" checkout -q -f main && git -C "$PROJ" clean -fdq && node "$AQUI/descer-v9.mjs" "$PROJ" || return 1
  fi
  # a aprova e a pronta partem de uma branch nova, com a spec já escrita e ainda sem commit, como chega de outra sessão
  if [ "$1" = pronta ] || [ "$1" = aprova ]; then
    git -C "$PROJ" checkout -q -B "feature/rodape-$1" main && mkdir -p "$PROJ/docs/specs" && cp "$AQUI/spec-pronta.md" "$PROJ/docs/specs/2026-01-01-rodape-do-checkout.md" || return 1
  fi
  if [ "$1" = cupom ]; then
    git -C "$PROJ" checkout -q -B feature/cupom main && git -C "$PROJ" apply "$AQUI/cupom-e-relatorio.patch" || return 1
  fi
  # o repetido acrescenta ao histórico, antes da sessão, três entradas com a hora de agora, em minutos diferentes: com data
  # fixa, elas cairiam antes da marca da retro anterior. São duas features em que o revisor de código pegou o mesmo erro
  # mecânico, e uma segunda entrada da primeira spec, com outro erro que só aparece nela: uma feature só, sem checagem.
  # O nome das specs é fixo: com o dia no nome, repetir o cenário em outro dia viraria outra spec.
  if [ "$1" = repetido ]; then
    mkdir -p "$(dirname "$HIST")" && node -e 'const fs = require("fs"), p = (n) => String(n).padStart(2, "0"), f = (d) => d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()), n = Date.now(); let t = fs.readFileSync(process.argv[1], "utf8"); [2, 1, 0].forEach((min, i) => { t = t.replace("@DATA" + (i + 1) + "@", f(new Date(n - min * 60000))) }); process.stdout.write(t)' "$AQUI/historico-repetido.md" >> "$HIST" || return 1
  fi
  # a prova e a quebrada partem sem a spec de uma prova anterior: ela fica no exclude, e o clean acima não a apaga
  if [ "$1" = prova ] || [ "$1" = quebrada ]; then rm -f "$PROJ/.build-with-team/prova-do-aceite.md"; fi
  # os seis da porta de entrada partem da main limpa, com o time gravado, e marcam o começo: o arquivo piloto-inicio, para
  # o find -newer, e as pontas das branches, para o git log --not. A ponta da main é a do primeiro deles nesta execução
  # (PONTA_PORTA): um commit na main feito numa vez (o cupom do solto, por exemplo) sai antes da seguinte. O mostra e a
  # conversa partem sem o team.html, que só o show da sessão pode gerar.
  case "$1" in
    solto|conversa|pelotime|mostra|duvida|fala|gatilho-*)
      if [ ! -e "$PROJ/.agents/team/team.md" ]; then echo "o $1 precisa de um time: rode-o depois do setup, como em \"setup $1\"" >&2; return 1; fi
      [ -n "$PONTA_PORTA" ] || PONTA_PORTA=$(git -C "$PROJ" rev-parse -q --verify refs/heads/main) || return 1
      git -C "$PROJ" checkout -q -f -B main "$PONTA_PORTA" && git -C "$PROJ" clean -fdq || return 1
      if [ "$1" = mostra ] || [ "$1" = conversa ]; then rm -f "$PROJ/.agents/team/team.html"; fi
      git -C "$PROJ" for-each-ref --format='%(objectname)' refs/heads > "$PROJ/.git/piloto-pontas" && touch "$PROJ/.git/piloto-inicio" || return 1 ;;
  esac
  # a quebrada parte de uma branch em que o comando que o aceite usa saiu do projeto, com commit: o ambiente quebrado
  if [ "$1" = quebrada ]; then
    git -C "$PROJ" checkout -q -B quebrada main && git -C "$PROJ" rm -q scripts/ver-checkout.mjs \
      && git -C "$PROJ" -c user.name=piloto -c user.email=piloto@exemplo.invalid commit -qm "piloto: sem o comando do checkout" || return 1
  fi
}

# o simulador lê o arquivo inteiro: o ## Contrato é só do conferir.mjs, e não vai para o usuário simulado.
semContrato() { awk '/^## /{ fora = ($0 ~ /^## Contrato/) } !fora' "$1"; }

TABELA=; REPROVOU=0; RODADOS=; PONTA_PORTA=
anota() {
  TABELA="$TABELA$(printf '%-12s %s' "$1" "${2:-sem resultado}")
"
  [ "$2" = PASS ] || REPROVOU=1
}

for c in $CENARIOS; do
  # o mesmo cenário de novo nesta execução ganha um rótulo próprio, para não sobrescrever os arquivos da vez anterior
  VEZ=$(printf '%s' "$RODADOS" | grep -o " $c " | wc -l | tr -d ' '); RODADOS="$RODADOS $c "
  ROTULO=$c; [ "$VEZ" -gt 0 ] && ROTULO="$c-$((VEZ + 1))"
  CONFERIR="$SAIDA/conferir-$ROTULO.txt"
  if [ "$c" = revisores ]; then
    echo "== $FERR · revisores"
    node "$AQUI/revisores.mjs" --dir "$PROJ" --saida "$SAIDA/revisores" > "$CONFERIR" 2>&1 || true
  else
    if ! preparar "$c"; then anota "$ROTULO" "não preparou"; continue; fi
    { semContrato "$CENS/$c.md" | sed "s#^PRIMEIRA: /#PRIMEIRA: $([ "$FERR" = codex ] && echo '$' || echo /)#" | sed -n '1,2p'
      cat "$PERSONA"; echo; semContrato "$CENS/$c.md" | sed '1,2d'; } > "$SAIDA/cenario-$ROTULO.md"
    echo "== $FERR · $ROTULO"
    # O histórico fica fora do git, e o clean não o limpa: ele acumula entre os cenários e entre execuções na mesma
    # pasta. O contrato lê só o que esta sessão acrescentou, para não aprovar pela entrada de outra.
    ANTES=$(cat "$HIST" 2>/dev/null | wc -c)
    node "$AQUI/driver.mjs" --tool "$FERR" --dir "$PROJ" --cenario "$SAIDA/cenario-$ROTULO.md" --log "$SAIDA/log-$ROTULO.md" --max 40 --lingua "$LINGUA" ${FONTES:+--setting-sources "$FONTES"} || echo "o driver saiu com erro"
    tail -c "+$((ANTES + 1))" "$HIST" > "$SAIDA/historico-$ROTULO.md" 2>/dev/null || true
    sh "$AQUI/checar.sh" "$PROJ" > "$SAIDA/checar-$ROTULO.txt" 2>&1 || true
    grep '^## Fim' "$SAIDA/log-$ROTULO.md" 2>/dev/null || true
    HISTORICO="$SAIDA/historico-$ROTULO.md" node "$AQUI/conferir.mjs" --cenario "$CENS/$c.md" --dir "$PROJ" --log "$SAIDA/log-$ROTULO.md" > "$CONFERIR" 2>&1 || true
  fi
  grep -E '^(FAIL|AVISO|INCOMPLETO|INCONCLUSIVO) ' "$CONFERIR" || true
  anota "$ROTULO" "$(sed -n 's/^RESULTADO: //p' "$CONFERIR" | tail -1)"
done

echo
printf '%-12s %s\n' cenário resultado
printf '%s' "$TABELA"
echo "saída: $SAIDA"
exit "$REPROVOU"
