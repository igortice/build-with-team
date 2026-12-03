# Adaptadores

O agent de verdade é o arquivo `.agents/team/<papel>.md`, que é a fonte e o que a pessoa edita. Os adaptadores são o agent em cada ferramenta: o modelo, o esforço e as ferramentas permitidas, e, como prompt, **uma cópia do arquivo do papel**. As duas documentações pedem assim: o papel fica no prompt do agent (no Claude, o corpo vira o system prompt; no Codex, o `developer_instructions`), e a chamada do laço leva só a tarefa. O builder não reescreve o papel a cada rodada, e o revisor não precisa ir buscar instruções num arquivo, que o modo automático do Claude pode barrar.

O modelo e o esforço vêm do `team.md`. **Gere os adaptadores de um papel de novo sempre que o arquivo dele mudar**, ou quando o modelo, o esforço, o nome ou o `mcp` mudarem. O `montar.mjs` confere se o corpo de cada adaptador é o arquivo do papel de hoje e para com a lista do que não bate.

**Nomes:** no Codex, todo hífen vira underscore.

| Papel | Claude | Codex |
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

- **Lista fechada:** o campo `tools` traz só o que o papel precisa, sem `Edit`, `Write` e `Agent`: o revisor não edita pelas ferramentas de edição nem chama outro agent. O `Bash` fica, para rodar os testes e o git, e ele pode escrever: quem pega isso é a foto do laço, antes e depois de cada rodada. O `Skill` entra para o agent usar as skills listadas no papel.
- **`maxTurns`:** um teto contra uma revisão sem fim. Ao bater nele, a resposta volta parcial, e o laço a trata como "sem veredito" e chama o agent de novo: a revisão é paga duas vezes. Por isso o número é o mesmo que os Limites comuns do [molde](papeis.md) dizem ao agent, e os dois mudam juntos.
- **`skills`:** só quando o papel usa uma skill em toda revisão, sem condição. Ponha-a em `skills: [<nome>]`, que carrega a skill inteira no início. As que dependem do caso ficam para o `Skill`, sob demanda.
- **MCP:** um MCP só entra quando a lente tem `mcp` no `team.md`, e só as ferramentas listadas ali, acrescentadas ao `tools` pelo nome. Exemplo: `tools: Read, Grep, Glob, Bash, Skill, mcp__<servidor-n8n>__validate_workflow`. Numa lente, nunca libere ferramentas MCP que criam, alteram ou apagam algo.
- **Aceite:** as mesmas ferramentas, mais as do `mcp` do bloco `aceite` do `team.md`. Nele, e só nele, elas podem ser as que usam a tela (abrir a página, clicar, digitar, capturar), porque usar o app é o trabalho dele. Liste as ferramentas pelo nome, e não com `*`: abrir a página, ler a tela, clicar, digitar, esperar e capturar. Exemplo: `tools: Read, Grep, Glob, Bash, Skill, mcp__chrome-devtools__new_page, mcp__chrome-devtools__navigate_page, mcp__chrome-devtools__take_snapshot, mcp__chrome-devtools__click, mcp__chrome-devtools__fill, mcp__chrome-devtools__press_key, mcp__chrome-devtools__wait_for, mcp__chrome-devtools__take_screenshot`. Ficam de fora as que rodam script na página ou enviam arquivo do disco, salvo com o ok do usuário para um critério que precise.
  - **O navegador é só dele:** o servidor tem de abrir um navegador próprio, com perfil limpo. Nunca o Claude in Chrome (`mcp__claude-in-chrome__*`), que usa o Chrome da pessoa, com as contas dela, nem um servidor configurado para se ligar a um navegador já aberto (no chrome-devtools, `--autoConnect` ou `--browserUrl`).
  - **Um por sessão:** um servidor que guarda o perfil numa pasta fixa atende uma sessão por vez. Com duas sessões rodando o laço na mesma máquina, a segunda não abre a página, e o aceite dela responde `NÃO USEI`. No chrome-devtools esse é o padrão: a pasta é `~/.cache/chrome-devtools-mcp/chrome-profile`, e o erro é "The browser is already running for …". Com `--isolated` nos argumentos do servidor, cada sessão abre um perfil temporário, que some quando o navegador fecha. A configuração do servidor é do usuário: mostre o que mudar e onde, e não mude por conta própria. No Claude, ela pode ficar em três lugares: na configuração do usuário, e vale para todos os projetos; no escopo local do Claude, que vale só neste projeto e não cria arquivo no repositório; ou no `.mcp.json` deste projeto, que vale para quem clonar e é um arquivo a commitar (sem commit, a conferência da árvore no passo 1 do laço para em toda feature). A entrada mais específica com o mesmo nome substitui inteira a outra, sem juntar os argumentos, então leva o comando e todos eles. A mudança vale depois de reiniciar a sessão.
  - **Onde o time roda:** o navegador embutido do app desktop (`mcp__Claude_Browser__*`) não existe no terminal nem no `claude -p`. Escolha um que exista onde o laço roda.
  - Nunca um MCP que alcance algo fora do app deste projeto. Sem a ferramenta na sessão, o aceite responde `NÃO USEI`, e o critério fica com o usuário.
- **Fica de fora, de propósito:** o `memory` (o time aprende pela retro, com evidência e o ok do usuário, e não por uma memória que ninguém revisa) e o `isolation: worktree` (a worktree parte da branch padrão, e o revisor não veria a mudança do builder).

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

- **O papel entre `'''`:** é a string literal do TOML, em que nada é escapado. O arquivo do papel não pode ter `'''`.
- **Esforço:** só os que o modelo aceita. Um esforço que o modelo não tem faz o Codex falhar ao chamar o agent.
- **O Codex não aplica o `sandbox_mode` nem o `mcp_servers` do agent** desde a versão 0.149.0 (PR `openai/codex#39299`; a issue `#40130` segue aberta). O agent roda com a sandbox, as aprovações e os MCPs do builder, e herda as skills dele.
  - Por isso, no Codex, o revisor pode gravar arquivos e usar qualquer MCP do builder. A barreira é o papel, que proíbe, e a foto do laço, que pega o que mudou.
  - O `sandbox_mode` fica no arquivo, `read-only` nos revisores e `workspace-write` no revisor-testes (rodar testes grava caches) e no aceite (ligar o app grava caches e logs), para valer de novo se o Codex voltar a aplicá-lo. Nunca prometa ao usuário que o revisor do Codex só lê.
- **O laço chama o agent sem herdar a conversa** e espera todos com o `wait_agent` (veja "Chamar um papel", no `/build-with-team`). Sem `agents.max_concurrent_threads_per_session` na config, cabem 3 agents ao mesmo tempo, e um 4º pedido falha em vez de esperar: o laço chama os outros conforme os primeiros terminam.
- **Projeto confiável:** o Codex só carrega o `.codex/agents/` de um projeto marcado como confiável. Num projeto que a pessoa não marcou, os `team_*` não aparecem.

## Manter fora do git

1. Ache o exclude com `git rev-parse --git-path info/exclude`. Esse comando funciona também em worktree.
2. Confira com `git ls-files` se algum dos caminhos abaixo já é versionado. Se for, avise e não o exclua.
3. Acrescente ao exclude só as linhas que ainda não estão lá:

```text
.agents/team/
.claude/agents/team-*.md
.codex/agents/team_*.toml
```

Nunca exclua `.agents/`, `.claude/` ou `.codex/` inteiros, porque o projeto pode versionar outras coisas ali.

## Allowlist opcional: `.claude/settings.local.json`

Mescle em `permissions.allow`, sem apagar o que já existe:
- **Validação:** cada comando de `validar` e de `validar-final`, como `"Bash(make test *)"`, e o comando que roda um teste só, como `"Bash(uv run pytest *)"`.
- **Leituras de git:** `"Bash(git diff *)"`, `"Bash(git status *)"`, `"Bash(git log *)"`, `"Bash(git show *)"`, `"Bash(git ls-files *)"`, `"Bash(git merge-base *)"`, `"Bash(git rev-parse *)"`, `"Bash(git rev-list *)"`, `"Bash(git branch --show-current)"`, `"Bash(git hash-object *)"`, `"Bash(git cat-file blob *)"` e `"Bash(git cat-file -e *)"`. Use `git branch --show-current` exato, e não `git branch *`, porque esse padrão liberaria também o `git branch -D`.

- **Aceite**, no time que o tem: os comandos de ligar e de desligar da seção Como usar do papel, como `"Bash(make ligar)"`, e, no aceite que confere por comando, o comando do Onde, como `"Bash(node scripts/mostrar-tela.mjs *)"`. No comando do Onde, só com o caminho exato do script do projeto: um programa genérico sozinho, como `curl` ou `python`, liberaria rede ou qualquer código para todos os agents, e fica fora da allowlist.

Confira se o `.claude/settings.local.json` está ignorado pelo git. Se não estiver, inclua-o no exclude.
