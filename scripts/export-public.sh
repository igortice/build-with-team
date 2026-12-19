#!/bin/sh
# Monta a pasta do repositório público a partir do último commit desta pasta.
# Só vai o que está na lista abaixo; o histórico deste repositório não vai junto.
# Uso: sh scripts/export-public.sh [pasta de destino] [-m|--message "mensagem"] [-t|--tag vX.Y.Z] [--from-head]
# Padrão de destino: ../build-with-team-publico, ao lado da pasta principal.
# Rodar de novo atualiza a pasta e grava um commit novo nela. Nada é enviado: o push é à parte.
# Ficam de fora os scripts que só rodam aqui, porque leem o histórico do git deste repositório, que não vai junto
# (FICA, abaixo): o compare-modes.mjs compara cada modo com a skill antiga num commit daqui, e o check-translation.mjs
# (com o teste dele, o verify-translation.mjs) compara cada arquivo traduzido com o português de um commit daqui.
# O check-all.sh e o conferir-tudo.sh ficam também, porque chamam os três.
set -eu

VAI="skills README.md README.pt-BR.md HOW-IT-WORKS.md HOW-IT-WORKS.pt-BR.md CHANGELOG.md LICENSE skills.sh.json assets scripts"
FICA="scripts/compare-modes.mjs scripts/check-translation.mjs scripts/verify-translation.mjs scripts/check-all.sh scripts/conferir-tudo.sh"

ORIGEM=$(git rev-parse --show-toplevel)
PRINCIPAL=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
DESTINO=""
MENSAGEM=""
TAG=""
FROM_HEAD=0

usage() {
  echo "Uso: sh scripts/export-public.sh [pasta de destino] [-m|--message \"mensagem\"] [-t|--tag vX.Y.Z] [--from-head]" >&2
  exit "${1:-2}"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -m|--message)
      [ "$#" -ge 2 ] || usage 2
      MENSAGEM=$2
      shift 2
      ;;
    -t|--tag)
      [ "$#" -ge 2 ] || usage 2
      TAG=$2
      shift 2
      ;;
    --from-head)
      FROM_HEAD=1
      shift
      ;;
    -h|--help)
      usage 0
      ;;
    -*)
      echo "Opção desconhecida: $1" >&2
      usage 2
      ;;
    *)
      [ -z "$DESTINO" ] || usage 2
      DESTINO=$1
      shift
      ;;
  esac
done

DESTINO=${DESTINO:-"$(dirname "$PRINCIPAL")/build-with-team-publico"}
DE=$(git -C "$ORIGEM" rev-parse --short HEAD)

if [ "$FROM_HEAD" -eq 0 ] && [ -n "$(git -C "$ORIGEM" status --porcelain -- $VAI)" ]; then
  echo "Há mudança sem commit no que vai a público. Grave antes de exportar (ou use --from-head explicitamente)." >&2
  exit 1
fi

if [ -n "$TAG" ] && [ -d "$DESTINO/.git" ] && git -C "$DESTINO" rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "A tag $TAG já existe em $DESTINO." >&2
  exit 1
fi

# o archive vai para um arquivo antes de tocar no destino: se falhar (item da lista que não existe no commit), o script para sem apagar nem gravar nada
ARQUIVO=$(mktemp)
trap 'rm -f "$ARQUIVO"' EXIT
git -C "$ORIGEM" archive -o "$ARQUIVO" HEAD $VAI

mkdir -p "$DESTINO"
DESTINO=$(cd "$DESTINO" && pwd -P)
# o passo seguinte apaga o conteúdo do destino: só numa pasta vazia ou que já é a pasta pública
if [ "$DESTINO" = "$ORIGEM" ] || [ "$DESTINO" = "$PRINCIPAL" ] || [ -e "$DESTINO/PLAN.md" ]; then
  echo "O destino é a própria pasta de trabalho. Escolha outra." >&2; exit 1
fi
if [ ! -d "$DESTINO/.git" ] && [ -n "$(ls -A "$DESTINO")" ]; then
  echo "$DESTINO já tem arquivos e não é um repositório git. Escolha uma pasta vazia." >&2; exit 1
fi
[ -d "$DESTINO/.git" ] || git -C "$DESTINO" init -q -b main
# tira o que havia (menos o .git) para que arquivo apagado aqui suma lá também
find "$DESTINO" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
tar -x -C "$DESTINO" -f "$ARQUIVO"
for f in $FICA; do rm -f "$DESTINO/$f"; done

git -C "$DESTINO" add -A
if git -C "$DESTINO" diff --cached --quiet; then
  echo "Nada mudou em $DESTINO."
else
  if [ -n "$MENSAGEM" ]; then
    MSG=$MENSAGEM
  elif [ -n "$TAG" ]; then
    MSG="Release $TAG"
  elif git -C "$DESTINO" rev-parse -q --verify HEAD >/dev/null; then
    MSG="Atualiza a skill"
  else
    MSG="build-with-team: a skill do time, com cinco modos"
  fi
  git -C "$DESTINO" commit -q -m "$MSG"
  echo "$DESTINO: $(git -C "$DESTINO" ls-files | wc -l | tr -d ' ') arquivos, a partir de $DE."
fi

if [ -n "$TAG" ]; then
  TAG_MSG=${MENSAGEM:-"Release $TAG"}
  git -C "$DESTINO" tag -a "$TAG" -m "$TAG_MSG"
  echo "$DESTINO: tag anotada $TAG criada em $(git -C "$DESTINO" rev-parse --short HEAD)."
fi
