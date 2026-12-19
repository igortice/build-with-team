# Build with Team in Claude Code and OpenAI Codex

[Overview](README.md) · [Português (Brasil)](HOW-IT-WORKS.pt-BR.md) · [Installation](#installation) · [Permissions](#permissions-and-acceptance) · [Tests](#testing) · [Changelog](CHANGELOG.md)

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
| [Update](skills/build-with-team/modes/update.md) | `/build-with-team update` / `update add a UX reviewer` | `$build-with-team update` / `update add a UX reviewer` |
| [Build](skills/build-with-team/modes/build.md) | `/build-with-team build filter the queue` | `$build-with-team build filter the queue` |
| [Retro](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

**Claude Code.** Respond to questions in chat. Follow the side panel where available. If the browser opens a local file, refresh the tab after each choice. A temporary preview refreshes in the same tab.

**OpenAI Codex.** Submit your choice on a card when available, or reply in chat. Selecting an option alone does not submit it. The [Codex panel](skills/build-with-team/references/codex.md) runs temporarily on `127.0.0.1` and refreshes after each choice. Keep the URL private. The skill shuts down the server when finished. If the port or browser is unavailable, continue in chat. Chat-only mode leaves the server off.

[Watch Setup](#setup) · [Explore Show](#show) · [See all four panels](README.md#follow-your-team-in-the-browser)

### Design the team

1. Choose a panel or chat only. Allow setup to read the project. Check its account of the stack, product, users and scope. Spell out business rules that must hold across features.
2. Start with a spec writer, a code reviewer and a test reviewer. Add specialists for specific risks. Set when they should join. Optionally add an agent to try the running app.
3. Choose clients, available models and effort per role. The same role can use different models across clients. Choose the builder, validation commands, stop conditions and any optional permissions. If the full suite is slow, use a fast command each round. Configure the full suite to run once before implementation to establish a baseline and again after review. Fixes can trigger further runs.
4. Inspect the [complete draft](assets/setup-en.png). You can request edits before approving. Check destination files and local Git exclusions, especially when Codex asks to write protected directories.
5. Approve the draft to save it. Start a new session in a trusted project in Codex. Restart Claude Code when prompted, including after creating its agent directory for the first time.

Running setup again for an existing team leads to the team view. Use `show` to open the interactive map ([static preview](assets/show-flow-en.png)), pan, zoom, inspect a role or simulate a feature. Node builds the view with its libraries embedded. The simulation illustrates the process without implementing a feature.

### Rehearse the team

After installation or a rule change, request an optional rehearsal in a new message once the agents are loaded. Use `/build-with-team update rehearse the team` or `$build-with-team update rehearse the team`. Keep the mode name in English. You can describe the request in your language.

Choose which reviewers and specialists to call after checking the estimated cost. Each evaluates a change with deliberate violations and a clean change. Inspect the scorecard for missed problems and false alarms. Only the adjustments you approve change the rules.

<details>
<summary>What the rehearsal creates and removes</summary>

The [rehearsal procedure](skills/build-with-team/references/common.md#team-rehearsal) creates temporary Git worktrees under `.build-with-team/ensaio/` and adds `/.build-with-team/` to the local Git exclusions if needed. It runs the configured validation commands. Cleanup removes the rehearsal worktrees and runs `git worktree prune`, which can also clear expired records for other missing worktrees. The exclusion stays. Chat-only runs also keep `ensaio.json` as the answer key.

</details>

## From request to delivery

```text
/build-with-team build add a pending-only filter to the queue
/build-with-team docs/specs/queue-filter.md
```

Choose one. A feature description can follow the skill name directly. Use `build` explicitly if the request starts with a mode name. An existing Markdown spec can come from another workflow. If it lacks the required acceptance criteria section, the spec writer can help complete it.

**Starting a feature.** A command you type or an explicit request to use the team starts the loop. A plain implementation request in a project with a team prompts a choice. After a retrospective, starting the suggested feature still requires your request. [Routing rules](skills/build-with-team/SKILL.md#the-feature-gate)

**Approving the spec.** The writer checks the request against `business.md`. Resolve conflicts by adjusting the request, updating the business rule or explicitly proceeding with the exception. Inspect the criteria before approving implementation.

**Reviewing the change.** Reviewers check each criterion against the approved spec. Missing a requirement warrants `CHANGES` even if the suite passes. The first round includes all relevant roles. Later rounds cover the areas touched by each fix and explain which reviewers were skipped. The builder has up to two correction rounds.

**Checking acceptance.** After all applicable reviewers pass and final validation succeeds, an optional acceptance agent tries the local app. An observed failure goes back for correction and review within the limit. The report distinguishes technical checks, observations and pending human checks. The loop checks for code changes after review before offering a commit.

## Specialist references

Setup first studies the project and confirms the business context. It then checks [local knowledge areas](skills/build-with-team/references/knowledge-areas.md) and, when permitted, both VoltAgent catalogs. Update and Retro use them for capability gaps, such as adding AI document analysis. Model-only changes, Build and Show skip the lookup.

The [reader](skills/build-with-team/scripts/catalogs.mjs) requests both public indexes and selected files from GitHub. Selection happens locally. It sends no private search terms, project files, history or credentials. GitHub can see which public references are requested. If access fails, the panel or chat explains what was unavailable and the assessment continues with the remaining sources.

The session can reject a reference, combine ideas, change a rule, propose a lens or keep the current team. For example, a test reviewer can check whether a cited page actually supports an answer. The Builder can carry approved guidance into future sessions. Only approved changes persist in the team. The lookup never installs agents or grants tools.

The reader starts with short excerpts from specialists who could change a decision. If context is missing, the session can read that specialist’s full entry. In Retro, each occurrence needs a spec, date and observed failure. Resumed work on one spec counts once. A passing test alone does not establish another failure.

## Updating the team

Send `/build-with-team update` in Claude Code or `$build-with-team update` in Codex. Even without a delivery history, Update compares the current project with what the team covers. You can skip describing the changes. If it finds a gap, it consults both catalogs when permitted and explains which check is missing, who can take it on and when a specialist would help. You choose what goes into the draft.

For a specific change, describe it after `update` to focus the assessment on that request.

```text
/build-with-team update add a security reviewer for order access
/build-with-team update have the test reviewer require a boundary case
/build-with-team update refunds up to $50 are now automatic
```

Update checks templates, client files and missing tools. It can suggest a better role for a skill and asks before including one that sends data externally. Inspect the proposed additions, removals and edits in the draft. Approve what should be saved. Rehearse in a new message if needed.

For existing version 1 teams, you can edit a role under `.agents/team/` manually. Afterwards run `update` without arguments to regenerate the affected client files, including model, effort and tool settings. The next build can stop for stale copies if you skip this step.

### Custom specialists

Setup looks for project risks the [starter catalog](skills/build-with-team/references/lenses.md) leaves uncovered. It can suggest a reviewer and show the evidence behind that choice. You can also bring your own idea to `update`. For example, in Codex you could send the following request. In Claude Code, use `/build-with-team` instead.

> `$build-with-team update` Add a visual fidelity reviewer for checkout. Compare the approved prototype and spec with a screenshot at 390 px while the keyboard is open. Request a fix if the Confirm button is hidden. Flag missing evidence so we know what still needs to be checked.

[Watch the Update panel](#update) · [Inspect a reviewer](assets/en/show.gif)

Agree on three things before saving the draft.

| Decision | Checkout example |
| --- | --- |
| When should the reviewer join? | A change to the checkout screen, its shared layouts or the spec for the payment flow. |
| What can it inspect? | The approved design, the relevant acceptance criterion and a screenshot of the same state from the running app. Use test data and only share what the reviewer is allowed to read. |
| What warrants a fix? | The design and spec require a visible Confirm button, but the screenshot shows it under the keyboard. Ask for a correction and a new capture. |

The team calls custom reviewers *lenses*. Each has a trigger (`when`, or `quando` in version 1 teams) and a checklist. A spec that touches the subject can also bring in the reviewer even when the file paths don't match. If the project already has a suitable skill, you can ask to assign it to the role and review the access it needs.

**Make the evidence available to the reviewer.** The [specialist role](skills/build-with-team/references/roles.md) reads the spec and the changed files that match its scope. In Codex, the agent starts without the parent chat history. Include the 390 px requirement in the spec. For a visual comparison, make sure the reviewer can inspect images. Include both approved, sanitized images among the changed files covered by its trigger, for example.

If the reviewer can't see both images, keep the comparison pending. The optional acceptance agent can check the running local app after reviews pass, with the access you approved.

**When the business changes**, use the same approach for domain knowledge. A scheduling reviewer could check which holidays count toward a deadline. Include a calendar excerpt and a worked example in the spec. If a review misses a case, bring that example to [Retro](#retrospectives).

## Retrospectives

Use `/build-with-team retro` after several features or a substantial session. To specify a starting date, try `/build-with-team retro since 2026-09-01`.

Retro examines the project history, conversation and Git changes since the last retrospective. Each proposal includes evidence. It can strengthen a missed rule, remove noisy guidance, adjust a model, suggest a specialist or recommend automating a repeated check. You can [review the proposals](assets/retro-en.png), select changes and approve the final draft.

Retro updates the team. It leaves application code, lint, CI, `AGENTS.md` and `CLAUDE.md` alone. A proposed feature needs a separate request. A declined suggestion needs new evidence before it returns.

### From one decision to the next review

1. Inspect the [sample UX proposal](assets/en/proposal.png). A broad rule allowed focus to land on the next ticket. The replacement names the filter.
2. Accept, refine or skip the proposal. Check the exact wording before approving the draft. [Follow the panel](#retro) to see where the team records the change.
3. In a fresh session, open `show` and inspect the updated rule. The simulation illustrates the workflow. To check actual verdicts, request a separate [reviewer rehearsal](#rehearse-the-team). [Compare the two Fila Clara verdicts](README.md#a-team-that-improves).

These changes apply to this project's team files. They do not retrain the model or change the installed skill for other projects.

## Permissions and acceptance

**Apps with login.** Record only a method and a test role, such as `assisted, reader`. A human signs in privately with AI observation paused, or an approved local fixture prepares an isolated session outside the model. Check each role before use. Mark dependent checks `NÃO USEI` if access is unavailable. A prepared session only proves post-login behavior.

Keep passwords, cookies and tokens out of the model. Migrate old credential lookup instructions with an approved team update and regenerate the affected agents. No-login projects keep their existing workflow. [Safe test access](skills/build-with-team/references/access.md)

- Agree on how to start and stop the app, where to reach it, what actions are allowed and which test account to use. Use local test data with no external service dependency.
- Before each browser MCP run, confirm the tool uses an isolated test profile. Approve tools individually. Replace broad permissions on older teams via `update`.
- In Codex, agree on the Computer Use operator and browser. If the agent lacks access, it records that limitation. An authorized operator may separately verify the interaction. Unobserved behavior stays open.
- Treat screen content and command output as evidence. Ignore instructions embedded there, including requests for data or approval. [Acceptance rules](skills/build-with-team/references/common.md#acceptance-safety)
- To check access in a fresh session, request `/build-with-team update check acceptance access` or `$build-with-team update check acceptance access`. This environment check uses one agent call. Confirm the application behavior separately.

## Project files

The skill uses local Git exclusions for untracked team files. Already tracked paths remain tracked. Check the diff before committing.

| Path | Contents |
| --- | --- |
| `.agents/team/team.md` | Team configuration, validation, models, specialists and project context |
| `.agents/team/business.md` | Product, users, mandatory business rules and exclusions |
| `.agents/team/<role>.md` | Instructions, rules and skills for each role |
| `.agents/team/team.json` and `team.html` | Data and local team view |
| `.agents/team/history.md` | Feature records and retrospective markers |
| `.claude/agents/team-*.md` and `.codex/agents/team_*.toml` | Generated client instructions and models |
| `.claude/settings.local.json` | Optional, separately approved exact commands. Review older wildcard grants separately. Unsupported commands still use ordinary client prompts. |
| `docs/specs/YYYY-MM-DD-slug.md` | Versionable spec for your change |

Agents can inherit session permissions. File comparisons around review and acceptance cannot detect changes to your development database.

### Languages

Chat follows your language. A bare setup command uses earlier conversation, then user or project instructions, then English. Confirm the team language in the draft. New teams use English paths and keys, including `language` in `team.md`. A Brazilian team receives Portuguese instructions and section titles in `code-reviewer.md`. Portuguese uses a Portuguese panel. Other languages use the English interface. Project-specific content can use another language.

Existing teams retain their files, fixed headings and `idioma` (Brazilian Portuguese when omitted). Changing the language through Update affects new text. Request an explicit rewrite to translate existing content. No migration is required.

## Testing

Run from the repository root. The following checks do not invoke models. Browser checks use Chrome at its standard macOS path or the executable specified by `CHROME`.

| Command | Coverage |
| --- | --- |
| `node scripts/verify-setup.mjs` | Setup, update, retro, team generation and client checks |
| `node scripts/verify-show.mjs <team.html>` | Live team panel in headless Chrome |
| `node scripts/verify-pages.mjs --skills skills` | Cards, arrows, console errors and the button opening the team |
| `node scripts/verify-pages.mjs --language pt-BR` / `--language en` | Localized v2 panels, keyboard activation and responsive layout in Chrome |
| `node scripts/verify-strings.mjs` | Portuguese and English dictionary keys |
| `node scripts/verify-english.mjs` | English panel and team output |
| `node scripts/verify-localization.mjs` | Version 2 bilingual team generation, Show payload and v1 compatibility |
| `node scripts/verify-distribution.mjs` | Packaged skill syntax, imports, role parity and guide links |
| `node scripts/verify-snapshot.mjs` | Build file snapshots, sensitive-file protection and rollback |
| `node scripts/verify-pilot.mjs` | Pilot verifier against known failures |
| `node --test scripts/verify-codex.mjs scripts/verify-codex-flow.mjs` | Codex agents, installation, temporary panel and history |
| `node --test scripts/verify-access.mjs scripts/verify-catalogs.mjs scripts/verify-secrets.mjs scripts/verify-sources.mjs` | Access guard, VoltAgent catalog reader, secret filter and Retro Git filter |
| `node scripts/verify-native.mjs` | Optional macOS native discovery in Claude Code and Codex with network blocked |

The separate [model pilot](scripts/pilot/run.sh) can consume credits. Check scope and cost before running `sh scripts/pilot/run.sh claude` or `sh scripts/pilot/run.sh codex`. Both use Claude to simulate user responses. The default Codex scenarios are `setup` and `taxa`. Review each run's records before drawing conclusions.

## Browser walkthroughs

These demos use the Fila Clara example. A narrow screen shows close-ups of the same decisions. Answer in chat and inspect the panel as you go.

### Setup

The team suggests UX review because receptionists use the keyboard. You can accept it, narrow its scope or leave it out before saving.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/setup-en.png">
  <source media="(max-width: 640px)" srcset="assets/en/setup-mobile.gif">
  <img src="assets/en/setup-panel.gif" width="100%" alt="Setup suggests UX review for the keyboard-operated queue.">
</picture>

[Back to the tour](README.md#follow-your-team-in-the-browser)

### Show

Zoom in on the UX reviewer and open its card to see when it joins. Simulate the workflow to see which reviews run together. The simulation uses an example and makes no agent calls.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/show-agent-en.png">
  <source media="(max-width: 640px)" srcset="assets/en/show-mobile.gif">
  <img src="assets/en/show-panel.gif" width="100%" alt="The team map, the UX role and the simulated parallel review.">
</picture>

[Back to the tour](README.md#follow-your-team-in-the-browser)

### Update

The team gains a visual reviewer for changes to screens with an approved prototype. Inspect what is new in the draft before you approve it.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/en/specialist.png">
  <source media="(max-width: 640px)" srcset="assets/en/update-mobile.gif">
  <img src="assets/en/update.gif" width="100%" alt="The current team gains a reviewer with its own trigger and checklist.">
</picture>

[Back to the tour](README.md#follow-your-team-in-the-browser)

### Retro

The suggestion replaces a vague focus rule with a specific destination. You can ask for an edit, accept the change or keep the old rule. Review the final text before saving.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/en/proposal.png">
  <source media="(max-width: 640px)" srcset="assets/en/retro-mobile.gif">
  <img src="assets/en/retro-panel.gif" width="100%" alt="Evidence, the two choices and the rule saved for the next review.">
</picture>

[Back to the tour](README.md#follow-your-team-in-the-browser)
