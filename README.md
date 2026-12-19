<h1 align="center"><img src="assets/branding/banner.svg" width="100%" alt="Build with Team for Claude Code and OpenAI Codex"></h1>

<p align="center"><strong>Your project evolves. Your AI team should too.</strong></p>

Build with Team recommends specialized agents for your project in **Claude Code** and **OpenAI Codex**. Explore the proposal in your browser. Accept, adjust or decline suggestions. With Retro, the lessons you approve become checks for the next feature.

<p align="center">
  <strong>English</strong> · <a href="README.pt-BR.md">Português (Brasil)</a> ·
  <a href="#quick-start">Quick start</a> · <a href="#meet-your-team">Meet your team</a> ·
  <a href="#a-team-that-improves">Retro</a> · <a href="#follow-your-team-in-the-browser">Browser tour</a> ·
  <a href="HOW-IT-WORKS.md">Guide</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="LICENSE">MIT</a>
</p>

<p align="center"><a href="https://www.skills.sh/igortice/build-with-team/build-with-team"><img src="https://skills.sh/b/igortice/build-with-team" alt="Build with Team on skills.sh"></a></p>

## See it in action

Follow a simulated feature from spec approval through parallel reviews to a verdict on each requirement.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 640px)" srcset="assets/en/flow-mobile.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/show-flow-en.png">
  <source media="(max-width: 640px)" srcset="assets/en/feature-mobile.gif">
  <img src="assets/simulation-en.gif" width="100%" alt="The spec goes to you for approval. The builder implements it, reviewers work in parallel and the team reports each result.">
</picture>

[Original GIF with optional acceptance](assets/simulation-en.gif) · [Current workflow for a sample store](assets/show-flow-en.png) · [See what changed after a real retrospective](#a-team-that-improves)

## Quick start

In a Git project with Node.js 22.20 or later, install **one skill for all five modes**. Choose Claude Code, OpenAI Codex or both in the installer.

```bash
npx skills add igortice/build-with-team --skill build-with-team
```

Send `/build-with-team setup` in **Claude Code** or `$build-with-team setup` in **Codex**. Choose the browser panel to follow along. Answer in chat, check the proposed roles and commands, then approve the draft when you're ready.

Open a fresh session in a trusted project in Codex. In Claude Code, restart when prompted. Try `show` to explore the team, then give it a small feature.

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team show` | `$build-with-team show` |
| `/build-with-team build add a pending-only filter to the queue` | `$build-with-team build add a pending-only filter to the queue` |

[Upgrading from five separate skills?](HOW-IT-WORKS.md#upgrading) · [All commands](#commands)

## Why I built this

I could already get several agents to work together on a feature. But when the project changed, I was still the one reminding each reviewer what we'd learned last time.

If a review missed something, I wanted to change what the reviewer checked next time. If the project grew into a new domain, I wanted to bring in someone who knew what to look for. That's why I built Build with Team.

## A team that improves

**What will your reviewer do differently next time?**

In Fila Clara, a demo reception app, staff use the keyboard to call tickets. With **Pending only** on, completing ticket A01 removes its row. Should focus jump to the next ticket or go back to the filter?

The UX reviewer accepted any usable control. We told the team which one mattered. In `retro` we approved a more precise rule.

<picture>
  <source media="(max-width: 640px)" srcset="assets/en/evolution-mobile.svg">
  <img src="assets/en/evolution.svg" width="100%" alt="From a feature to the next review. You can edit, approve or decline a proposed rule. Only approved changes reach the team.">
</picture>

We opened a **fresh Codex session** and gave the reviewer two scenarios without repeating the rule.

| Where focus landed | UX reviewer’s verdict |
| --- | --- |
| On the action for the next ticket, A03 | **Changes requested.** The button worked, but it was the wrong destination. |
| Back on **Pending only** | **Passed.** Focus returned to the filter. |

The project keeps approved rules in `.agents/team/`. Retro can also recommend retiring a noisy rule, adding a specialist or automating a repeated check. If someone needs to write a new test, that becomes a separate task.

You choose which proposals to keep and approve the final draft. A declined suggestion needs new evidence to come back.

[Read the illustrated proposal](assets/en/proposal.png) · [See the test proposed for Mercado Aurora](assets/retro-en.png) · [Watch the focus change](assets/en/retro.gif) · [How Retro selects proposals](HOW-IT-WORKS.md#retrospectives)

## Meet your team

**Start with a recommendation.** With your permission, Setup reads the project, confirms your priorities and explains which risks it found. Three agents cover the basics. A spec writer defines what to build. Two independent reviewers check the code and the tests in parallel. Your current session implements the feature.

> **Example recommendation**<br>
> The front desk operates the queue by keyboard. Add a UX reviewer for changes to the queue and keyboard navigation. This change only affects how tickets appear, so I'd skip a separate data reviewer for now.

Take the recommended setup, go through the choices individually or describe a different team. You can change the roles, models and checks before saving. As the project grows, send `update` with no arguments to reassess coverage gaps, or request a specific change.

### Add your own specialists

Setup and Update check [knowledge areas](skills/build-with-team/references/knowledge-areas.md) alongside the [starter catalog](skills/build-with-team/references/lenses.md) (UX, security, data, concurrency, AI prompts and n8n). When access is allowed, they also compare VoltAgent’s public catalogs for [Claude Code](https://github.com/VoltAgent/awesome-claude-code-subagents) and [Codex](https://github.com/VoltAgent/awesome-codex-subagents). You see the lookup and the check each proposal would add. Keeping your team unchanged is always a valid outcome. [When lookups run and what leaves the project](HOW-IT-WORKS.md#specialist-references).

**Imagine a checkout that passes its tests.** The approved prototype keeps the Confirm button visible while the customer types. In a screenshot at 390 px, the keyboard covers it. A custom visual reviewer with both references can request a fix before the feature ships.

> **Example finding · Visual fidelity**<br>
> The customer has to dismiss the keyboard to confirm the order. Keep Confirm visible as specified and provide a new screenshot with the keyboard open.

A payments specialist might flag a duplicate charge on a retried event. A scheduling specialist might catch a deadline that includes a holiday. You can describe these rules in your own words.

[Set up a custom reviewer](HOW-IT-WORKS.md#custom-specialists) · [Open the Mercado Aurora setup draft](assets/setup-en.png) · [See the proposed team](assets/en/setup.gif)

## Follow your team in the browser

When you choose the visual walkthrough, the skill opens a panel in your client or browser. Answer in chat and follow the changes step by step. These demos use the real HTML panels with sample data and replies.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/en/proposal.png">
  <source media="(max-width: 640px)" srcset="assets/en/browser-tour-mobile.gif">
  <img src="assets/en/browser-tour.gif" width="100%" alt="Setup explains each role, Show opens the UX reviewer, Update adds a visual reviewer and Retro compares two focus rules.">
</picture>

| Walkthrough | What to look for |
| --- | --- |
| [Setup](HOW-IT-WORKS.md#setup) | See why the team recommends a reviewer and check the draft before saving. |
| [Show](HOW-IT-WORKS.md#show) | Open an agent, inspect its rules and simulate the workflow without calling reviewers. |
| [Update](HOW-IT-WORKS.md#update) | Compare the current team with a draft that adds a visual specialist. |
| [Retro](HOW-IT-WORKS.md#retro) | See the evidence, what accepting or declining means and which rule will change. |

[Full setup draft](assets/setup-en.png) · [Team map](assets/show-flow-en.png) · [Inside a reviewer](assets/show-agent-en.png) · [Sample retrospective](assets/retro-en.png)

## How it works

**You approve the criteria before the build.** If refunds need manual approval and you request automatic refunds, the spec writer can flag the conflict. You decide whether to change the request, allow an exception or revise the business rule.

<picture>
  <source media="(max-width: 640px)" srcset="assets/en/flow-mobile.svg">
  <img src="assets/en/flow.svg" width="100%" alt="After spec approval the session builds. Code, tests and applicable specialists review in parallel. Changes return for review before the final report.">
</picture>

[Vertical diagram](assets/en/flow-mobile.svg) · [Wide diagram](assets/en/flow.svg)

\* Specialists, a final validation command and the acceptance agent are optional. Specialists join when their conditions match. The builder gets up to two rounds of fixes. Once the required checks pass, the acceptance agent can try the local app. You see the evidence and decide whether to open a pull request.

The report separates passing checks from observations in the running app. If a screen still needs someone to try it, you'll see which requirement is pending.

### Test your reviewers

Can your specialist spot a mistake and let a correct change through? An optional [team rehearsal](HOW-IT-WORKS.md#rehearse-the-team) gives the reviewers a deliberate violation and a clean change in temporary Git worktrees. Inspect missed issues and false alarms, then decide whether to adjust the rules.

## Claude Code and OpenAI Codex

We exercised all five modes locally in two disposable projects. These English panel examples recreate their team layouts. Select either image for the full view.

| Claude Code · Pedido Fácil | OpenAI Codex · Fila Clara |
| --- | --- |
| [![Checkout team with a security reviewer and command-based acceptance.](assets/en/claude.png)](assets/en/claude.png) | [![Queue team with a UX reviewer and on-screen acceptance.](assets/en/codex.png)](assets/en/codex.png) |
| Answer in chat. Follow the side panel. If the browser opens a local file, refresh it after each choice. | Submit a card when available or answer in chat. The temporary local panel refreshes as you go. |
| Agent files in `.claude/agents/` | Agent files in `.codex/agents/` |

In the Fila Clara run, the Codex CLI offered text choices. An authorized operator checked the app in the Codex Desktop browser. We recorded that evidence separately from the agent's own checks.

## Languages

Setup uses the language of your conversation. New teams keep English file names and localize their roles, instructions and reports for English or Brazilian Portuguese. Existing teams retain their original format without migration. See [language selection](HOW-IT-WORKS.md#languages).

## Commands

Send these in chat. The feature can also be a path to an existing spec.

| Mode | Claude Code | OpenAI Codex |
| --- | --- | --- |
| [Create](skills/build-with-team/modes/setup.md) | `/build-with-team setup` | `$build-with-team setup` |
| [Inspect](skills/build-with-team/modes/show.md) | `/build-with-team show` | `$build-with-team show` |
| [Reassess the team](skills/build-with-team/modes/update.md) | `/build-with-team update` | `$build-with-team update` |
| [Request a change](skills/build-with-team/modes/update.md) | `/build-with-team update add a UX reviewer` | `$build-with-team update add a UX reviewer` |
| [Develop](skills/build-with-team/modes/build.md) | `/build-with-team build add a filter` | `$build-with-team build add a filter` |
| [Reflect](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

## Safety and privacy

- Inspect the proposed commands and permissions. Agents may inherit session access. Keep the temporary [Codex panel](skills/build-with-team/references/codex.md) URL private.
- Use a local app, test data and explicitly approved actions for [acceptance](skills/build-with-team/references/common.md#acceptance-safety). A screen check stays pending until someone verifies it.
- On December 13, 2026, [Snyk](https://www.skills.sh/igortice/build-with-team/build-with-team/security/snyk) flagged test credentials, third-party content and local configuration changes. The report did not identify a commit. Review the [access safeguards](skills/build-with-team/references/access.md), [agent instructions](skills/build-with-team/SKILL.md#common-rules) and [files the skill writes](HOW-IT-WORKS.md#project-files). [Reassessment request](https://github.com/vercel-labs/skills/issues/3061)

## FAQ

**Will every request start the team?** In a project with a team, an ordinary implementation request prompts a choice between the team and direct work. To start explicitly, name the team or use the feature command.

**Does the team use more tokens?** It can. Each reviewer runs a separate analysis, and a fix may require another round. Start with the three core agents and add specialists only when the change calls for them.

**What goes into Git?** Specs in `docs/specs/` can be committed. Team files under `.agents/team/` and client agents use local exclusions. Files already tracked stay tracked. [Full file list](HOW-IT-WORKS.md#project-files)

**Can I work without the panel?** Yes. Choose chat only during setup. Visual acceptance still requires access to the app.

## Inspiration and acknowledgments

I drew on [Matt Pocock’s Retro](https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md) for learning from past sessions, [Google’s work on specialized subagents](https://developers.googleblog.com/en/subagents-have-arrived-in-gemini-cli/) for delegating distinct responsibilities, and [ZazenCodes’ software factory](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code) for coordinating a feature from spec to review.

## Contributing

[Run the local checks](HOW-IT-WORKS.md#testing) or [report an issue](https://github.com/igortice/build-with-team/issues). Include the client, mode and a minimal example with private details removed.

[Changelog](CHANGELOG.md) · [MIT license](LICENSE) · [Third-party notices](skills/build-with-team/references/vendor/THIRD_PARTY_NOTICES.md)
