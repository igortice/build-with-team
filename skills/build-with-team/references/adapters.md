# Adapters

Version 1 reference. For version 2 follow the [language and storage contract](format.md). Preserve the same safety and review obligations.

The real agent is `.agents/team/<papel>.md`, which is the source and the file the person edits. The adapters are the agent in each tool: the model, the effort and the allowed tools, and, as the prompt, **a copy of the role file**. The documentation of both tools asks for it this way: the role goes in the agent's prompt (in Claude, the body becomes the system prompt; in Codex, the `developer_instructions`), and the loop's call carries only the task. The builder does not rewrite the role on every round, and the reviewer does not need to fetch instructions from a file, a read that Claude's auto mode may block.

The model and the effort come from `team.md`. **Generate a role's adapters again whenever the role's file changes**, or when the role's model, effort, name or `mcp` change. `assemble.mjs` checks that each adapter's body is today's role file and stops with the list of what does not match.

**Names:** in Codex, every hyphen becomes an underscore.

| Role | Claude | Codex |
|---|---|---|
| `revisor-codigo` | `team-revisor-codigo` | `team_revisor_codigo` |
| `lente-prompts-ia` | `team-lente-prompts-ia` | `team_lente_prompts_ia` |
| `aceite` | `team-aceite` | `team_aceite` |

## Claude Code: `.claude/agents/team-<papel>.md`

```markdown
---
name: team-<papel>
description: <papel> do build-with-team neste projeto (<foco em poucas palavras>). Use só quando o /build-with-team chamar.
model: <opus | sonnet | haiku | id completo>
effort: <low | medium | high | xhigh | max>
maxTurns: 60
tools: Read, Grep, Glob, Bash, Skill
---
<o conteúdo inteiro de .agents/team/<papel>.md, copiado como está>
```

- **Closed list:** the `tools` field carries only what the role needs, without `Edit`, `Write` or `Agent`: the reviewer does not edit through the editing tools and does not call another agent. `Bash` stays, to run the tests and git, and that tool can write: what catches that is the loop's snapshot, before and after each round. `Skill` comes in so the agent can use the skills listed in the role.
- **`maxTurns`:** a ceiling against an endless review. When the agent hits the ceiling, the answer comes back partial, and the loop treats that answer as "sem veredito" and calls the agent again: the review is paid for twice. That is why the number is the same one that the Limites comuns of the [template](roles.md) tell the agent, and the two change together.
- **`skills`:** only when the role uses a skill in every review, without condition. Put that skill in `skills: [<nome>]`, which loads the whole skill at the start. The skills that depend on the case stay with `Skill`, on demand.
- **MCP:** an MCP comes in only when the lens has `mcp` in `team.md`, and only the tools listed there, added to `tools` by name. Example: `tools: Read, Grep, Glob, Bash, Skill, mcp__<servidor-n8n>__validate_workflow`. In a lens, never allow MCP tools that create, change or delete anything.
- **Acceptance agent:** the same tools, plus those from the `mcp` of the `aceite` block in `team.md`. In the acceptance agent, and only there, these tools may be the ones that use the screen (open the page, click, type, capture), because using the app is the acceptance agent's job. List the tools by name, and not with `*`: open the page, read the screen, click, type, wait and capture. Example: `tools: Read, Grep, Glob, Bash, Skill, mcp__chrome-devtools__new_page, mcp__chrome-devtools__navigate_page, mcp__chrome-devtools__take_snapshot, mcp__chrome-devtools__click, mcp__chrome-devtools__fill, mcp__chrome-devtools__press_key, mcp__chrome-devtools__wait_for, mcp__chrome-devtools__take_screenshot`. Leave out the tools that run a script on the page or send a file from disk, except with the user's ok for a criterion that needs them.
  - **The browser belongs to the acceptance agent alone:** follow [Safe test access](access.md) for authenticated sessions. The server must open a browser of its own, with a clean profile. Never Claude in Chrome (`mcp__claude-in-chrome__*`), which uses the person's Chrome, with the person's accounts, and never a server configured to attach to a browser that is already open (in chrome-devtools, `--autoConnect` or `--browserUrl`).
  - **One per session:** a server that keeps the profile in a fixed folder serves one session at a time. With two sessions running the loop on the same machine, the second session does not open the page, and that session's acceptance agent answers `NÃO USEI`. In chrome-devtools this is the default: the folder is `~/.cache/chrome-devtools-mcp/chrome-profile`, and the error is "The browser is already running for …". With `--isolated` in the server's arguments, each session opens a temporary profile, which disappears when the browser closes. The server's configuration belongs to the user: show what to change and where, and do not change that configuration on your own. In Claude, that configuration can live in three places: in the user's configuration, where it applies to all projects; in Claude's local scope, which applies only to this project and does not create a file in the repository; or in this project's `.mcp.json`, which applies to whoever clones the project and is a file to commit (without a commit, the tree check in step 1 of the loop stops on every feature). The more specific entry with the same name replaces the other one entirely, without merging the arguments, so the more specific entry has to carry the command and all the arguments. The change takes effect after restarting the session.
  - **Where the team runs:** the desktop app's built-in browser (`mcp__Claude_Browser__*`) does not exist in the terminal or in `claude -p`. Choose a browser that exists where the loop runs.
  - Never an MCP that reaches anything outside this project's app. Without the tool in the session, the acceptance agent answers `NÃO USEI`, and the criterion stays with the user.
- **Left out, on purpose:** `memory` (the team learns through the retro, with evidence and the user's ok, and not through a memory nobody reviews) and `isolation: worktree` (the worktree starts from the default branch, and the reviewer would not see the builder's change).

## Codex: `.codex/agents/team_<papel>.toml`

```toml
name = "team_<papel>"
description = "<papel> do build-with-team neste projeto. Use só quando o build-with-team chamar."
model = "<modelo>"
model_reasoning_effort = "<low | medium | high | xhigh | max | ultra>"
sandbox_mode = "read-only"
developer_instructions = '''
<o conteúdo inteiro de .agents/team/<papel>.md, copiado como está>
'''
```

- **The role between `'''`:** that is TOML's literal string, in which nothing is escaped. The role file must not contain `'''`.
- **Effort:** only the ones the model accepts. An effort the model does not have makes Codex fail when calling the agent.
- **Codex does not apply the agent's `sandbox_mode` or `mcp_servers`** since version 0.149.0 (PR `openai/codex#39299`; issue `#40130` is still open). The agent runs with the builder's sandbox, approvals and MCPs, and inherits the builder's skills.
  - So, in Codex, the reviewer can save files and use any of the builder's MCPs. The barrier is the role, which forbids that, and the loop's snapshot, which catches what changed.
  - `sandbox_mode` stays in the file, `read-only` in the reviewers and `workspace-write` in revisor-testes (running tests writes caches) and in the acceptance agent (starting the app writes caches and logs), so that the field takes effect again if Codex applies the field again. Never promise the user that the Codex reviewer only reads.
- **The loop calls the agent without the agent inheriting the conversation** and waits for all of them with `wait_agent` (see "Call a role", in the [build mode](../modes/build.md)). Without `agents.max_concurrent_threads_per_session` in the config, 3 agents fit at the same time, and a 4th request fails instead of waiting: the loop calls the others as the first ones finish.
- **Trusted project:** Codex loads `.codex/agents/` only from a project marked as trusted. For a missing role, follow [Call a role](../modes/build.md#call-a-role).

## Keep out of git

1. Find the exclude with `git rev-parse --git-path info/exclude`. That command also works in a worktree.
2. Check with `git ls-files -- '<linha>'`, one line at a time and in quotes, whether any of the paths below is already versioned. If one is, tell the user and do not exclude that path: that path stays in the project's git, and the commit of what is saved under that path is the user's.
3. Add to the exclude only the lines that are not there yet:

```text
.agents/team/
.claude/agents/team-*.md
.codex/agents/team_*.toml
```

Never exclude `.agents/`, `.claude/` or `.codex/` as a whole, because the project may version other things there.

## Optional allowlist: `.claude/settings.local.json`

Claude Code can run a command with the normal permission prompt even when it has no saved grant. Do not modify settings in another project, global settings, hooks, services or environment variables. Keep existing allow and deny entries. Older broad rules may remain active until separately reviewed with the user.

- Offer a small list of exact commands, showing their effect, working directory and arguments. Approving the team or choosing the recommended design does not approve permissions. Ask separately before adding any. If declined, omit `permissoes.json`. Never ask for a general Bash grant.
- Only in an approved draft with Claude and `builder.allowlist: true`, put the confirmed JSON array of command strings in `D/permissoes.json` outside the package. Example: `["git status --porcelain","npm test"]`, only when that validation command was selected. In Como usar, put each approved literal invocation in its own inline code span. Include no credentials. The installer accepts a short list of fixed Git reads and simple, exact project commands from the approved validation or acceptance steps. See [the permission check](../scripts/permissions.mjs). Never include a wildcard, placeholder, shell expression, interpreter alone, or generic network command. Inspect what the command runs, including package scripts. Exact matching cannot constrain changing script contents.
- Review the additions shown by `conferir`. Only after specific permission approval use `--permissoes` with `instalar`. The installer merges only the approved additions into local `permissions.allow` and checks the Git exclusion. Never copy existing settings into the draft, prompts, chat or panel. If settings are tracked, sensitive or incompatible, or a command is unsupported, leave permissions out, confirm the revised scope and use normal prompts. Never change commands or loosen checks just to make the list work.
