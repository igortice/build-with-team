# Build with team: update

**Before using file names, labels or commands**, follow the [language and storage contract](../references/format.md). New Setup uses version 2. Treat the original field names and file examples below as version 1. Keep the workflow and apply the version 2 equivalents for a new team.

Update checks the existing team's templates. With no specific request, it also assesses whether the team covers the project as it stands today. With a specific request, it focuses on that request. Use Retro for lessons from past deliveries.

Before you start, read the [common procedure](../references/common.md). The templates cited here live in the same folder as the common procedure.

**Language:** speak to the user in the language the user writes in, and write what you compose in the files in the team's language, the `idioma` of `team.md` (see "Language", in the common procedure), from start to finish, even if the project, the tools or the app's texts are in another language.

**Saving:** nothing is saved to the project before the "Aprovo" of the final draft. Until then, every change goes only to the draft.

The user's request is the text that comes after the mode's word, handed over by the entry point ([SKILL.md](../SKILL.md)), or what the user said in the conversation.

## The update page

The update shows the team on a page in the side panel, as the setup does. The contract is the same as in "The setup page", in the [setup mode's file](setup.md):
- the welcome before opening anything. Before the welcome, only find the team's folder: the checker and the reading of the team's files wait until after the yes. Promise only what is true, "nada é gravado antes do seu Aprovo", and, on "Não agora", say that nothing was saved, without claiming that you read nothing;
- a single line in the chat per step;
- the panel's limits;
- "só no chat" when the person chooses it, or without Node.

The script is the same [step.mjs](../scripts/step.mjs), with `--skill update` in the opening, and the page lives in `<git-dir>/build-with-team/update.html` (in a worktree, in `<worktree>/.build-with-team/`; see "Where it lives", in the setup page section). In Codex use the private directory and automatic panel in [the Codex procedure](../references/codex.md) instead. Read the merged history there before counting features.

- **The draft starts as a copy of `TIME/team.json`, up to date with the team's files, plus the `negocio` field, read from `TIME/negocio.md`, if that file exists** (`{"produto", "regras", "fora_do_escopo"}`, as in the [business template](../references/business.md)). That way today's business is also the reference for "novo" and "sai". Before making the copy, run `node <pasta desta skill>/scripts/assemble.mjs <TIME> --conferir`, which saves nothing: the script flags a `team.json` older than some file of the team, or with agents different from the roles, and the agents that do not carry today's role, as after a hand edit. If `team.json` is old, write it again from `team.md` and the roles, as in step 2 of the show, and check again. The old agents go into what is out of date, in step 2, and are remade on saving. That is the "time de hoje": the script keeps that team at the opening and marks everything that changes compared with that team, with "novo · …" on what changed, "novo" on what came in and "sai", dimmed, on what left. In a team without `team.json`, assemble the draft from `team.md` and the roles, in the format of [data.md](../references/data.md).
- **The `conferir` field** lists what step 2 found out of date, one item per card: `[{"titulo", "texto"}]`. When the field is empty, the page says that the team is up to date.
- **The steps:**
  - `abertura` (1), with `--skill update`;
  - `conferir` (2), before checking, with the answer to the card "Está vendo o painel ao lado…?", when that card was asked;
  - `fora` (2), with the `conferir`;
  - `hoje` (3), with what step 2 found, already applied to the draft;
  - `pedido` (3), once per change, with the answer that asked for the change;
  - `negocio` (3), when the business is created or changes, with the `negocio` field already changed;
  - `ensaio` (3), when the request is to rehearse the team, or after the `gravado`, when the user asks for the rehearsal in a new message;
  - `rascunho` (4), again at each adjustment;
  - `gravado` (5), which adds the item "Ver o time no show". With the page, do not open `team.html` with `open`.

  `refazer` redraws the current step after a fix in the draft.

## 1. Find the team and open

Find the team as in "Find the team", in the common procedure. With no team, tell the user to run `/build-with-team setup` (in Codex, `$build-with-team setup`) and stop.

With the page, start with the welcome, as in step 0 of the setup, but with the 4 stages of this mode and without promising a number of questions, which depends on the request. Then save the draft (the copy of `TIME/team.json` plus the `negocio`, as in "The draft starts…") and start the [live panel](../references/codex.md#open-the-panel-once) in Codex, or run `abertura` in Claude. Verify the current page in Codex even if a previous one worked. In Claude only, if the page's folder already had a build-with-team page (`setup.html`, `update.html` or `retro.html`) before the opening, skip the card "Está vendo o painel ao lado…?". Only in the chat, follow "Opening", in the common procedure. The stages:
1. **Conferir o time** (passo 2): se ele está em dia com os moldes, só lendo.
2. **Fazer o pedido** (passo 3): uma mudança por vez, com o desenho mostrando o efeito.
3. **Rascunho final** (passo 4): o time com o que muda marcado, para você aprovar ou ajustar.
4. **Gravar** (passo 5): só depois do seu "Aprovo".

After the user chooses to start, read `team.md`, the roles, `negocio.md` and the adapters, and note whether `.claude/agents/` exists (see "Restart", in the common procedure).

Done when: the user chose to start and the team was read.

## 2. Check the team, without saving

Check maintenance here. A team with current templates still needs the coverage check in step 3 when there is no specific request.
- **Single-file team without role files only** (see "Find the team", in the common procedure):
  - move the content of each `### <papel>` of `## Regras deste projeto` to the role's file: in the core, to Regras deste projeto; in a lens, to Checa;
  - move the `foco` of each lens to Foco deste projeto, and the `skills` (of roles and of lenses) to the Skills section, removing those keys from the frontmatter;
  - complete the frontmatter with `ferramentas` and `builder`;
  - rewrite the body of `team.md` from the [template](../references/team.md);
  - the single-file layout has neither the Foco of the core roles nor "O que o setup entendeu do projeto". For those fields, and only for them, explore what "Input for each role", in the common procedure, asks for, and ask on a card "O que não pode quebrar neste projeto, ou o que mais te preocupa quando ele muda?", with the critical areas you found as options. Propose the text in the draft.
- **The business:** in a team without `negocio.md`, note in the `conferir` "O negócio não está escrito". In step 3, propose creating the file, with the questions of the setup's 2b: for that, and only for that, explore the Business item of "Input for each role", in the common procedure, and use the "O que não pode quebrar" of `team.md` in place of the 2a answer. The answer goes to the `negocio` field of the draft, and the page's `negocio` step shows the answer. First ask "Escrever o negócio agora?", with "Sim (Recomendado)" and "Não agora". With "Não agora", confirm on a card only the product sentence and save `negocio.md` with that sentence and "Nenhuma ainda.", so as not to ask again.
- **Role base:** update the base when the version marked on the first line is lower than the [roles template](../references/roles.md)'s, or when the opening's `assemble.mjs --conferir` flags that the base of a role on the current template is not whole (then only the base goes back to the template's). A role without a marker counts as version 0. Never change the project's parts without an ok, and in a lens that includes the Checa section. Read each role whole, one file at a time: a long tool output may come back cut off, and the end of the output is not the end of the file. Before saying that a role is cut, check the role's end and its number of lines.
- **Em poucas palavras:** in a role without that section (template v2), propose the text from the Papel, the Foco and the Regras, for the user to approve in the final draft.
- **Adapters:** generate them again when they are missing, differ from `team.md` (model, effort, name or the `mcp` in `tools`), are in the old format (without `Skill` in `tools`, or with a prompt that only points to the role's file) or do not carry today's role, which the opening's `assemble.mjs --conferir` flags.
- **"Sempre parar":** when upgrading a role from a template lower than v7, if `team.md` lacks the item about deleting, skipping or weakening a test from the [template](../references/team.md), propose adding the item. The item only comes in with the user's ok, in the final draft. After that, the item's absence is the user's choice.
- **Allowlist:** keep prior grants and denials intact. Tell the user that legacy wildcards or obsolete grants may remain. Propose an independent manual review of old permissions, without copying private settings into the model. Follow the [exact permissions procedure](../references/adapters.md#optional-allowlist-claudesettingslocaljson) for new commands.
- **Model and effort:** when upgrading a role from a template lower than v8, compare the model and the effort of each agent with "Models and efforts", in the common procedure. Compare the effort and the model separately. Effort above the table's, such as a reviewer on `xhigh`: propose the table's. Model more expensive than the table's, such as a reviewer on `opus`: propose the table's. Model cheaper than the table's, such as the security lens on `sonnet`: show the difference and ask, without recommending the switch, because going up calls for a case in which the role let something slip. In all of them, show today's and the table's side by side, with the table's reason. The change only comes in with the user's ok, in the final draft. If the user keeps today's, that is the user's choice, and you do not propose it again.
- **Rule that became base:** when upgrading a role's version, compare each rule in Regras deste projeto with the new base (Papel, Lê, Checa, Limites and Responda), always with the user's ok in the final draft and the project's rule and the base's side by side:
  - a rule that only repeats one from the base: propose removing the project's rule;
  - a rule that repeats part of a base rule and brings something from this project beyond that part: propose cutting only the repeated stretch, showing the before and the after;
  - a rule that contradicts the new base: show both and ask which one holds. If the user chooses the project's, rewrite the project's rule as an explicit exception, "Neste projeto, no lugar de <o item da base>: <o que fazer>", so the agent knows which one holds;
  - a role may end up with fewer than two rules: the base covers the rest.

  In a lens, the Checa belongs to the project, and does not enter this comparison. If the user keeps a rule, that is the user's choice, and you do not propose it again.
- **Acceptance command:** when upgrading an acceptance agent older than v9 that uses a command, offer the exact invocation as a separate, optional [permission](../references/adapters.md#optional-allowlist-claudesettingslocaljson). The installer skips existing grants. Do not inspect settings in chat or treat team approval as permission approval.
- **Text of `team.md`:** if the paragraph that starts with "Gerado pelo" differs from the [template](../references/team.md), replace it with the template's.
- **Tool:** if this session's tool (Claude or Codex) is not in `ferramentas`, offer to add it. Do not offer again a tool that the user left out.
- **Evidence:** check whether the evidence paths of the rules, which come in parentheses at the end of each rule, still exist. Web addresses, history entries cited as "(historico.md, AAAA-MM-DD HH:MM)" and examples cited in the rule's text do not count. A rule whose evidence vanished goes into the draft as a proposal to adjust or to remove the rule.
- **Empty role, or with "Nenhuma":** do not invent rules. Step 3 can uncover a current need. Retro can also suggest rules from past deliveries.

Done when: each item was checked and what needs to change is on the list.

## 3. Make the request

Show today's team, as in "Final draft", in the common procedure: the drawing and the agents' cards, with the changes from step 2 marked as new. The user asks for the change through what they see there, so everything the question card offers to change must be visible on the cards.

**Before asking what to change**, on `hoje`, choose the scope:

- **No specific request** (including bare `update`): automatically compare the current project with the team, even without history, recent commits or pending maintenance. Do not ask the user to explain what changed. Read the project overview, directory structure and relevant manifests across active components. Follow promising leads into actual entry points, data flows, contracts and tests, including local work outside Git history. Reuse what you already read. Skip generated files, dependencies and secrets. A package name or unused example alone proves no need.
- **Specific request:** inspect only what that change needs. Skip specialist discovery for maintenance alone, a model-only change, rehearsal or acceptance proof. Preserve those flows below.

For each concrete risk, compare the evidence with the business rules, Builder guidance, roles, lens triggers and validation already in place. Honor refusals in `team.md` and `historico.md` unless fresh project evidence changes the case. If coverage falls short, follow [Choosing expertise](../references/specialists.md) before offering options. Use the current step for a gap raised later. If covered, skip the lookup and briefly name the existing check. If access is incomplete, explain the limit instead of claiming full coverage.

If there is no request:
- If `TIME/historico.md` has 3 or more feature entries after the last `## Retro` mark, say in one line that the retro already has material.
- Ask on a multiple-answer card what to change, saying that the user may mark more than one and write whatever they want in the free field.
  - **The options are concrete changes.** Include the gaps just found on this same card. Name the affected role or proposed specialist, the project path, the risk and the check it would add. Offer guidance or a wider trigger when an existing role can cover it. Recommend a new lens when independent review adds value. Add these coverage changes to the draft only if selected. Keep evidence-backed maintenance, relevant installed skills and prior requests as options.
  - If step 2 found something to bring up to date, it comes in as the first recommended option.
  - If there is no recommendation at all, the first option is "Nada a mudar (Recomendado)". With that option, summarize what was checked and stop without saving.
- The user may write something else, such as a lens, the acceptance agent, the builder, a tool, the `validar` or the `validar-final`, the "sempre parar", the base or the team's language (`idioma`).

**If the request is to rehearse the team** ("ensaio", "ensaiar o time", "testar os agents"), follow "Team rehearsal", in the common procedure, in place of the card above. If step 2 found an agent out of date, bring the team up to date first, with steps 3 to 5, and end the turn: the rehearsal runs when the user types `ensaio` in a new message, with the agents already reread (see step 1 of "Team rehearsal", in the common procedure). The accepted adjustments go on to step 4, like the other changes.

**If the request is to prove the acceptance agent** ("prova do aceite", "testar o aceite", "o aceite consegue usar o app?"), follow "Acceptance proof", in the common procedure, in place of the card above. In a team without an acceptance agent, say so and offer to add one. If step 2 found the acceptance agent out of date, bring the team up to date first, with steps 3 to 5, and end the turn: the proof runs when the user asks for the proof in a new message. With no other change requested, stop after the proof: there is no draft and no saving. Whatever the user decides to fix through the Como usar goes on as a change, through steps 3 to 5.

At each change, follow "At each step", in the common procedure:
- **Model or effort** of a role, a lens, the acceptance agent or the builder: follow "Models and efforts", in the common procedure.
- **Builder guidance:** show the proposed change to `builder.orientacoes`, including its evidence, and keep unrelated entries.
- **Skill in a role:** follow "New skill in a role", in the common procedure.
- **Rule in a role:** write a short rule in the right role. Cite the project path for a finding from the coverage check and "pedido do usuário em <data>" for a rule requested by the user. If the rule fits better in another role, say so. If a subject comes to gather 3 or more rules in the same role, propose a lens for that subject.
- **Lens that comes in:** follow "Lens that comes in", in the common procedure.
- **Lens that leaves:** remove the lens from the flow. The role, the adapters and the entry in `team.md` leave on saving.
- **Acceptance agent that comes in** ("acrescenta o aceite", "quero alguém que use a feature no fim"): follow "Acceptance agent that comes in", in the common procedure. For that, and only for that, explore the acceptance item of "Input for each role", in the common procedure. The acceptance agent does not change the other roles or the template version.
- **Acceptance agent that leaves:** remove the acceptance agent from the flow. The role, the adapters and the `aceite` block of `team.md` leave on saving.
- **The acceptance agent's "Como usar"** (the start command changed, the test profile or safe access method changed): change that section in the draft, with the user, by the same rules as "Acceptance agent that comes in".
- **The acceptance agent's browser** ("o navegador do aceite", "duas sessões disputam o navegador"): for Codex Computer Use follow [visual acceptance](../references/codex.md#visual-acceptance-with-computer-use) and update Como usar when the route changes. For a separate MCP, read the arguments of the acceptance agent's screen server and show the change that "One per session", in [adapters.md](../references/adapters.md), describes: what to add and in which file. The user is the one who makes the change. Nothing goes into the draft, unless the Tela item of the Como usar needs to say something else: with no other change requested, stop there, with no draft and no saving.
- **New tool:** the new tool's models follow "Models and efforts", in the common procedure, and the new tool's adapters come in on saving.
- **Validar, "sempre parar" and base:** note them in the draft. In the `validar` and the `validar-final`, only offline commands. A request for validation in two levels ("a suíte inteira só no fim", "o validar está lento") follows item 5 (Validar) of step 3 of the setup: the fast one in the `validar` and the whole suite in the `validar-final`. Removing the `validar-final` goes back to the earlier loop: only the `validar`, in every round.
- **The business** ("a regra X mudou", "isso agora está no escopo"): change the `negocio` field of the draft, which came from `negocio.md`, and run the `negocio` step: the rule that comes in carries "· novo", and the rule that leaves is struck through. On saving, `negocio.md` is written again.

Done when: each requested change and each item from step 2 went to the draft or was refused by the user.

## 4. Final draft

Follow "Final draft", in the common procedure, with what changes marked as new.

Done when: the user chose "Aprovo" after seeing the latest version of the complete flow and the cards.

## 5. Save

Follow "Save and check", in the common procedure. Then say what was saved. With the page, run the `gravado` step and say in one line that the team's show is in the panel, right after Gravado, in the "Abrir o show" button. In chat-only mode give the verified path to `.agents/team/team.html`. Only report an open page if the operator confirmed it. To open the show again later, there is `/build-with-team show` (in Codex, `$build-with-team show`). Do not show again the team the user just approved, and follow "Restart", in the common procedure.

If the saving brought the acceptance agent, say in one line that the acceptance agent comes in on the next feature, after all the PASS, and that the acceptance agent's time stays in the history. The acceptance agent stays out of the rehearsal and has its own proof. If the saving brought the acceptance agent or changed its Como usar, say in one line that the user can prove that the acceptance agent uses the app, at the cost of one call, by typing `prova do aceite` in a new message. Do not run the proof in this turn, for the same reason as the rehearsal (see step 1 of "Acceptance proof", in the common procedure).

If the saving changed rules or brought a lens, say in one line that the user can rehearse only those agents, with the cost, by typing `ensaio` in a new message. Do not rehearse in this turn: the agents are only reread in the next typed message (see step 1 of "Team rehearsal", in the common procedure). The adjustments accepted in the rehearsal go back to step 4.

Done when: the checks of "Save and check" pass, the user knows what was saved and, when the rehearsal or the acceptance proof fits, how to ask for them.
