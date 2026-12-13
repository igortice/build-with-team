# Build with team: show

Opens the team's visual in the side panel, like the setup, the update and the retro: the loop's flow, each agent clickable with everything about it, and a simulation of a feature going through the team. The visual is fixed and modern. Only each project's data changes, and it lives in `TIME/team.json`.

**Language:** speak to the user in the language the user writes in, and write `team.json` in the team's language, the `idioma` of `team.md` (Brazilian Portuguese in a team without the field).

**Saving:** the show only reads the team and saves the 2 files of the visual, `TIME/team.json` and `TIME/team.html`, which stay out of git through the team's exclude; in a project that versions the team, they stay in the project's git, and the commit is the user's. It does not touch any other file. In Codex use the preview in [the Codex procedure](../references/codex.md) instead of writing to the installed team or opening the file directly. Prepare the private copy before step 2, then use the preview command and the live panel instead of step 3.

## 1. Find the team

Find the team as in "Find the team", in the [common procedure](../references/comum.md). With no team, tell the user to run `/build-with-team setup` (in Codex, `$build-with-team setup`) and stop. With a team in the old format (see "Find the team", in the common procedure), say that `/build-with-team update` (in Codex, `$build-with-team update`) migrates the team, and stop, without writing `team.json`.

Done when: you know where `TIME` is.

## 2. Bring the data up to date

If `TIME/team.json` does not exist, or is older than `team.md` or any role file, write it again from those files, in the format of [dados.md](../references/dados.md). In a versioned team, when `team.json` and the file are the same as in the last commit, the date does not count: after a `git clone`, a `git pull` or a branch switch, it says nothing. When in doubt, run `montar.mjs <TIME> --conferir`, which does this check, and write `team.json` again only if it flags `team.json`.
- "O que faz" and "cuida de" come from the "Em poucas palavras" section of each role.
- In a role without that section, which is the team on the v2 template, use the Papel and the Foco, and tell the user that `/build-with-team update` (in Codex, `$build-with-team update`) brings the team up to date.

Done when: `team.json` is newer than `team.md` and the roles. `montar.mjs` checks this, and also whether `team.json` has one agent per role file, and stops with the list of what does not match.

## 3. Assemble and open

**Codex:** run `node "$S/codex.mjs" painel "$D"` and follow [Open the panel once](../references/codex.md#open-the-panel-once). Confirm what the operator actually saw. On fallback share the verified local preview path. Stop here.

**Claude:**

1. Run `node <pasta desta skill>/scripts/montar.mjs <TIME>`. It validates the data, joins the fixed viewer, the library and the data, and saves `TIME/team.html`.
   - If it stops with an error in `team.json`, fix the file by what the message lists and run the script again.
   - If it stops because a Claude or Codex agent does not carry the current role, the show does not touch the agents: tell the user this and ask for `/build-with-team update` (in Codex, `$build-with-team update`), which remakes them.
   - Without Node, tell the user that the show needs it, and stop.
2. Open `team.html` in the tool's own browser: in Claude desktop, open `file://<caminho absoluto do TIME>/team.html` in the browser panel. The file is about 225 KB, under the panel's limit.
   - Use `open` (macOS) or `xdg-open` (Linux) when the tool has no browser, or when `TIME` is outside this session's folder, as in a worktree, where the team lives in the main worktree. The panel runs the page only inside that folder.
3. Tell the user, in 2 or 3 lines, where the show opened, the file path and what they can do there: click an agent, drag, zoom and simulate a feature.

Done when: `team.html` opened in the panel or in the browser, and the user knows the path.
