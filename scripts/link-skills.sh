#!/usr/bin/env bash
# Dev: liga cada skills/<nome> deste repo em ~/.claude/skills (Claude Code)
# e ~/.agents/skills (Codex). Editar o repo vale na hora. Hoje é uma skill só, a build-with-team, com cinco modos.
# Não mexe no que não é deste repo (por exemplo, uma instalação do npx skills)
# e remove links deste repo que ficaram órfãos (skill renomeada ou apagada).
# Os quatro nomes de antes da junção (build-with-team-setup, -show, -update e -retro) saem sempre que forem links
# para este repo, mesmo que a pasta ainda exista; os que não forem deste repo ficam, com um aviso, porque
# deixariam duas versões do time na mesma máquina.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
ANTIGOS="build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro"
SOBROU=0

for dest in "$HOME/.claude/skills" "$HOME/.agents/skills"; do
  mkdir -p "$dest"

  for antigo in $ANTIGOS; do
    target="$dest/$antigo"
    [ -e "$target" ] || [ -L "$target" ] || continue
    case "$(readlink "$target" 2>/dev/null || true)" in
      "$REPO"/skills/*) rm "$target"; echo "removido $target: a skill agora é uma só, build-with-team" ;;
      *) echo "sobrou $target, que não é deste repo: a skill agora é uma só, build-with-team (remova com npx skills remove $antigo -g)" >&2; SOBROU=1 ;;
    esac
  done

  for link in "$dest"/*; do
    [ -L "$link" ] || continue
    case "$(readlink "$link")" in
      "$REPO"/skills/*) [ -e "$link" ] || { rm "$link"; echo "removido link órfão $link"; } ;;
    esac
  done

  for src in "$REPO"/skills/*/; do
    src="${src%/}"
    [ -f "$src/SKILL.md" ] || continue
    name="$(basename "$src")"
    case " $ANTIGOS " in *" $name "*) echo "pulei $src: é um nome de antes da junção" >&2; continue ;; esac
    target="$dest/$name"
    if [ -e "$target" ] || [ -L "$target" ]; then
      case "$(readlink "$target" 2>/dev/null || true)" in
        "$src") echo "ok $name ($dest)"; continue ;;
        "$REPO"/skills/*) ;;
        *) echo "pulei $target: não é deste repo (remova com npx skills remove $name -g)" >&2; continue ;;
      esac
    fi
    ln -sfn "$src" "$target"
    echo "ligado $name -> $target"
  done
done
# sobrou um nome antigo que não é deste repo: o script fez o resto, mas sai com erro para o aviso não passar calado
[ "$SOBROU" -eq 0 ] || exit 1
