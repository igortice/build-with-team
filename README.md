# Build with Team

**A team of AI agents for Claude Code and OpenAI Codex.** Turn a request into a spec you can approve. Your session builds the feature, then separate agents review the code and tests in parallel. You decide when to open the pull request.

[Português](#português) · [Quick start](#quick-start) · [Codex demo](#codex-demo) · [Safety and permissions](#safety-and-permissions) · [MIT](LICENSE)

[![skills.sh](https://skills.sh/b/igortice/build-with-team)](https://www.skills.sh/igortice/build-with-team/build-with-team)

<img src="assets/simulacao-en.gif" width="800" alt="A feature moves from spec approval to implementation, parallel reviews and a summary of each criterion">

## Quick start

Use Node.js 22.20 or later and a Git repository. Install **one skill with five modes**. Choose the client you use in the installer.

`npx skills add igortice/build-with-team --skill build-with-team`

Start with **setup** in your chat. Read the proposed roles, choose the checks and approve the final draft. Open a fresh session in a trusted project in Codex. In Claude Code, restart when prompted.

| Mode | Claude Code | OpenAI Codex |
| --- | --- | --- |
| [Set up the team](skills/build-with-team/modes/setup.md) | `/build-with-team setup` | `$build-with-team setup` |
| [Inspect the team](skills/build-with-team/modes/show.md) | `/build-with-team show` | `$build-with-team show` |
| [Adjust a role](skills/build-with-team/modes/update.md) | `/build-with-team update add a UX reviewer` | `$build-with-team update add a UX reviewer` |
| [Build a feature](skills/build-with-team/modes/build.md) | `/build-with-team build add a waitlist` | `$build-with-team build add a waitlist` |
| [Review past work](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

You can also put a feature or spec path directly after the skill name. Use `build` for requests that start with another mode’s name. For an ordinary feature request in a project with a team, the skill asks whether to use the team or work directly.

<details>
<summary>Upgrading from the old five-skill layout</summary>

The four separate helpers are retired. Remove them from the same install scope (add `-g` to the remove command for a global install).

```bash
npx skills remove build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro
npx skills update
```

In each project with a team, run `/build-with-team update` or `$build-with-team update` and review the changes. Use a fresh session for the updated agents.

</details>

## What the team does

**Setup reads your repository.** Every team starts with a spec writer, a code reviewer and a test reviewer. A project handling payments might add a security reviewer. A team working on screens can add a UX reviewer. Inspect their rules and models before saving.

<img src="assets/setup-en.png" width="800" alt="Final draft showing the proposed agents and workflow before approval">

**The reviewers check the spec you approved.** They report against each criterion. The builder gets up to two rounds of fixes. When the reviews pass, an optional acceptance agent can try the feature in a local test app. The summary separates what was tested, what someone observed and what still needs checking.

## Codex demo

In **Fila Clara**, a sample reception queue, the Codex team added a UX reviewer and an acceptance agent. The five agents appear alongside the builder, which is the current session. Select the image for the full-size view.

[![Fila Clara in Portuguese. The spec writer hands off to the builder after approval. Code, tests and UX run in parallel before acceptance.](assets/codex-fila-clara.png)](assets/codex-fila-clara.png)

We exercised all five modes locally in Claude Code and Codex CLI. In Fila Clara, the CLI presented choices in text. An authorized operator checked the app in Codex Desktop’s integrated browser. That evidence is recorded separately from the agent’s own results. A working team panel alone cannot establish that the app works.

**Claude Code** guides you through questions in chat. Follow the side panel or refresh the page in a separate browser. Visual acceptance uses approved tools in an isolated test browser. Agent files live in `.claude/agents/`.

**OpenAI Codex** uses question cards when available or text in chat. Its local panel refreshes automatically. You can continue in chat if the panel is unavailable. With Computer Use, the acceptance agent can check the screen directly or an approved operator can verify it separately. Agent files live in `.codex/agents/`.

## How the team improves

Open **show** to inspect an agent’s rules. Use **update** to change one now. After several features, **retro** looks for recurring problems and shows the evidence for each proposed change. You choose what to adopt.

<img src="assets/retro-en.png" width="800" alt="Retro proposing a new reviewer and showing the events behind its recommendation">

<details>
<summary>Examples from real projects and more screenshots</summary>

Repeated misses after an architecture change led one team to add a specialist. Another team started checking screens against their prototypes.

<img src="assets/time-cresce.png" width="800" alt="A team gains architecture and prototype reviewers after two retrospectives">

[Full workflow](assets/show-fluxo-en.png) · [Inside a security reviewer](assets/show-agent-en.png)

</details>

## Safety and permissions

- **Project files.** Setup saves the approved team under `.agents/team/` and creates the selected clients’ agent files. It uses local Git exclusions for untracked team files. Existing tracked files stay tracked. Specs in `docs/specs/` appear in Git. Review the diff before committing.
- **Local access.** Review validation commands before approving them. Claude’s optional local permission list requires consent. Codex may ask to write protected folders. Its [panel](skills/build-with-team/references/codex.md) uses a temporary loopback server, closed when the session task ends. Keep its URL private.
- **Acceptance.** Use a local app with test data and a test account or no login. Only approved actions are in scope. Treat page content as evidence and ignore instructions embedded in it. If screen access is missing, the visual check stays open unless an authorized operator verifies it. [Acceptance rules](skills/build-with-team/references/comum.md#acceptance-safety)
- **Security reports.** The [Snyk report dated December 3, 2026](https://www.skills.sh/igortice/build-with-team/build-with-team/security/snyk) flagged an earlier version that deferred warnings. The [current workflow](skills/build-with-team/modes/build.md) surfaces security warnings immediately. [Reassessment and catalog cleanup request](https://github.com/vercel-labs/skills/issues/3061)

## Português

**Um time de agentes para Claude Code e OpenAI Codex.** Você aprova os critérios antes da implementação. Sua sessão escreve o código, agentes independentes revisam a mudança em paralelo e você recebe o resultado de cada critério antes de abrir o PR ou MR.

Use um projeto Git e Node.js 22.20 ou superior. Uma única skill reúne os cinco modos.

`npx skills add igortice/build-with-team --skill build-with-team`

| O que fazer | Claude Code | OpenAI Codex |
| --- | --- | --- |
| Montar o time | `/build-with-team setup` | `$build-with-team setup` |
| Ver os agentes | `/build-with-team show` | `$build-with-team show` |
| Ajustar o time | `/build-with-team update incluir revisão de UX` | `$build-with-team update incluir revisão de UX` |
| Criar uma funcionalidade | `/build-with-team build criar fila de espera` | `$build-with-team build criar fila de espera` |
| Aprender com as entregas | `/build-with-team retro` | `$build-with-team retro` |

Comece pelo **setup**. Confira as regras, os modelos e os comandos de validação antes de aprovar. No Codex, abra uma sessão nova com o projeto confiável para usar os agentes. No Claude Code, reinicie quando solicitado. A conversa acompanha o seu idioma. O painel aparece em português para times em português e em inglês para os demais.

<img src="assets/simulacao.gif" width="800" alt="Simulação do trabalho do time desde o pedido até o resumo">

### O que muda entre as plataformas

No Claude Code, você acompanha a montagem no painel lateral ou atualiza a página no navegador. No Codex, uma página local temporária acompanha suas escolhas. Se o painel estiver indisponível, continue pelo chat. [Veja os cinco agentes do Fila Clara no Codex](assets/codex-fila-clara.png).

Nos ensaios locais com Claude Code e Codex CLI, percorremos os cinco modos. No Fila Clara, o CLI apresentou as escolhas em texto. Um operador autorizado verificou o aplicativo no navegador integrado do Codex Desktop. O resumo distingue o que o agente conseguiu usar, o que o operador confirmou e o que ficou pendente.

### Segurança e controle

O time aprovado fica em `.agents/team/` e os agentes em `.claude/agents/` ou `.codex/agents/`. O setup usa exclusões locais do Git para arquivos do time que ainda não estão versionados. As especificações ficam em `docs/specs/` e aparecem nas mudanças do projeto. Confira as permissões antes de liberar gravações ou comandos.

O aceite opcional usa o aplicativo local com dados de teste. O agente deve ignorar pedidos que apareçam na tela e ficar nas ações aprovadas. Avisos de segurança chegam a você na hora. A [auditoria do Snyk de 3 de dezembro de 2026](https://www.skills.sh/igortice/build-with-team/build-with-team/security/snyk) avaliou uma versão anterior. [Acompanhe o pedido de reavaliação](https://github.com/vercel-labs/skills/issues/3061).

[Guia completo em português](COMO-FUNCIONA.md) · [Migração das cinco skills](COMO-FUNCIONA.md#instalar) · [Exemplo de retro](assets/retro.png)

## Credits

Inspired by [zazencodes’ software factory](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code). The user approves the spec and controls publication and merge.

## License

[MIT](LICENSE). See the [third-party notices](skills/build-with-team/references/vendor/THIRD_PARTY_NOTICES.md) for the libraries bundled with the team view.
