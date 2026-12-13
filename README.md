<h1 align="center"><img src="assets/branding/banner.svg" width="100%" alt="Build with Team for Claude Code and OpenAI Codex"></h1>

<p align="center"><strong>Your AI development team, tailored to your codebase.</strong></p>

Build a team of specialized AI agents that understands your project, reviews code and tests in parallel, and evolves with every retrospective you approve.

From specification to delivery, you stay in control.

<p align="center">
  <strong>English</strong> · <a href="README.pt-BR.md">Português (Brasil)</a> ·
  <a href="#quick-start">Quick start</a> · <a href="#meet-your-team">Meet your team</a> ·
  <a href="#a-team-that-improves">Retro</a> · <a href="HOW-IT-WORKS.md">Guide</a> · <a href="LICENSE">MIT</a>
</p>

<p align="center"><a href="https://www.skills.sh/igortice/build-with-team/build-with-team"><img src="https://skills.sh/b/igortice/build-with-team" alt="Build with Team on skills.sh"></a></p>

## See it in action

Watch a simulated feature move from your request to a verdict on each requirement.

[![The spec goes to you for approval. The builder implements it, reviewers work in parallel and the team reports each result.](assets/simulacao-en.gif)](assets/simulacao-en.gif)

[Open the full-size GIF](assets/simulacao-en.gif) · [Still image](assets/show-fluxo-en.png) · [See what changed after a real retrospective](#a-team-that-improves)

## Quick start

### 1. Install in your terminal

In a Git project with Node.js 22.20 or later, install **one skill with five modes**. Choose your client in the installer.

```bash
npx skills add igortice/build-with-team --skill build-with-team
```

### 2. Create your team

From here on, send commands in your chosen client’s **chat**.

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team setup` | `$build-with-team setup` |

Review the roles, rules and validation commands before approving the draft. Once you save the team, open a fresh session in a trusted project in Codex. In Claude Code, restart when prompted.

### 3. Explore your team

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team show` | `$build-with-team show` |

Select an agent to inspect its rules or simulate a feature without changing your project’s code.

### 4. Build your first feature

Replace the queue example with a small request from your project. Review and approve the criteria before implementation.

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team build add a pending-only filter to the queue` | `$build-with-team build add a pending-only filter to the queue` |

[Upgrading from five separate skills?](HOW-IT-WORKS.md#upgrading) · [All commands](#commands)

## Why Build with Team?

**Catch a misunderstanding before implementation.** If refunds require manual approval, the spec writer can flag a conflict in a request to automate refunds. You decide how to proceed.

**See who checked each requirement.** A passing test and a keyboard interaction someone witnessed are different evidence. The report tells you which checks passed, which need changes and which still need a person.

**Keep decisions across sessions.** A reviewer can check the same business rule on the next feature, even when you start a new chat. You control which rules stick.

## Meet your team

Setup reads the repository with your permission. It proposes three agents to start with. The current session acts as the builder.

| Role | Question it answers |
| --- | --- |
| Spec writer | What should the feature do, and how will we know it works? |
| Builder · your session | What needs to change to meet the approved criteria? |
| Code reviewer | Does the change meet the spec and follow this project's rules? |
| Test reviewer | Would these tests catch a broken implementation? |
| Specialist · optional | Does the change affect an area such as accessibility, security or data integrity? |
| Acceptance agent · optional | What can I verify in the running local app with the access you approved? |

### Built for your project

A queue interface might need a UX reviewer to check keyboard focus. A checkout service might need a security reviewer to check who can access an order. Set when each specialist joins, choose models per role and review the final draft before saving.

![Illustrated setup for a queue project. Three core agents gain a UX reviewer and an acceptance agent after approval.](assets/en/setup.gif)

[Open an example setup draft](assets/setup-en.png) · [Learn how to rehearse the team](HOW-IT-WORKS.md#rehearse-the-team)

### Explore the panel

Use `show` to trace a feature, inspect an agent's rules and models, or simulate the workflow. These two panel views show the team and an open reviewer.

[![Team overview followed by a security reviewer's responsibilities and checks.](assets/en/show.gif)](assets/en/show.gif)

[Enlarge the demo](assets/en/show.gif) · [Full workflow](assets/show-fluxo-en.png) · [Inside the reviewer](assets/show-agent-en.png)

## How it works

<picture>
  <source media="(max-width: 640px)" srcset="assets/en/flow-mobile.svg">
  <img src="assets/en/flow.svg" width="100%" alt="After spec approval the session builds. Code, tests and applicable specialists review in parallel. Changes return for review before the final report.">
</picture>

[Vertical diagram](assets/en/flow-mobile.svg) · [Wide diagram](assets/en/flow.svg)

\* Specialists, a final validation command and the acceptance agent are optional. Specialists join when their conditions match. The builder gets up to two rounds of fixes. Once the required checks pass, the acceptance agent can try the local app. You see the evidence and decide whether to open a pull request.

## A team that improves

**Where should keyboard focus go when the last ticket disappears?**

In Fila Clara, a sample reception queue, the original UX rule said to keep focus on a usable control. Our feedback identified the exact control. We approved the new rule in `retro` and asked the reviewer again in a fresh Codex session.

![Illustration of the Fila Clara rule. When the last ticket leaves the queue, focus returns to Pending only.](assets/en/retro.gif)

The reviewer named the **Pending only** button and said to request changes if focus went elsewhere. The rule lives in the project's team files. You can inspect or change it with `update`.

[See a sample retrospective](assets/retro-en.png) · [How proposals are selected](HOW-IT-WORKS.md#retrospectives)

## Claude Code and OpenAI Codex

We exercised all five modes locally in two disposable projects. These English panel examples recreate their team layouts. Select either image for the full view.

| Claude Code · Pedido Fácil | OpenAI Codex · Fila Clara |
| --- | --- |
| [![Checkout team with a security reviewer and command-based acceptance.](assets/en/claude.png)](assets/en/claude.png) | [![Queue team with a UX reviewer and on-screen acceptance.](assets/en/codex.png)](assets/en/codex.png) |
| Answer in chat. Follow the side panel or refresh the external browser after each choice. | Submit a card when available or answer in chat. The temporary local panel refreshes as you go. |
| Agent files in `.claude/agents/` | Agent files in `.codex/agents/` |

In the Fila Clara run, the Codex CLI offered text choices. An authorized operator checked the app in the Codex Desktop browser. We recorded that evidence separately from the agent's own checks.

## Commands

Send these in chat. The feature can also be a path to an existing spec.

| Mode | Claude Code | OpenAI Codex |
| --- | --- | --- |
| [Create](skills/build-with-team/modes/setup.md) | `/build-with-team setup` | `$build-with-team setup` |
| [Inspect](skills/build-with-team/modes/show.md) | `/build-with-team show` | `$build-with-team show` |
| [Adjust](skills/build-with-team/modes/update.md) | `/build-with-team update add a UX reviewer` | `$build-with-team update add a UX reviewer` |
| [Develop](skills/build-with-team/modes/build.md) | `/build-with-team build add a filter` | `$build-with-team build add a filter` |
| [Reflect](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

## Safety and privacy

- Inspect the proposed commands and permissions. Agents may inherit session access. Keep the temporary [Codex panel](skills/build-with-team/references/codex.md) URL private.
- Use a local app, test data and explicitly approved actions for [acceptance](skills/build-with-team/references/comum.md#acceptance-safety). A screen check stays pending until someone verifies it.
- The [Snyk report from December 3, 2026](https://www.skills.sh/igortice/build-with-team/build-with-team/security/snyk) flagged deferred warnings in an earlier version. The [current workflow](skills/build-with-team/modes/build.md) reports security warnings immediately. [Reassessment request](https://github.com/vercel-labs/skills/issues/3061)

## FAQ

**Will every request start the team?** In a project with a team, an ordinary implementation request prompts a choice between the team and direct work. To start explicitly, name the team or use the feature command.

**Does the team use more tokens?** It can. Each reviewer runs a separate analysis, and a fix may require another round. Start with the three core agents and add specialists only when the change calls for them.

**What goes into Git?** Specs in `docs/specs/` can be committed. Team files under `.agents/team/` and client agents use local exclusions. Files already tracked stay tracked. [Full file list](HOW-IT-WORKS.md#project-files)

**Can I work without the panel?** Yes. Choose chat only during setup. Visual acceptance still requires access to the app.

## Contributing

[Run the local checks](HOW-IT-WORKS.md#testing) or [report an issue](https://github.com/igortice/build-with-team/issues). Include the client, mode and a minimal example with private details removed.

Inspired by [zazencodes’ software factory](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code). [MIT license](LICENSE) · [Third-party notices](skills/build-with-team/references/vendor/THIRD_PARTY_NOTICES.md)
