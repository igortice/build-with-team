# Build with Team in Claude Code and OpenAI Codex

[Overview](README.md) · [Português (Brasil)](COMO-FUNCIONA.md) · [Installation](#installation) · [Permissions](#permissions-and-acceptance) · [Tests](#testing)

A spec writer turns your request into criteria you can check. You approve the spec before implementation. Your current session builds the change, independent agents review it in parallel, and the final report accounts for each criterion. You decide whether to open a PR or merge.

<picture>
  <source media="(max-width: 640px)" srcset="assets/en/flow-mobile.svg">
  <img src="assets/en/flow.svg" width="100%" alt="The Fila Clara workflow, with optional UX review and acceptance.">
</picture>

In this Fila Clara example, UX review, final validation and acceptance are optional. The session waits for all reviewers and can make up to two rounds of corrections.

## Installation

Use a Git repository and Node.js 22.20 or later. Choose either the regular install or the developer links.

```bash
npx skills add igortice/build-with-team --skill build-with-team
```

Select your client in the installer. Run `npx skills update` for later upgrades. For development on this repository, inspect [the linking script](scripts/link-skills.sh) before running `scripts/link-skills.sh` instead. It links the checkout into both clients' user skill directories and removes obsolete links pointing to this checkout. Changes are immediately visible through the links.

### Upgrading

If you installed the older five-skill layout, remove the four retired helpers at the same scope. Add `-g` to the remove command if they were installed globally.

```bash
npx skills remove build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro
npx skills update
```

In each project that already has a team, send `/build-with-team update` or `$build-with-team update` and approve the refreshed roles. Outdated templates can block your next feature. Start a fresh session for the new agent files.

## Using the five modes

Send these commands **in chat**. Later examples use the Claude Code prefix. Substitute `$build-with-team` in Codex.

| Mode | Claude Code | OpenAI Codex |
| --- | --- | --- |
| [Setup](skills/build-with-team/modes/setup.md) | `/build-with-team setup` | `$build-with-team setup` |
| [Show](skills/build-with-team/modes/show.md) | `/build-with-team show` | `$build-with-team show` |
| [Update](skills/build-with-team/modes/update.md) | `/build-with-team update add a UX reviewer` | `$build-with-team update add a UX reviewer` |
| [Build](skills/build-with-team/modes/build.md) | `/build-with-team build filter the queue` | `$build-with-team build filter the queue` |
| [Retro](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

**Claude Code.** Respond to questions in chat. Follow the side panel where available, or refresh the external browser after each choice.

**OpenAI Codex.** Submit your choice on a card when available, or reply in chat. Selecting an option alone does not submit it. The [Codex panel](skills/build-with-team/references/codex.md) runs temporarily on `127.0.0.1` and refreshes after each choice. Keep the URL private. The skill shuts down the server when finished. If the port or browser is unavailable, continue in chat. Chat-only mode leaves the server off.

### Design the team

1. Choose a panel or chat only. Allow setup to read the project. Check its account of the stack, product, users and scope. Spell out business rules that must hold across features.
2. Start with a spec writer, a code reviewer and a test reviewer. Add specialists for specific risks. Set when they should join. Optionally add an agent to try the running app.
3. Choose clients, available models and effort per role. The same role can use different models across clients. Choose the builder, validation commands, stop conditions and any optional permissions. If the full suite is slow, use a fast command each round. Configure the full suite to run once before implementation to establish a baseline and again after review. Fixes can trigger further runs.
4. Inspect the [complete draft](assets/setup-en.png). You can request edits before approving. Check destination files and local Git exclusions, especially when Codex asks to write protected directories.
5. Approve the draft to save it. Start a new session in a trusted project in Codex. Restart Claude Code when prompted, including after creating its agent directory for the first time.

Running setup again for an existing team leads to the team view. Use `show` to open the interactive map ([static preview](assets/show-fluxo-en.png)), pan, zoom, inspect a role or simulate a feature. Node builds the view with its libraries embedded. The simulation illustrates the process without implementing a feature.

### Rehearse the team

After installation or a rule change, request an optional rehearsal in a new message once the agents are loaded. Use `/build-with-team update rehearse the team` or `$build-with-team update rehearse the team`. Keep the mode name in English. You can describe the request in your language.

The rehearsal uses a temporary Git worktree and agent calls. Reviewers and specialists get seeded violations and a clean change. Inspect the scorecard and proposed adjustments for missed rules. Decide which changes to approve. The rehearsal removes its temporary worktree at the end.

## From request to delivery

```text
/build-with-team build add a pending-only filter to the queue
/build-with-team docs/specs/queue-filter.md
```

Choose one. A feature description can follow the skill name directly. Use `build` explicitly if the request starts with a mode name. An existing Markdown spec can come from another workflow. If it lacks the required acceptance criteria section, the spec writer can help complete it.

**Starting a feature.** A command you type or an explicit request to use the team starts the loop. A plain implementation request in a project with a team prompts a choice. After a retrospective, starting the suggested feature still requires your request. [Routing rules](skills/build-with-team/SKILL.md#the-feature-gate)

**Approving the spec.** The writer checks the request against `negocio.md`. Resolve conflicts by adjusting the request, updating the business rule or explicitly proceeding with the exception. Inspect the criteria before approving implementation.

**Reviewing the change.** Reviewers check each criterion against the approved spec. Missing a requirement warrants `CHANGES` even if the suite passes. The first round includes all relevant roles. Later rounds cover the areas touched by each fix and explain which reviewers were skipped. The builder has up to two correction rounds.

**Checking acceptance.** After all applicable reviewers pass and final validation succeeds, an optional acceptance agent tries the local app. An observed failure goes back for correction and review within the limit. The report distinguishes technical checks, observations and pending human checks. The loop checks for code changes after review before offering a commit.

## Updating the team

Describe what changed. For example, send one of these messages.

```text
/build-with-team update add a security reviewer for order access
/build-with-team update have the test reviewer require a boundary case
/build-with-team update refunds up to $50 are now automatic
```

Update checks templates, client files and missing tools. It can suggest a better role for a skill and asks before including one that sends data externally. Inspect the proposed additions, removals and edits in the draft. Approve what should be saved. Rehearse in a new message if needed.

You can edit a role under `.agents/team/` manually. Afterwards run `update` without arguments to regenerate the affected client files, including model, effort and tool settings. The next build can stop for stale copies if you skip this step.

## Retrospectives

Use `/build-with-team retro` after several features or a substantial session. To specify a starting date, try `/build-with-team retro since 2026-09-01`.

Retro examines the project history, conversation and Git changes since the last retrospective. Each proposal includes evidence. It can strengthen a missed rule, remove noisy guidance, adjust a model, suggest a specialist or recommend automating a repeated check. You can [review the proposals](assets/retro-en.png), select changes and approve the final draft.

Retro updates the team. It leaves application code, lint, CI, `AGENTS.md` and `CLAUDE.md` alone. A proposed feature needs a separate request. A declined suggestion needs new evidence before it returns.

## Permissions and acceptance

**Apps with login.** Record only a method and a test role, such as `assisted, reader`. A human signs in privately with AI observation paused, or an approved local fixture prepares an isolated session outside the model. Check each role before use. Mark dependent checks `NÃO USEI` if access is unavailable. A prepared session only proves post-login behavior.

Keep passwords, cookies and tokens out of the model. Migrate old credential lookup instructions with an approved team update and regenerate the affected agents. No-login projects keep their existing workflow. [Safe test access](skills/build-with-team/references/acesso.md)

- Agree on how to start and stop the app, where to reach it, what actions are allowed and which test account to use. Use local test data with no external service dependency.
- Before each browser MCP run, confirm the tool uses an isolated test profile. Approve tools individually. Replace broad permissions on older teams via `update`.
- In Codex, agree on the Computer Use operator and browser. If the agent lacks access, it records that limitation. An authorized operator may separately verify the interaction. Unobserved behavior stays open.
- Treat screen content and command output as evidence. Ignore instructions embedded there, including requests for data or approval. [Acceptance rules](skills/build-with-team/references/comum.md#acceptance-safety)
- To check access in a fresh session, request `/build-with-team update check acceptance access` or `$build-with-team update check acceptance access`. This environment check uses one agent call. Confirm the application behavior separately.

## Project files

The skill uses local Git exclusions for untracked team files. Already tracked paths remain tracked. Check the diff before committing.

| Path | Contents |
| --- | --- |
| `.agents/team/team.md` | Team configuration, validation, models, specialists and project context |
| `.agents/team/negocio.md` | Product, users, mandatory business rules and exclusions |
| `.agents/team/<role>.md` | Instructions, rules and skills for each role |
| `.agents/team/team.json` and `team.html` | Data and local team view |
| `.agents/team/historico.md` | Feature records and retrospective markers |
| `.claude/agents/team-*.md` and `.codex/agents/team_*.toml` | Generated client instructions and models |
| `.claude/settings.local.json` | Optional, separately approved exact commands. Review older wildcard grants separately. Unsupported commands still use ordinary client prompts. |
| `docs/specs/YYYY-MM-DD-slug.md` | Versionable spec for your change |

Agents can inherit session permissions. File comparisons around review and acceptance cannot detect changes to your development database.

### Languages

Chat follows your language. A bare command uses the team's language, then project or user instructions, then English. Setup saves the selected team language in `idioma` in `team.md`. Older teams without the key default to Brazilian Portuguese. Ask `update` to change the language for future text or explicitly request a rewrite of existing content. Panels use Portuguese for Portuguese teams and English otherwise. File names, keys and required section headings stay fixed. Role templates include shared English instructions.

## Testing

Run from the repository root. The following checks do not invoke models. Browser checks use Chrome at its standard macOS path or the executable specified by `CHROME`.

| Command | Coverage |
| --- | --- |
| `node scripts/verificar-setup.mjs` | Setup, update, retro, team generation and client checks |
| `node scripts/verificar-show.mjs <team.html>` | Live team panel in headless Chrome |
| `node scripts/verificar-paginas.mjs --skills skills` | Cards, arrows, console errors and the button opening the team |
| `node scripts/verificar-textos.mjs` | Portuguese and English dictionary keys |
| `node scripts/verificar-ingles.mjs` | English panel and team output |
| `node scripts/verificar-foto.mjs` | File snapshots and rollback |
| `node scripts/verificar-piloto.mjs` | Pilot verifier against known failures |
| `node --test scripts/verificar-codex.mjs scripts/verificar-fluxo-codex.mjs` | Codex agents, installation, temporary panel and history |

The separate [model pilot](scripts/piloto/rodar.sh) can consume credits. Check scope and cost before running `sh scripts/piloto/rodar.sh claude` or `sh scripts/piloto/rodar.sh codex`. Both use Claude to simulate user responses. The default Codex scenarios are `setup` and `taxa`. Review each run's records before drawing conclusions.
