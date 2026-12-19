# Build with team: setup

**Before using file names, labels or commands**, follow the [language and storage contract](../references/format.md). New Setup uses version 2. Treat the original field names and file examples below as version 1. Keep the workflow and apply the version 2 equivalents for a new team.

Sets up in the project, together with the user, the team that `/build-with-team` uses. The setup analyzes the project and proposes the flow. Then the user chooses step by step, and the flow is redrawn at each choice. At the end comes a complete draft, which the user may still adjust, and only then does the setup write. The real agent is the file `.agents/team/<papel>.md`, written from the [roles template](../references/roles.md) and adapted to this project.

Before you start, read the [common procedure](../references/common.md). It says how to ask, show the flow, assemble the final draft, save and show the team.

**Language:** speak to the user in the language the user writes in, and write what you compose in the files in the team's language, which the setup itself records (see "Language", in the common procedure), from start to finish, even if the project, the tools or the app's texts are in another language.

**Saving:** nothing is saved to the project before the "Aprovo" of the final draft. Until then, every change goes only to the draft. The only exceptions are `team.json` and `team.html`, which the show saves, and the setup page, out of git (see "The setup page").

## Choose the mode

Find the team as in "Find the team", in the common procedure.

- **The user asked to see the team** (`ver`, "mostra o time"): in Claude, follow the [show](show.md) mode. In Codex, tell the user to run `$build-with-team show`. With a single-file team with rules inside team.md and no role files, first say that the update does the migration. With no team, say so and ask whether the team is created now (Create).
- **There is no team:** Create.
- **There is a single-file team with rules inside team.md and no role files, or the user asked for a change**, in the mode's request or in the conversation (for example, "o revisor-testes deve usar a skill X"): in Claude, follow the [update](update.md) mode, with the request if there is one. In Codex, tell the user to run `$build-with-team update <pedido>`.
- **There is a team:** in Claude, follow the [show](show.md) mode; in Codex, tell the user to run `$build-with-team show`. If any role has a base with a version lower than the [template](../references/roles.md)'s, or any adapter has a model, effort or `mcp` different from `team.md`, say so. Also say if any adapter does not carry today's role, or if the base of any role on the current template is not whole, which `assemble.mjs <TIME> --conferir` flags (of the adapters, the script checks only the prompt; check the model, the effort and the `mcp` yourself). Then say how to change the team:
  - `/build-with-team update <o que mudar>`, for a change the user already knows;
  - `/build-with-team update` with no request, to bring the team up to date with the templates and remake the adapters after a hand edit;
  - `/build-with-team retro`, for the team to learn from the latest features;
  - in Codex, the same names with `$`.

## The setup page

In Create, the visual does not go to the chat: it goes to a page, opened in the tool's own browser, with the screen split. The page gains one block per step, and the earlier steps stay above, with the user's answer. The page is assembled by [step.mjs](../scripts/step.mjs), from a draft that you fill in as you go. In Codex follow [the Codex procedure](../references/codex.md) for the private draft, automatic refresh and verified installation instead of the generic paths and manual reload below.

- **Where it lives:** in Codex use the private directory and [live panel](../references/codex.md#open-the-panel-once) for this entire mode. In Claude use `<git-dir>/build-with-team/` (`git rev-parse --absolute-git-dir`), inside the project folder and out of git. In a worktree, the `git-dir` is in the main worktree, outside the session's folder, and the panel would not run the page: the page then lives in `<worktree>/.build-with-team/`, which the script puts in the local exclude. The script chooses by itself; the path appears in the script's output. That folder holds `rascunho.json`, which you write, and `setup.html` and `historico.json`, which the script writes. When the opening belongs to another mode, the script keeps the previous page's history as `historico-setup.json`, and the previous page stays as it was.
- **The draft:** `team.json` for the team, in the format of [data.md](../references/data.md), filled in bit by bit, plus the temporary `consulta` from [Choosing expertise](../references/specialists.md) and five setup fields:
  - `entendi`: `{"stack", "valida", "critico"}`, one line each, from 2a;
  - `fora`: the lenses left out, one sentence each, with the name and the reason, such as `"dados: há só uma migration"`, from 2c;
  - `perguntar_base`: `true` when step 1 did not settle the base;
  - `atalho`: `{"lentes": true|false}` when the user accepted everything as recommended in 2c (see "With the shortcut", in step 3);
  - `negocio`: `{"produto", "regras", "fora_do_escopo"}`, from 2b, in the format of the [business template](../references/business.md).

  Before each step, the draft must have what that step shows:
  - in the opening, the `idioma`, when the team is not in Brazilian Portuguese: the page comes out in the draft's language (see "Language", in the common procedure);
  - in the proposal, the `id`, the `tipo` and the `titulo` of each proposed agent, and the `proposta`, the 2c sentence that explains the box;
  - in the choices, the `ferramentas` and the suggestions for each one, already as the recommended option (the `modelos`, the `builder`);
  - in the final draft, everything.

  A refused lens leaves the draft, and so does a refused acceptance agent. The proposed acceptance agent is the last item of `agents`, with `id` and `tipo` equal to `aceite`; in the final draft the acceptance agent carries the `como`, the items of the Como usar in words. If something is missing, the script says what and does not change the history.
- **At each step:**
  1. update the draft;
  2. save what the user answered to the previous step, as text, in `resposta.txt`, in the same folder as the draft. Never put the answer on the command line: in the shell, a stretch between backticks or a `$(...)` in the answer would be executed. With no answer, as in the opening, do not save the file;
  3. In Codex use `node "$S/codex.mjs" painel "$D"` for the opening and the private-directory step command for later steps. In Claude run, at the project root, `node <pasta desta skill>/scripts/step.mjs <passo>`. The script takes the answer to the history and deletes `resposta.txt`;
  4. In Codex have the authorized operator verify the same tab refreshed automatically. In Claude keep the confirmed route. For a local HTTP preview, verify the same tab advanced automatically. For an external file, refresh that tab. Only in the built-in file panel reopen the printed `file://` path. If that fails follow "No browser in Claude" below. Never switch a working preview back to a file.

  The steps are:
  - `abertura` (0), which resets the history;
  - `ler` (1), before exploring, with the answer to the card "Está vendo o painel ao lado…?" (such as "Sim, começar"), an answer that appears in the opening block. The answer to the first welcome card does not go to the page, because it comes before the opening. The panel shows that the setup is only reading;
  - `entendi` (2a), `negocio` (2b) and `proposta` (2c);
  - in step 3, one per choice: `ferramentas`, `lentes`, `modelos`, `builder`, `validar`, `parar`, `base` (only with `perguntar_base`) and `allowlist` (only in Claude). With the shortcut, only the ones still asked: `lentes` (only with `atalho.lentes`), `base` (only with `perguntar_base`) and `allowlist` (only in Claude);
  - `rascunho` (5), again at each adjustment, with the answer;
  - `gravado` (6);
  - `ensaio` (7), optional: the scoreboard of the team rehearsal, and again with the decision on the adjustments.

  `refazer` redraws the current step after a fix in the draft, and carries no answer. In Claude, if the script warns that the page went over ~300 KB, the panel may not open the page: follow [Opening a Claude page](../references/common.md#opening-a-claude-page) and confirm what opened.
- **In the chat:** the question stays on a card. Before the card, a single line says what changed on the page, such as "No painel ao lado: as lentes que você escolheu ficaram no fluxo". The question cites the page by the card's name, such as "É o cartão amarelo Validar, no painel". Do not draw the flow or the cards in the chat.
- **No browser in Claude:** follow [Opening a Claude page](../references/common.md#opening-a-claude-page). Confirm the title and step. Reuse the same tab and draft.
- **Without Node:** show in the chat, as in "Show the flow", in the common procedure.
- **When saving:** `TIME/negocio.md` comes from the `negocio` field, through the [business template](../references/business.md). `TIME/team.json` is the final draft without `consulta`, `entendi`, `fora`, `perguntar_base`, `atalho`, `negocio` and the `proposta` of each agent.
- **At the end:** the `gravado` step adds, right after Gravado, the item "Ver o time no show". That item's button opens the team's show right there, in a frame on the page. So, with the page, do not open `team.html` with `open`. The rehearsal, if there is one, comes after that item.

## Create

In a worktree, Create saves the team in the main worktree, so the team does not vanish with the worktree. Warn that the current worktree will need a copy of the adapters, as the loop offers.

### 0. Welcome and opening

**First, only in the chat, before opening anything,** explain how it will go, thinking of someone who has never used the setup:
- a small drawing, in text, with the chat on one side ("você responde aqui, cada pergunta") and the panel on the other ("o time se forma, passo a passo"). With no browser in the tool, the other side is "uma página no seu navegador", and this holds for the drawing, for the options and for every line in the chat, also in the update and in the retro: only write "painel ao lado" when the tool has its own browser panel;
- one line with the size: 5 stages and about 12 questions, or about 7 accepting the recommended team;
- one line of guarantee: nothing is saved before the "Aprovo", and the user can stop at any moment.

Ask on a card:
- "Abrir o painel e começar (Recomendado)", saying why you recommend starting (for example, "o projeto ainda não tem time") and that the answers stay in the chat;
- "Fazer tudo só no chat": the flow and the cards come as text, as in "Show the flow", in the common procedure;
- "Não agora": stop without reading or saving anything.

**With the yes,** save the draft. In Codex run the [live panel](../references/codex.md#open-the-panel-once) immediately and verify the page or continue in chat if blocked. In Claude run `abertura` and open the page (see "The setup page"). At the top, the page says how the setup works and shows the stages. Ask on a card: "Está vendo o painel ao lado, com 'Como funciona' e as 5 etapas?":
- "Sim, começar (Recomendado)";
- "Não abriu": in Codex follow the panel recovery procedure. In Claude use [page recovery](../references/common.md#opening-a-claude-page) once, then continue in chat if needed.

The stages, the same as on the page:
1. **Ler o projeto** (passo 1): stack, testes e riscos, só lendo.
2. **Propor o time** (passo 2): o que entendi, o negócio, a consulta às referências e o desenho do time proposto.
3. **Você escolhe** (passo 3): ferramentas, lentes, modelos, builder, validação, o que sempre para e a allowlist, uma por vez, ou tudo como recomendado, e então só o que pede o seu ok continua perguntado.
4. **Rascunho final** (passos 4 e 5): o time inteiro, para você aprovar ou ajustar.
5. **Gravar** (passos 6 a 8): só depois do seu "Aprovo", em `.agents/team/` e nos agents, fora do git. Depois, o ensaio do time, opcional.

Only in the chat (by choice, without Node or because the page did not open), show these stages as in "Opening", in the common procedure, and go on to stage 1 without asking again whether to start: the person already answered in the welcome.

Done when: the user said they see the panel and chose "Sim, começar", or chose to do everything only in the chat. With "Não agora", stop.

### 1. Explore, only reading

With the page, first run the `ler` step. Check the automatic refresh in Codex or reload in Claude.

First form your own view of the product, users, failure modes and existing coverage from the project alone. Then gather each item with the evidence (the path):
- **Project and core roles:** everything that "Input for each role", in the common procedure, asks for.
- **Validation:** the real commands in the manifests (`package.json`, `pyproject.toml`, `Makefile`), separating the offline ones from the ones that use network or cost.
- **Base:** `git symbolic-ref --short refs/remotes/origin/HEAD`, without the `origin/`. Confirm with `git rev-parse --verify`. If there is no `origin/HEAD`, leave the base for step 3, recommending the default branch that exists (`main` or `master`).
- **Lenses:** identify risks and possible owners, including risks outside the catalog. Confirm the fit after the user's priorities and the business in step 2.
- **Acceptance agent**, which is optional: the acceptance item of "Input for each role", in the common procedure. Without a way to start the app offline, note that and do not propose the acceptance agent.
- **The business:** what the product is and for whom, the business rules already written down and what is out of scope, in `README`, in a `PRODUCT.md`, in `docs/`, in the ADRs and in `AGENTS.md`, with the path of each rule. A code rule (such as "dinheiro em centavos") does not count: that rule belongs to `AGENTS.md`.
- **What already exists:**
  - the agents in `.claude/agents/` and `.codex/agents/`;
  - the skills in `.claude/skills/` and `.agents/skills/`, with the real path of each `SKILL.md`;
  - the configured MCP servers: `.mcp.json`, the user's MCPs in Claude and Codex's `mcp_servers`.

  Note whether `.claude/agents/` exists now (see "Restart", in the common procedure).

Done when:
- you have the validation and the base, or know that you will ask for the base;
- you have at least 2 facts with a path for each core role. If a role has no input in the project, such as a repo with no tests, note what was searched for;
- you have the candidate lenses, with evidence;
- you know whether the project has a way for the acceptance agent to use the app, with the path of each item, or you noted that it has none.

### 2. Show the analysis and propose the team

In three parts, each with its own card.

**2a. What I understood.** Show, in up to 3 lines, what you understood of the project: stack, how it validates and what is critical. Ask on a card: "O que não pode quebrar neste projeto, ou o que mais te preocupa quando ele muda?". The card accepts several answers: the options are the critical areas you found (up to 4), with "(Recomendado)" on the ones the exploration showed as most critical, and the user may write another one. Use the answer in the focus and in the rules of the roles.

**2b. The business.** This is what the spec-writer will use to warn when a request strays from the business (see the [business template](../references/business.md)). With the page, first run the `negocio` step with what the exploration found, already as the recommended options, and update that step at each answer. Ask on a card, with one question per item:
- "O que é o produto e para quem?": the sentence the exploration put together (Recomendado), with the source, and "Vou escrever";
- "Quais regras de negócio nunca podem ser quebradas?": several answers, with the rules the docs bring (each one with its path) and the ones the 2a answer suggests. Say that the user may write others, and that "Nenhuma por enquanto" counts, as an option: the retro proposes later. Each question carries up to 3 candidate rules plus that option; the others go in a second question, on the same card;
- "O que fica fora do escopo do produto?": several answers, with what the docs say, "Nada a declarar" and "Vou escrever".

Only what the user confirmed goes into the `negocio`. A code rule, such as "dinheiro em centavos", is not part of the business: that rule is already in `AGENTS.md` and in the reviewers' rules.

**After 2b, before the drawing**, follow [Choosing expertise](../references/specialists.md). Always assess local areas and consult both public indexes when permitted. With a page, refresh `negocio` for the lookup and its outcome. Include the rationale for any Builder guidance in that outcome. In chat only, give the same short explanation. Keep the two choice paths unchanged.

**2c. The team proposal.** The proposal is the drawing, and only the drawing. Open with the line "Proposta de time: o desenho abaixo." and draw the proposed flow (see "Show the flow", in the common procedure). Right below the drawing, explain the boxes, with the same names as in the drawing. With the page, each explanation goes in the agent's `proposta` field, and the page shows one card per box; in the chat, only the line of what changed stays. Only in the chat, the explanation goes in a list:
- **Core:** spec-writer, code and tests, each one with the focus it will have in this project, in one sentence that already uses the 2a answer.
- **Proposed lenses** (the boxes with "?"): the evidence for each one and that the user decides on each one in the next step. Propose the minimum the project asks for.
- **Proposed acceptance agent** (the box "Aceite?", after the "Todos PASS?"), only when the exploration found how to start and use the app: where each item came from and that the user decides on the acceptance agent in the next step. Say in one line what the acceptance agent adds, which is someone using the finished feature before the summary, and what it costs, which is one more step in every feature.
- **Fora do desenho:** the lenses you considered and left out, with the reason, and the acceptance agent, when the project has no way to start the app offline. When in doubt, the lens stays out and may come in later, through the update or the retro.

Ask on a card: "O desenho acima serve de ponto de partida para o time?":
- "Aceitar tudo como recomendado (Recomendado)", saying in the description that the team stays as in the drawing, with the recommended option for each choice of step 3, that only what asks for the user's ok will still be asked (whatever this project has among the acceptance agent, a lens's read tools, the base and the allowlist), and that everything appears in the final draft to adjust before the "Aprovo";
- "Escolher um a um", saying that the lenses and the acceptance agent with "?" and the other choices will be decided one by one in the next step;
- "Ajustar".

Done when: the user answered 2a and 2b and approved the 2c drawing, adjusted if the user asked.

### 3. Choose step by step

Follow this order:
1. **Ferramentas:** Claude, Codex or both. Always ask, even if only one is in use, except with the shortcut (below).
2. **Lentes:** which ones come in, with the `quando` of each one. If a lens benefits from an MCP (for example, n8n's `validate_workflow`), ask which of that MCP's read tools the lens gets. In the same choice, after the lenses, comes the acceptance agent, if it was proposed: follow "Acceptance agent that comes in", in the common procedure, with "Não agora" as an option. If refused, the acceptance agent leaves the draft and may come in later, through the update.
3. **Model and effort** of each role, of each lens and of the acceptance agent, per tool, as in "Models and efforts", in the common procedure. Offer as the first option "Aceitar todas as recomendações (Recomendado)".
4. **Builder:** carry any proposed `builder.orientacoes` through this choice and the shortcut, dropping refused items. Show the actual wording in the final draft. Choose the session's model and effort, per tool, as in "Models and efforts", in the common procedure, and whether they are required (with `exigido: true`, the loop stops and asks for the switch when the session does not match).
5. **Validar:** only the offline commands. If the project has none, note `validar: []` in the draft.
   - **Two levels, when the whole suite is slow:** if the exploration found a fast command (the fast steps and only the tests the change touched) and another one with the whole suite, propose the fast one in the `validar`, which runs at every round, and the whole suite in the `validar-final`, which runs at the baseline and at the end, after all the reviewers approve, before the acceptance agent and the summary. With a single command, or with a suite that is already fast, only the `validar` stays, and the `validar-final` leaves the draft.
6. **Sempre parar:** what the builder asks before touching anything. Suggest the items of `sempre-parar` in the [manifest template](../references/team.md), in the template's own words in a team in Brazilian Portuguese, and translated to the team's language in another (credentials, migrations, a new dependency, CI/deploy and deleting, skipping or weakening a test, a lint or the validar command, or the validar-final one, without the spec asking for it), plus whatever sensitive thing the exploration found.
7. **Base:** only if step 1 did not settle the base.
8. **Allowlist** (optional, only in Claude): review the exact additions with their effects and ask separately per [the permission procedure](../references/adapters.md#optional-allowlist-claudesettingslocaljson). Omit unsupported entries and use normal client prompts.

A choice that does not happen (such as the base already settled) does not count in the "escolha N de M".

**With the shortcut** (the user chose "Aceitar tudo como recomendado" in 2c): save in the draft, for each choice, the option you would recommend there: this session's tool, the lenses of the drawing, the models and the builder from the table (without making them required), the proposed validation (in two levels, when it fits) and the suggested "sempre parar". Only what asks for the user's ok is still asked, because it gives access or changes what runs: in the `lentes` step, the acceptance agent, if it was proposed, and the read tools of a lens that benefits from an MCP; the base, if step 1 did not settle it; and the allowlist, only in Claude. Also save `atalho: {"lentes": true}` when the `lentes` step has something to ask, or `{"lentes": false}`, and do not change that value later, not even with the acceptance agent refused: that value is what keeps the numbering of the choices. Then go on to the final draft: there the user sees everything, including the other tool, and adjusts whatever they want before the "Aprovo".

At each choice, follow "At each step", in the common procedure.

Done when: all the choices were made and the drawing shows the last one.

### 4. Write the roles, still without saving

For each core role, each lens and the acceptance agent, if it came in, assemble the content of `.agents/team/<papel>.md` in the format of the [template](../references/roles.md). A lens's role is called `lente-<nome>`; the acceptance agent's, `aceite`, and the acceptance agent's role carries the Como usar section agreed in step 3.
- **Base:** copied from the template, with the Limites and Responda sections whole.
- **Em poucas palavras:** what the agent does, in one sentence, and 2 to 4 items of what the agent looks after, in business words, as in the caption of the step 2 drawing.
- **Foco deste projeto:** the sentence agreed in step 2.
- **Regras deste projeto:** up to 5 rules, taken from the facts of step 1 and from the 2a answer (what cannot break), each one with evidence and without repeating the role's base (see the [template](../references/roles.md)). The business rules stay only in `negocio.md`: do not copy them to the roles. Point to the section of `AGENTS.md`, without copying that section.
- **Skills:** the project's or the user's skills that the role must use, with when to use each one and the real path to its `SKILL.md`, as in "New skill in a role", in the common procedure.

Done when: each role has a focus and at least 2 rules with evidence (for the acceptance agent, at least 1, and the Como usar filled in). "Nenhuma" only counts when the project has no input for the role, and the role says what was searched for.

### 5. Final draft

Follow "Final draft", in the common procedure.

Done when: the user chose "Aprovo" after seeing the latest version of the complete flow and the cards.

### 6. Save

Follow "Save and check", in the common procedure. With the page, run the `gravado` step after the checks.

Done when: all the checks of "Save and check" pass.

### 7. Rehearse the team (optional, in a new message)

The rehearsal runs each reviewer and each lens (the acceptance agent stays out) against a change that breaks their rules, in a temporary worktree, and shows a scoreboard with the proposed adjustments. Do not run the rehearsal in the turn in which the team was saved: Claude only rereads the agents in a typed message (see step 1 of "Team rehearsal", in the common procedure). In the Close step, offer the rehearsal in one line, with the cost:
- if `.claude/agents/` already existed, typing `ensaio` in a new message is enough;
- if that folder was created now, or in Codex, the request comes after the restart: `/build-with-team update ensaio` (in Codex, `$build-with-team update ensaio`).

When the user types `ensaio` in this session, follow "Team rehearsal", in the common procedure, with the setup page.

In a team that has an acceptance agent, also offer, in the same line of the Close step, the acceptance proof: one call, which shows whether the acceptance agent starts the app, signs in and sees a screen, asked for the same way, with `prova do aceite` in place of `ensaio`. When the user asks for the acceptance proof in this session, follow "Acceptance proof", in the common procedure.

Done when: the user knows how to ask for the rehearsal, or the rehearsal ended as the common procedure says.

### 8. Close

- Say what was saved and where. Offer the rehearsal in one line, as in step 7, and, in a team with an acceptance agent, the acceptance proof. With the page, say in one line that the team's show is in the panel, right after Gravado, in the "Abrir o show" button; in chat-only mode give the verified path to `.agents/team/team.html`. Only report an open page if the operator confirmed it. To open the show again later, there is `/build-with-team show` (in Codex, `$build-with-team show`). Do not show again the team the user just approved in the final draft.
- Follow "Restart", in the common procedure.
- Explain the usage:
  - `/build-with-team <feature>` runs the loop;
  - `/build-with-team update <o que mudar>` changes the team;
  - `/build-with-team retro` makes the team learn from the latest features;
  - in Codex, the same names with `$`.

Done when: the user knows what was saved, whether a restart is needed and how to use the team.
