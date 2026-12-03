#!/usr/bin/env bash
# Dev: liga cada skills/<nome> deste repo em ~/.claude/skills (Claude Code)
# e ~/.agents/skills (Codex). Editar o repo vale na hora.
# Não mexe no que não é deste repo (por exemplo, uma instalação do npx skills)
# e remove links deste repo que ficaram órfãos (skill renomeada ou apagada).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"

for dest in "$HOME/.claude/skills" "$HOME/.agents/skills"; do
  mkdir -p "$dest"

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
