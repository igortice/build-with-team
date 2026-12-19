# Build with team: show

**Before using file names, labels or commands**, follow the [language and storage contract](../references/format.md). New Setup uses version 2. Treat the original field names and file examples below as version 1. Keep the workflow and apply the version 2 equivalents for a new team.

Opens the team's visual in the side panel, like the setup, the update and the retro: the loop's flow, each agent clickable with everything about it, and a simulation of a feature going through the team. The visual is fixed and modern. Only each project's data changes, and it lives in `TIME/team.json`.

**Language:** speak to the user in the language the user writes in, and write `team.json` in the team's language, the `idioma` of `team.md` (Brazilian Portuguese in a team without the field).

**Saving:** the show only reads the team and saves the 2 files of the visual, `TIME/team.json` and `TIME/team.html`, which stay out of git through the team's exclude; in a project that versions the team, they stay in the project's git, and the commit is the user's. It does not touch any other file. In Codex use the preview in [the Codex procedure](../references/codex.md) instead of writing to the installed team or opening the file directly. Prepare the private copy before step 2, then use the preview command and the live panel instead of step 3.

## 1. Find the team

Find the team as in "Find the team", in the [common procedure](../references/common.md). With no team, tell the user to run `/build-with-team setup` (in Codex, `$build-with-team setup`) and stop. With a single-file team with rules inside team.md and no role files (see "Find the team", in the common procedure), say that `/build-with-team update` (in Codex, `$build-with-team update`) migrates the team, and stop, without writing `team.json`.

If the original role files exist and pass the normal checks, open the team in place even when there is no `schema_version` or `idioma`. Never route a valid separate-file team to Update merely because it uses the original names.

Done when: you know where `TIME` is.

## 2. Bring the data up to date

For version 2 treat the approved `team.json` as a source. Verify the stored roles and adapters before rendering the preview. If it is absent or inconsistent, report the affected paths and stop. Never reconstruct v2 data from the original template.

For an original team, if `TIME/team.json` does not exist, or is older than `team.md` or any role file, write it again from those files, in the format of [data.md](../references/data.md). In a versioned team, when `team.json` and the file are the same as in the last commit, the date does not count: after a `git clone`, a `git pull` or a branch switch, it says nothing. When in doubt, run `assemble.mjs <TIME> --conferir`, which does this check, and write `team.json` again only if it flags `team.json`.
- Reproduce `builder.orientacoes` exactly from the manifest when present. Show only the approved team. Never query specialist catalogs or copy temporary lookup state.
- "O que faz" and "cuida de" come from the "Em poucas palavras" section of each role.
- In a role without that section, which is the team on the v2 template, use the Papel and the Foco, and tell the user that `/build-with-team update` (in Codex, `$build-with-team update`) brings the team up to date.

Done when: `team.json` is newer than `team.md` and the roles. `assemble.mjs` checks this, and also whether `team.json` has one agent per role file, and stops with the list of what does not match.

## 3. Assemble and open

**Codex:** run `node "$S/codex.mjs" painel "$D"` and follow [Open the panel once](../references/codex.md#open-the-panel-once). Confirm what the operator actually saw. On fallback share the verified local preview path. Stop here.

**Claude:**

1. Run `node <pasta desta skill>/scripts/assemble.mjs <TIME>`. It validates the data, joins the fixed viewer, the library and the data, and saves `TIME/team.html`.
   - If it stops with an error in `team.json`, fix the file by what the message lists and run the script again.
   - If it stops because a Claude or Codex agent does not carry the current role, the show does not touch the agents: tell the user this and ask for `/build-with-team update` (in Codex, `$build-with-team update`), which remakes them.
   - Without Node, tell the user that the show needs it, and stop.
2. Follow [Opening a Claude page](../references/common.md#opening-a-claude-page) with the verified absolute path to `TIME/team.html`. A worktree may keep the team outside the client's browser panel.
3. In two or three lines, report what opened, the local file path and how to explore the flow. If only the file is ready, explicitly say that the opening is unconfirmed.

Done when the page and project were confirmed, or the verified local file was provided with the opening failure clearly reported.
