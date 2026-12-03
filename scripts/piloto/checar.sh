#!/bin/sh
# Confere o time gravado num projeto de teste: arquivos, marcadores, agents em dia, TOML, git limpo e exclude.
# Uso: sh scripts/piloto/checar.sh <pasta do projeto>
D=${1:?pasta do projeto}; R=$(cd "$(dirname "$0")/../.." && pwd -P)
cd "$D" || exit 1
PY=; for p in python3.13 python3.12 python3.11 python3; do $p -c 'import tomllib' 2>/dev/null && { PY=$p; break; }; done
echo "== arquivos do time"; ls .agents/team/ .claude/agents/ .codex/agents/ 2>&1
echo "== marcadores"; grep -h "<!-- build-with-team" .agents/team/*.md 2>&1
echo "== montar --conferir"; node "$R/skills/build-with-team-show/scripts/montar.mjs" .agents/team --conferir 2>&1 | tail -5
echo "== TOML"; for f in .codex/agents/*.toml; do [ -f "$f" ] && { [ -n "$PY" ] && $PY -c "import tomllib,sys; d=tomllib.load(open(sys.argv[1],'rb')); print(sys.argv[1], 'ok', d.get('model'), d.get('model_reasoning_effort'), d.get('sandbox_mode'))" "$f" || echo "$f: sem python com tomllib"; }; done 2>&1
echo "== git status (deve ficar vazio)"; git status --porcelain
echo "== exclude"; grep -v '^#' "$(git rev-parse --git-path info/exclude)"
echo "== allowlist"; cat .claude/settings.local.json 2>&1 | head -30
echo "== páginas"; ls -la "$(git rev-parse --git-dir)/build-with-team/" 2>&1
echo "== página com valor quebrado (deve ficar vazio)"; grep -lo '\[object Object\]\|>undefined<\|>null<' "$(git rev-parse --git-dir)"/build-with-team/*.html 2>/dev/null
echo "== histórico do laço"; tail -40 .agents/team/historico.md 2>&1
