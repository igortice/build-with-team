# build-with-team

**A small team of AI agents for your repo.** An agent writes the spec and you approve it. Your own session builds it. Reviewer agents check the work in parallel before you open the PR (or MR).

[![skills.sh](https://skills.sh/b/igortice/build-with-team)](https://skills.sh/igortice/build-with-team)

<img src="assets/simulacao.gif" width="800" alt="A feature going through the team: spec, your approval, build, parallel review, summary">

> The skill talks to you in the language you write in. Its pages come out in **Brazilian Portuguese** for a team written in Portuguese and in **English** for a team in any other language. The screenshots in this README come from a team written in English; the animation comes from a team written in Portuguese. · [Português](#português)

## Why

When one AI session writes the code and also decides it is good, mistakes slip through. build-with-team splits the work the way a careful team would: the feature is written down and agreed first, the code is built against it, and other agents, which did not write that code, review it before it reaches you.

- **You stay in charge.** You approve the spec before any code is written, and you open the PR. Nothing is merged for you.
- **The author never approves its own work.** Reviewers read the change with fresh eyes, in parallel, against the spec you approved.
- **A team made for your project.** The setup reads your repo and writes each agent with your conventions and your risks. A project with payments gets a security lens; one with screens gets a UX lens.
- **You can see it.** The team, the flow and every rule of every agent are on one page, one click away. No hidden prompts.
- **It gets better with use.** The retro learns from the last features and proposes changes to the team. You decide what goes in.

## Install

```bash
npx skills add igortice/build-with-team
```

It is one skill with five modes: setup, show, update, retro and the feature loop. You need Node.js 22.20 or later. Made for Claude Code and Codex; on Codex, this version has not been tested end to end yet, and the commands start with `$build-with-team` instead of `/build-with-team`.

Installed the earlier version, with five separate skills? Run `npx skills remove build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro` (add `-g` if you installed them globally), then `npx skills update`. Then run `/build-with-team update` in each project that already has a team (`$build-with-team update` on Codex). The mode is now a separate word: `/build-with-team-setup` is now `/build-with-team setup`, and the same goes for show, update and retro.

## How it works

### 1. Set up the team

```text
/build-with-team setup
```

The setup reads your project and proposes a team. You answer in the chat and watch the flow being redrawn at every choice. No agent is created until you approve the final draft.

<img src="assets/setup-en.png" width="800" alt="The setup page: the team flow and the agents of the final draft">

*The final draft of a team, before anything is created.*

The team lives in `.agents/team/`, and its agents in `.claude/agents/` (Claude) and `.codex/agents/` (Codex). The setup keeps them out of git through your local exclude, unless the project already versions those paths. Specs go to `docs/specs/`, outside the exclude: they show up in your changes and go into your commit. Before the first feature, restart the session in Claude when the setup asks you to; in Codex, open a new session with the project marked as trusted. If you edit a team file by hand, run `/build-with-team update` before the next feature.

When the tool has no side panel to show the page in, as the Claude desktop app and the Codex app can, the page opens in your system browser, and during the setup you reload it at each step. If it does not open, the setup goes on in the chat.

### 2. Ship a feature

```text
/build-with-team <your feature in one sentence>
```

The spec-writer turns your sentence into a spec with criteria you can check. You approve it. Your session, as the builder, implements it, and the reviewers read the change in parallel. If any of them asks for changes, it goes back to the builder, twice at most. You get a summary, criterion by criterion, and you open the PR yourself.

Already have a spec? Pass the file instead of the sentence. If your sentence starts with the name of a mode, write `/build-with-team build <your feature>`.

<img src="assets/show-fluxo-en.png" width="800" alt="The team flow from end to end">

*The flow of a team of six: the three agents every team has, two lenses and the optional acceptance agent.*

### 3. See the team

```text
/build-with-team show
```

A live page with the whole flow. Click an agent to see everything about it: what it does, what it watches in your project, its rules and its model.

<img src="assets/show-agent-en.png" width="800" alt="An agent opened in the team view">

*The security lens, opened with one click.*

### 4. Let the team learn

```text
/build-with-team retro
```

The retro reads what happened in the last features and proposes changes to the team. You choose what goes in.

<img src="assets/retro-en.png" width="800" alt="A retro proposal for a new lens, with what happened and the evidence">

*A proposal from the retro: a new lens, what happened to justify it, and the evidence.*

## The team grows with your project

The loop catches mistakes in one feature. The retro changes the team, so the same kind of mistake is caught in every feature after it.

<img src="assets/time-cresce.png" width="800" alt="A team on day 1 that gains an architecture lens and a prototype lens after two retros">

Two cases from real use:

- **The project got a new architecture.** The retro noticed the reviews kept missing the rules of that architecture, and proposed a new agent just to know them. From then on, every change that touched it was read by that agent.
- **Screens started coming from prototypes.** The retro proposed an agent that compares each built screen with its prototype, so a screen that drifted from the design stopped passing.

Nobody had to think of those agents. The retro found them in what had already happened, showed the evidence, and waited for a yes.

**Use it well:** run `/build-with-team retro` every few features. A team that never runs the retro stays the team of day 1.

## The five modes

- [`setup`](skills/build-with-team/modes/setup.md): reads the project, proposes the team and creates it with you.
- [`build`](skills/build-with-team/modes/build.md): runs one feature through the team.
- [`show`](skills/build-with-team/modes/show.md): opens the live view of the team.
- [`update`](skills/build-with-team/modes/update.md): changes the team when you ask (a model, a rule, a new lens).
- [`retro`](skills/build-with-team/modes/retro.md): proposes improvements to the team from what happened.

Every team has three agents (spec-writer, code reviewer and test reviewer). Extra reviewers, called lenses (security, UX, data, concurrency and others), come in only when your project needs them, at the setup or later. A project whose app runs on your machine can also get an acceptance agent, which uses the finished feature like a person would and checks each criterion. It needs an app that starts without outside network, a test account in the seeds (or no login) and, to check a screen, a browser MCP server with a browser of its own, such as chrome-devtools; without one, it only checks what a command shows.

More detail, in Portuguese: [COMO-FUNCIONA.md](COMO-FUNCIONA.md).

## Português

**Um time pequeno de agents de IA para o seu repositório.** Um agent escreve a spec e você aprova. A sua própria sessão constrói. Os revisores conferem o trabalho em paralelo antes de você abrir o PR (ou MR).

> A skill conversa na língua em que você escreve. As páginas saem em **português do Brasil** para um time escrito em português e em **inglês** para um time em qualquer outra língua.

Quando a mesma sessão de IA escreve o código e decide que ele está bom, o erro passa. O build-with-team divide o trabalho como um time cuidadoso faria: a feature é escrita e combinada antes, o código é construído em cima dela, e outros agents, que não escreveram aquele código, revisam antes de ele chegar a você.

- **Você continua no comando.** Você aprova a spec antes de qualquer código e é você quem abre o PR. Ninguém faz o merge por você.
- **Quem escreve não aprova o próprio trabalho.** Os revisores leem a mudança com olhos novos, em paralelo, contra a spec que você aprovou.
- **Um time feito para o seu projeto.** O setup lê o repositório e escreve cada agent com as suas convenções e os seus riscos. Projeto com pagamento ganha a lente de segurança; projeto com tela, a de UX.
- **Dá para ver.** O time, o fluxo e cada regra de cada agent ficam numa página, a um clique. Sem prompt escondido.
- **Melhora com o uso.** A retro aprende com as últimas features e propõe mudanças no time. Você decide o que entra.

```bash
npx skills add igortice/build-with-team
```

É uma skill só, com cinco modos: setup, show, update, retro e o laço da feature. Precisa do Node.js 22.20 ou mais novo. Feito para o Claude Code e para o Codex; no Codex, esta versão ainda não foi testada de ponta a ponta, e os comandos começam com `$build-with-team` em vez de `/build-with-team`.

Instalou a versão anterior, com cinco skills separadas? Rode `npx skills remove build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro` (com `-g` se instalou global) e depois `npx skills update`. Em seguida, rode `/build-with-team update` em cada projeto que já tem time (`$build-with-team update` no Codex). O modo agora vem separado por espaço: `/build-with-team-setup` agora é `/build-with-team setup`, e o mesmo vale para show, update e retro.

1. **Monte o time** com `/build-with-team setup`. O setup lê o projeto e propõe um time. Você responde no chat e vê o fluxo ser redesenhado a cada escolha. Nenhum agent é criado antes de você aprovar o rascunho final.
2. **Entregue uma feature** com `/build-with-team <a feature em uma frase>`. O spec-writer escreve a spec, você aprova, a sua sessão, no papel de builder, implementa e os revisores leem a mudança em paralelo. Se algum pedir mudança, volta para o builder, no máximo duas vezes. No fim você recebe o resumo, critério a critério, e abre o PR. Já tem a spec? Passe o arquivo no lugar da frase. Se a frase começa com o nome de um modo, use `/build-with-team build <a feature>`.
3. **Veja o time** com `/build-with-team show`: o fluxo inteiro numa página, com tudo de cada agent num clique.
4. **Deixe o time aprender** com `/build-with-team retro`: a retro lê o que aconteceu nas últimas features e propõe mudanças no time, cada uma com a evidência. Você escolhe o que entra.

O time fica em `.agents/team/`, e os agents em `.claude/agents/` (Claude) e `.codex/agents/` (Codex). O setup deixa esses arquivos fora do git pelo exclude local, a não ser que o projeto já versione esses caminhos. As specs vão para `docs/specs/`, fora do exclude: aparecem nas suas mudanças e entram no seu commit. Antes da primeira feature, reinicie a sessão no Claude quando o setup pedir; no Codex, abra uma sessão nova com o projeto marcado como confiável. Se editar à mão um arquivo do time, rode `/build-with-team update` antes da próxima feature.

Quando a ferramenta não tem painel ao lado para mostrar a página, como o app Claude desktop e o app do Codex podem ter, a página abre no navegador do sistema, e no setup você a recarrega a cada passo. Se ela não abrir, o setup segue pelo chat.

Para mudar o time na hora (um modelo, uma regra, uma lente nova), use `/build-with-team update <o que mudar>`.

Todo time tem três agents (spec-writer, revisor de código e revisor de testes). As lentes (segurança, UX, dados, concorrência e outras) só entram quando o projeto pede, no setup ou depois. Um projeto cujo app roda na sua máquina também pode ganhar o agent de aceite, que usa a feature pronta como uma pessoa usaria e confere cada critério. Ele precisa de um app que ligue sem rede de fora, de uma conta de teste nos seeds (ou de nenhum login) e, para conferir na tela, de um servidor MCP de navegador com navegador próprio, como o chrome-devtools; sem ele, só confere o que um comando mostra.

**O time cresce com o projeto.** O laço pega o erro numa feature. A retro muda o time, e o mesmo tipo de erro passa a ser pego em todas as features seguintes. Dois casos de uso real:

- **O projeto ganhou uma arquitetura nova.** A retro notou que as revisões deixavam passar as regras dessa arquitetura e propôs um agent novo só para conhecê-las. Dali em diante, toda mudança que tocava nela passou por ele.
- **As telas passaram a vir de protótipos.** A retro propôs um agent que compara cada tela construída com o protótipo dela, e a tela que fugia do desenho parou de passar.

Ninguém precisou pensar nesses agents. A retro achou os dois no que já tinha acontecido, mostrou a evidência e esperou o sim.

**Use bem:** rode `/build-with-team retro` a cada poucas features. Um time que nunca roda a retro continua sendo o time do primeiro dia.

Os detalhes estão em [COMO-FUNCIONA.md](COMO-FUNCIONA.md).

## Credits

The idea came from the [software factory by zazencodes](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code), in a smaller version: no approver agent, no automatic merge and no server.

## License

[MIT](LICENSE). Third-party libraries bundled in the team view are listed in [THIRD_PARTY_NOTICES.md](skills/build-with-team/references/vendor/THIRD_PARTY_NOTICES.md).
