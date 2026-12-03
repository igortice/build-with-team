---
name: build-with-team-show
description: Mostra o time de agents do build-with-team deste projeto num HTML vivo, aberto no painel ao lado (ou no navegador), com o fluxo de ponta a ponta e tudo de cada agent num clique. Use quando o usuário pedir para ver o time ("mostra o time", "show"). Portuguese-language skill that opens a live visual of the agent team, with the flow and a feature simulation.
---

# Build with team: show

Abre no painel ao lado, como o setup, o update e a retro, o visual do time: o fluxo do laço, cada agent clicável com tudo dele e uma simulação de uma feature passando pelo time. O visual é fixo e moderno. Muda só o dado de cada projeto, que fica em `TIME/team.json`.

**Instalação completa:** as cinco skills do build-with-team funcionam juntas, instaladas lado a lado. Antes de qualquer outro passo, confira se existem os arquivos `../build-with-team/SKILL.md`, `../build-with-team-setup/SKILL.md`, `../build-with-team-update/SKILL.md`, `../build-with-team-retro/SKILL.md`, contados a partir da pasta desta skill. Se faltar algum, pare e diga ao usuário que falta instalar o conjunto, com o comando `npx skills add igortice/build-with-team`, escolhendo as cinco.

**Idioma:** fale com o usuário e escreva o `team.json` em português do Brasil.

**Gravar:** o show só lê o time e grava os 2 arquivos do visual, `TIME/team.json` e `TIME/team.html`, que ficam fora do git pelo exclude do time. Ele não mexe em nenhum outro arquivo.

## 1. Achar o time

Ache o time como em "Achar o time", no [procedimento comum](../build-with-team-setup/references/comum.md). Sem time, diga para rodar `/build-with-team-setup` (no Codex, `$build-with-team-setup`) e pare. Com time no formato antigo (veja "Achar o time", no comum), diga que o `/build-with-team-update` (no Codex, `$build-with-team-update`) migra o time e pare, sem escrever o `team.json`.

Pronto quando: você sabe onde está o `TIME`.

## 2. Pôr os dados em dia

Se o `TIME/team.json` não existe, ou é mais velho que o `team.md` ou algum arquivo de papel, escreva-o de novo a partir desses arquivos, no formato de [dados.md](references/dados.md).
- "O que faz" e "cuida de" saem da seção "Em poucas palavras" de cada papel.
- Num papel sem essa seção, que é o time no molde v2, use o Papel e o Foco, e diga ao usuário que o `/build-with-team-update` (no Codex, `$build-with-team-update`) põe o time em dia.

Pronto quando: o `team.json` está mais novo que o `team.md` e que os papéis. O `montar.mjs` confere isso, e também se o `team.json` tem um agent por arquivo de papel, e para com a lista do que não bate.

## 3. Montar e abrir

1. Rode `node <pasta desta skill>/scripts/montar.mjs <TIME>`. Ele valida os dados, junta o visualizador fixo, a biblioteca e os dados, e grava o `TIME/team.html`.
   - Se ele parar com erro no `team.json`, corrija-o pelo que a mensagem lista e rode de novo.
   - Se ele parar porque um agent do Claude ou do Codex não traz o papel de hoje, o show não mexe nos agents: diga isso ao usuário e peça o `/build-with-team-update` (no Codex, `$build-with-team-update`), que os refaz.
   - Sem o Node, diga ao usuário que o show precisa dele e pare.
2. Abra o `team.html` no navegador da própria ferramenta: no Claude desktop, abra `file://<caminho absoluto do TIME>/team.html` no painel de navegador; no Codex app, no navegador dele. O arquivo tem uns 225 KB, abaixo do limite do painel.
   - Use `open` (macOS) ou `xdg-open` (Linux) quando a ferramenta não tiver navegador, ou quando o `TIME` estiver fora da pasta desta sessão, como numa worktree, em que o time fica na worktree principal. O painel só roda a página dentro dessa pasta.
3. Diga ao usuário, em 2 ou 3 linhas, onde o show abriu, o caminho do arquivo e o que ele pode fazer ali: clicar num agent, arrastar, dar zoom e simular uma feature.

Pronto quando: o `team.html` abriu no painel ou no navegador, e o usuário sabe o caminho.
