---
name: build-with-team-setup
description: Cria o time de agents do build-with-team neste projeto. Use quando o usuário pedir para configurar ou montar o time. Para ver um time que já existe, use o build-with-team-show. Portuguese-language skill for the interactive, visual setup of the agent team for this project.
---

# Build with team: setup

Monta no projeto, junto com o usuário, o time que o `/build-with-team` usa. O setup analisa o projeto e propõe o fluxo. Depois o usuário escolhe passo a passo, e o fluxo é redesenhado a cada escolha. No fim vem um rascunho completo, que o usuário ainda pode ajustar, e só então o setup escreve. O agent de verdade é o arquivo `.agents/team/<papel>.md`, escrito a partir do [molde dos papéis](references/papeis.md) e adaptado a este projeto.

Antes de começar, leia o [procedimento comum](references/comum.md). Ele diz como perguntar, mostrar o fluxo, montar o rascunho final, gravar e mostrar o time.

**Instalação completa:** as cinco skills do build-with-team funcionam juntas, instaladas lado a lado. Antes de qualquer outro passo, confira se existem os arquivos `../build-with-team/SKILL.md`, `../build-with-team-show/SKILL.md`, `../build-with-team-update/SKILL.md`, `../build-with-team-retro/SKILL.md`, contados a partir da pasta desta skill. Se faltar algum, pare e diga ao usuário que falta instalar o conjunto, com o comando `npx skills add igortice/build-with-team`, escolhendo as cinco.

**Idioma:** fale com o usuário e escreva todos os arquivos em português do Brasil, do começo ao fim, mesmo que o projeto, as ferramentas ou os textos do app estejam em inglês.

**Gravar:** nada é gravado no projeto antes do "Aprovo" do rascunho final. Até lá, toda mudança vai só para o rascunho. As únicas exceções são o `team.json` e o `team.html` que o show grava, e a página do setup, fora do git (veja "A página do setup").

## Escolher o modo

Ache o time como em "Achar o time", do comum.

- **O usuário pediu para ver o time** (`ver`, "mostra o time"): no Claude, chame a skill `build-with-team-show`. No Codex, diga para rodar `$build-with-team-show`. Num time no formato antigo, diga antes que o update faz a migração. Sem time, diga isso e pergunte se o time é criado agora (Criar).
- **Não há time:** Criar.
- **Há time no formato antigo, ou o usuário pediu uma mudança**, no pedido da skill ou na conversa (por exemplo, "o revisor-testes deve usar a skill X"): no Claude, chame a skill `build-with-team-update`, com o pedido se houver. No Codex, diga para rodar `$build-with-team-update <pedido>`.
- **Há time:** no Claude, chame a skill `build-with-team-show`; no Codex, diga para rodar `$build-with-team-show`. Se algum papel tiver a base com versão menor que a do [molde](references/papeis.md), ou algum adaptador tiver modelo, esforço ou `mcp` diferente do `team.md`, diga isso. Diga também se algum adaptador não traz o papel de hoje, ou se a base de algum papel do molde atual não está inteira, o que o `montar.mjs <TIME> --conferir` aponta (dos adaptadores, ele confere só o prompt; o modelo, o esforço e o `mcp`, confira você). Depois diga como mudar o time:
  - `/build-with-team-update <o que mudar>`, para uma mudança que o usuário já sabe qual é;
  - `/build-with-team-update` sem pedido, para pôr o time em dia com os moldes e refazer os adaptadores depois de uma edição à mão;
  - `/build-with-team-retro`, para o time aprender com as últimas features;
  - no Codex, os mesmos nomes com `$`.

## A página do setup

No Criar, o visual não vai para o chat: vai para uma página, aberta no navegador da própria ferramenta, com a tela dividida. A página ganha um bloco por passo, e os passos anteriores ficam acima, com a resposta do usuário. Ela é montada pelo [passo.mjs](scripts/passo.mjs), a partir de um rascunho que você vai preenchendo.

- **Onde fica:** em `<git-dir>/build-with-team/` (`git rev-parse --absolute-git-dir`), dentro da pasta do projeto e fora do git. Numa worktree, o `git-dir` fica na worktree principal, fora da pasta da sessão, e o painel não rodaria a página: ela fica então em `<worktree>/.build-with-team/`, que o script põe no exclude local. O script escolhe sozinho; o caminho aparece na saída dele. Lá estão o `rascunho.json`, que você escreve, e o `setup.html` e o `historico.json`, que o script escreve. Quando a abertura é de outra skill, o script guarda o histórico da página anterior, como `historico-setup.json`, e a página anterior fica como estava.
- **O rascunho:** o `team.json` do time, no formato de [dados.md](../build-with-team-show/references/dados.md), preenchido aos poucos, mais cinco campos do setup:
  - `entendi`: `{"stack", "valida", "critico"}`, uma linha cada, do 2a;
  - `fora`: as lentes deixadas de fora, uma frase cada, com o nome e o motivo, como `"dados: há só uma migration"`, do 2c;
  - `perguntar_base`: `true` quando o passo 1 não resolveu a base;
  - `atalho`: `{"lentes": true|false}` quando o usuário aceitou tudo como recomendado no 2c (veja "Com o atalho", no passo 3);
  - `negocio`: `{"produto", "regras", "fora_do_escopo"}`, do 2b, no formato do [molde do negócio](references/negocio.md).

  Antes de cada passo, o rascunho tem de ter o que aquele passo mostra:
  - na proposta, o `id`, o `tipo` e o `titulo` de cada agent proposto, e a `proposta`, a frase do 2c que explica a caixa;
  - nas escolhas, as `ferramentas` e as sugestões de cada uma, já como a opção recomendada (os `modelos`, o `builder`);
  - no rascunho final, tudo.

  Uma lente recusada sai do rascunho, e o aceite recusado também. O aceite proposto é o último item de `agents`, com `id` e `tipo` iguais a `aceite`; no rascunho final ele traz o `como`, os itens do Como usar em palavras. Se faltar algo, o script diz o quê e não muda o histórico.
- **A cada passo:**
  1. atualize o rascunho;
  2. grave o que o usuário respondeu ao passo anterior, como texto, em `resposta.txt`, na mesma pasta do rascunho. Nunca ponha a resposta na linha de comando: no shell, um trecho entre crases ou um `$(...)` dela seria executado. Sem resposta, como na abertura, não grave o arquivo;
  3. rode, na raiz do projeto, `node <pasta desta skill>/scripts/passo.mjs <passo>`. O script leva a resposta para o histórico e apaga o `resposta.txt`;
  4. recarregue a página: no Claude desktop, abra de novo no painel de navegador o `file://` do caminho que o script imprimiu (num repositório comum, `<git-dir absoluto>/build-with-team/setup.html`); no Codex app, no navegador dele. Se o navegador da ferramenta recusar o `file://` (o do Codex pode aceitar só `http` e `https`), siga "Sem navegador na ferramenta", abaixo.

  Os passos são:
  - `abertura` (0), que zera o histórico;
  - `ler` (1), antes de explorar, com a resposta do cartão "Está vendo o painel ao lado…?" (como "Sim, começar"), que aparece no bloco da abertura. A do primeiro cartão das boas-vindas não vai para a página, porque vem antes da abertura. O painel mostra que o setup está só lendo;
  - `entendi` (2a), `negocio` (2b) e `proposta` (2c);
  - no passo 3, um por escolha: `ferramentas`, `lentes`, `modelos`, `builder`, `validar`, `parar`, `base` (só com `perguntar_base`) e `allowlist` (só no Claude). Com o atalho, só os que continuam perguntados: `lentes` (só com `atalho.lentes`), `base` (só com `perguntar_base`) e `allowlist` (só no Claude);
  - `rascunho` (5), de novo a cada ajuste, com a resposta;
  - `gravado` (6);
  - `ensaio` (7), opcional: o placar do ensaio do time, e de novo com a decisão dos ajustes.

  `refazer` redesenha o passo atual depois de uma correção no rascunho, e não leva resposta. Se o script avisar que a página passou de ~300 KB, o painel pode não abri-la: abra-a com `open`/`xdg-open` e diga isso ao usuário.
- **No chat:** a pergunta continua num cartão. Antes dele, uma linha só diz o que mudou na página, como "No painel ao lado: as lentes que você escolheu ficaram no fluxo". A pergunta cita a página pelo nome do cartão, como "É o cartão amarelo Validar, no painel". Não desenhe o fluxo nem os cartões no chat.
- **Sem navegador na ferramenta:** abra a página uma vez com `open` (macOS) ou `xdg-open` (Linux) e peça ao usuário para recarregá-la a cada passo.
- **Sem o Node:** mostre no chat, como em "Mostrar o fluxo", do comum.
- **Ao gravar:** o `TIME/negocio.md` sai do campo `negocio`, pelo [molde do negócio](references/negocio.md). O `TIME/team.json` é o rascunho final sem `entendi`, `fora`, `perguntar_base`, `atalho`, `negocio` e o `proposta` de cada agent.
- **No fim:** o passo `gravado` acrescenta, logo depois do Gravado, o item "Ver o time no show". O botão dele abre o show do time ali mesmo, num quadro na página. Por isso, com a página, não abra o `team.html` com `open`. O ensaio, se houver, vem depois desse item.

## Criar

Numa worktree, o Criar grava o time na worktree principal, para ele não sumir com a worktree. Avise que a worktree atual vai precisar de uma cópia dos adaptadores, como o laço oferece.

### 0. Boas-vindas e abertura

**Primeiro, só no chat, antes de abrir qualquer coisa,** explique como vai ser, pensando em quem nunca usou o setup:
- um desenho pequeno, em texto, com o chat de um lado ("você responde aqui, cada pergunta") e o painel do outro ("o time se forma, passo a passo"). Sem navegador na ferramenta, o outro lado é "uma página no seu navegador";
- uma linha com o tamanho: 5 etapas e cerca de 12 perguntas, ou cerca de 7 aceitando o time recomendado;
- uma linha de garantia: nada é gravado antes do "Aprovo", e dá para parar a qualquer momento.

Pergunte num cartão:
- "Abrir o painel e começar (Recomendado)", dizendo por que recomenda começar (por exemplo, "o projeto ainda não tem time") e que as respostas continuam no chat;
- "Fazer tudo só no chat": o fluxo e os cartões vêm em texto, como em "Mostrar o fluxo", do comum;
- "Não agora": pare sem ler nem gravar nada.

**Com o sim,** grave o rascunho, rode o passo `abertura` e abra a página (veja "A página do setup"). No topo, ela diz como funciona e mostra as etapas. Pergunte num cartão: "Está vendo o painel ao lado, com 'Como funciona' e as 5 etapas?":
- "Sim, começar (Recomendado)";
- "Não abriu": tente o `open`/`xdg-open`. Se também não abrir, siga só no chat.

As etapas, as mesmas da página:
1. **Ler o projeto** (passo 1): stack, testes e riscos, só lendo.
2. **Propor o time** (passo 2): o que entendi, o negócio e o desenho do time proposto.
3. **Você escolhe** (passo 3): ferramentas, lentes, modelos, builder, validação, o que sempre para e a allowlist, uma por vez, ou tudo como recomendado, e então só o que pede o seu ok continua perguntado.
4. **Rascunho final** (passos 4 e 5): o time inteiro, para você aprovar ou ajustar.
5. **Gravar** (passos 6 a 8): só depois do seu "Aprovo", em `.agents/team/` e nos agents, fora do git. Depois, o ensaio do time, opcional.

Só no chat (por escolha, sem o Node ou porque a página não abriu), mostre estas etapas como em "Abertura", do comum, e siga para a etapa 1 sem perguntar de novo se começa: a pessoa já respondeu nas boas-vindas.

Pronto quando: o usuário disse que está vendo o painel e escolheu "Sim, começar", ou escolheu fazer tudo só no chat. Com "Não agora", pare.

### 1. Explorar, só lendo

Com a página, rode antes o passo `ler` e recarregue o painel.

Levante cada item com a evidência (o caminho):
- **Projeto e papéis do núcleo:** tudo o que pede "Insumo de cada papel", do comum.
- **Validação:** os comandos reais nos manifestos (`package.json`, `pyproject.toml`, `Makefile`), separando os offline dos que usam rede ou custo.
- **Base:** `git symbolic-ref --short refs/remotes/origin/HEAD`, sem o `origin/`. Confirme com `git rev-parse --verify`. Se não houver `origin/HEAD`, deixe a base para o passo 3, recomendando a branch padrão que existir (`main` ou `master`).
- **Lentes:** os sinais de cada lente do [catálogo](references/lentes.md), e os riscos do projeto que nenhuma delas cobre.
- **Aceite**, que é opcional: o item aceite de "Insumo de cada papel", do comum. Sem um jeito de ligar o app offline, anote isso e não o proponha.
- **O negócio:** o que o produto é e para quem, as regras de negócio que já estão escritas e o que fica fora do escopo, no `README`, num `PRODUCT.md`, em `docs/`, nos ADRs e no `AGENTS.md`, com o caminho de cada uma. Regra de código (como "dinheiro em centavos") não conta: ela é do `AGENTS.md`.
- **O que já existe:**
  - os agents em `.claude/agents/` e `.codex/agents/`;
  - as skills em `.claude/skills/` e `.agents/skills/`, com o caminho real de cada `SKILL.md`;
  - os servidores MCP configurados: `.mcp.json`, os MCPs do usuário no Claude e o `mcp_servers` do Codex.

  Anote se `.claude/agents/` existe agora (veja "Reinício", no comum).

Pronto quando:
- você tem a validação e a base, ou sabe que vai perguntar a base;
- tem pelo menos 2 fatos com caminho para cada papel do núcleo. Se um papel não tiver insumo no projeto, como um repo sem testes, anote o que foi procurado;
- tem as lentes candidatas, com evidência;
- sabe se o projeto tem como o aceite usar o app, com o caminho de cada item, ou anotou que não tem.

### 2. Mostrar a análise e propor o time

Em três partes, cada uma com o seu cartão.

**2a. O que entendi.** Mostre, em até 3 linhas, o que você entendeu do projeto: stack, como valida e o que é crítico. Pergunte num cartão: "O que não pode quebrar neste projeto, ou o que mais te preocupa quando ele muda?". Aceita várias respostas: as opções são as áreas críticas que você achou (até 4), com "(Recomendado)" nas que a exploração mostrou como mais críticas, e o usuário pode escrever outra. Use a resposta no foco e nas regras dos papéis.

**2b. O negócio.** É o que o spec-writer vai usar para avisar quando um pedido foge do negócio (veja o [molde do negócio](references/negocio.md)). Com a página, rode antes o passo `negocio` com o que a exploração achou, já como as opções recomendadas, e atualize-o a cada resposta. Pergunte num cartão, com uma pergunta por item:
- "O que é o produto e para quem?": a frase que a exploração montou (Recomendado), com a fonte, e "Vou escrever";
- "Quais regras de negócio nunca podem ser quebradas?": várias respostas, com as regras que os docs trazem (cada uma com o caminho) e as que a resposta do 2a sugere. Diga que o usuário pode escrever outras, e que "Nenhuma por enquanto" vale, como opção: a retro propõe depois. Cada pergunta leva até 3 regras candidatas mais essa opção; as outras vão numa segunda pergunta, no mesmo cartão;
- "O que fica fora do escopo do produto?": várias respostas, com o que os docs dizem, "Nada a declarar" e "Vou escrever".

Só entra no `negocio` o que o usuário confirmou. Uma regra de código, como "dinheiro em centavos", não é do negócio: ela já está no `AGENTS.md` e nas regras dos revisores.

**2c. A proposta de time.** A proposta é o desenho, e só ele. Abra com a linha "Proposta de time: o desenho abaixo." e desenhe o fluxo proposto (veja "Mostrar o fluxo", no comum). Logo abaixo do desenho, explique as caixas, com os mesmos nomes do desenho. Com a página, cada explicação vai no campo `proposta` do agent, e a página mostra um cartão por caixa; no chat, fica só a linha do que mudou. Só no chat, a explicação vai numa lista:
- **Núcleo:** spec-writer, código e testes, cada um com o foco que terá neste projeto, em uma frase que já usa a resposta do 2a.
- **Lentes propostas** (as caixas com "?"): a evidência de cada uma e que o usuário decide cada uma no próximo passo. Proponha o mínimo que o projeto pede.
- **Aceite proposto** (a caixa "Aceite?", depois do "Todos PASS?"), só quando a exploração achou como ligar e usar o app: de onde tirou cada item e que o usuário decide no próximo passo. Diga numa linha o que ele acrescenta, que é alguém usando a feature pronta antes do resumo, e o que custa, que é uma etapa a mais em toda feature.
- **Fora do desenho:** as lentes que você considerou e deixou de fora, com o motivo, e o aceite, quando o projeto não tem como ligar o app offline. Na dúvida, a lente fica de fora e pode entrar depois, pelo update ou pela retro.

Pergunte num cartão: "O desenho acima serve de ponto de partida para o time?":
- "Aceitar tudo como recomendado (Recomendado)", dizendo na descrição que o time fica como no desenho, com a opção recomendada de cada escolha do passo 3, que só o que pede o ok dele ainda será perguntado (o que estiver neste projeto entre o aceite, as ferramentas de leitura de uma lente, a base e a allowlist), e que tudo aparece no rascunho final para ajustar antes do "Aprovo";
- "Escolher um a um", dizendo que as lentes e o aceite com "?" e as outras escolhas serão decididos um a um no próximo passo;
- "Ajustar".

Pronto quando: o usuário respondeu ao 2a e ao 2b e aprovou o desenho do 2c, ajustado se ele pediu.

### 3. Escolher passo a passo

Siga esta ordem:
1. **Ferramentas:** Claude, Codex ou as duas. Pergunte sempre, mesmo que só uma esteja em uso, salvo com o atalho (abaixo).
2. **Lentes:** quais entram, com o `quando` de cada uma. Se uma lente se beneficia de um MCP (por exemplo, o `validate_workflow` do n8n), pergunte quais ferramentas de leitura dele ela recebe. Na mesma escolha, depois das lentes, vem o aceite, se foi proposto: siga "Aceite que entra", do comum, com "Não agora" como opção. Recusado, ele sai do rascunho e pode entrar depois, pelo update.
3. **Modelo e esforço** de cada papel, de cada lente e do aceite, por ferramenta, como em "Modelos e esforços", do comum. Ofereça como primeira opção "Aceitar todas as recomendações (Recomendado)".
4. **Builder:** o modelo e o esforço da sessão, por ferramenta, como em "Modelos e esforços", do comum, e se eles são exigidos (com `exigido: true`, o laço para e pede a troca quando a sessão não bate).
5. **Validar:** só os comandos offline. Se o projeto não tiver nenhum, anote `validar: []` no rascunho.
   - **Dois níveis, quando a suíte inteira é lenta:** se a exploração achou um comando rápido (os passos rápidos e só os testes que a mudança tocou) e outro com a suíte inteira, proponha o rápido no `validar`, que roda a cada rodada, e a suíte inteira no `validar-final`, que roda na linha de base e no fim, depois que todos os revisores aprovam, antes do aceite e do resumo. Com um comando só, ou com uma suíte que já é rápida, fica só o `validar`, e o `validar-final` sai do rascunho.
6. **Sempre parar:** o que o builder pergunta antes de mexer. Sugira credenciais, migrations, dependência nova, CI/deploy e apagar, pular ou enfraquecer teste, lint ou comando de validar (ou de validar-final) sem a spec pedir, além do que a exploração achou de sensível.
7. **Base:** só se o passo 1 não a resolveu.
8. **Allowlist** (opcional, só no Claude): veja [adaptadores.md](references/adaptadores.md).

Uma escolha que não acontece (como a base já resolvida) não conta no "escolha N de M".

**Com o atalho** (o usuário escolheu "Aceitar tudo como recomendado" no 2c): grave no rascunho, em cada escolha, a opção que você recomendaria nela: a ferramenta desta sessão, as lentes do desenho, os modelos e o builder da tabela (sem exigir), a validação proposta (em dois níveis, quando couber) e o "sempre parar" sugerido. Continua perguntado só o que pede o ok do usuário, porque dá acesso ou muda o que roda: no passo `lentes`, o aceite, se foi proposto, e as ferramentas de leitura de uma lente que se beneficia de um MCP; a base, se o passo 1 não a resolveu; e a allowlist, só no Claude. Grave também `atalho: {"lentes": true}` quando o passo `lentes` tem algo a perguntar, ou `{"lentes": false}`, e não mude esse valor depois, nem com o aceite recusado: é ele que mantém a numeração das escolhas. Depois, siga para o rascunho final: ali o usuário vê tudo, inclusive a outra ferramenta, e ajusta o que quiser antes do "Aprovo".

Em cada escolha, siga "A cada passo", do comum.

Pronto quando: todas as escolhas foram feitas e o desenho mostra a última.

### 4. Redigir os papéis, ainda sem gravar

Para cada papel do núcleo, cada lente e o aceite, se entrou, monte o conteúdo de `.agents/team/<papel>.md` no formato do [molde](references/papeis.md). O papel de uma lente se chama `lente-<nome>`; o do aceite, `aceite`, e leva a seção Como usar combinada no passo 3.
- **Base:** copiada do molde, com as seções Limites e Responda inteiras.
- **Em poucas palavras:** o que o agent faz, numa frase, e de 2 a 4 itens do que ele cuida, em palavras do negócio, como na legenda do desenho do passo 2.
- **Foco deste projeto:** a frase combinada no passo 2.
- **Regras deste projeto:** até 5 regras, tiradas dos fatos do passo 1 e da resposta do 2a (o que não pode quebrar), cada uma com evidência e sem repetir a base do papel (veja o [molde](references/papeis.md)). As regras do negócio ficam só no `negocio.md`: não as copie para os papéis. Aponte para a seção do `AGENTS.md`, sem copiá-la.
- **Skills:** as skills do projeto ou do usuário que o papel deve usar, com quando usar cada uma e o caminho real do `SKILL.md`, como em "Skill nova num papel", do comum.

Pronto quando: cada papel tem foco e pelo menos 2 regras com evidência (no aceite, pelo menos 1, e o Como usar preenchido). "Nenhuma" só vale quando o projeto não tem insumo para o papel, e o papel diz o que foi procurado.

### 5. Rascunho final

Siga "Rascunho final", do comum.

Pronto quando: o usuário escolheu "Aprovo" depois de ver a última versão do fluxo completo e dos cartões.

### 6. Gravar

Siga "Gravar e checar", do comum. Com a página, rode o passo `gravado` depois das checagens.

Pronto quando: todas as checagens de "Gravar e checar" passam.

### 7. Ensaiar o time (opcional, numa mensagem nova)

O ensaio roda cada revisor e cada lente (o aceite fica de fora) contra uma mudança que fere as regras deles, numa worktree temporária, e mostra um placar com os ajustes propostos. Não o rode no turno em que o time foi gravado: o Claude só relê os agents numa mensagem digitada (veja o passo 1 de "Ensaio do time", do comum). No Encerrar, ofereça-o numa linha, com o custo:
- se `.claude/agents/` já existia, basta digitar `ensaio` numa mensagem nova;
- se ele foi criado agora, ou no Codex, o pedido é depois do reinício: `/build-with-team-update ensaio` (no Codex, `$build-with-team-update ensaio`).

Quando o usuário digitar `ensaio` nesta sessão, siga "Ensaio do time", do comum, com a página do setup.

No time que tem aceite, ofereça também, na mesma linha do Encerrar, a prova dele: uma chamada, que mostra se ele liga o app, entra e vê uma tela, pedida do mesmo jeito, com `prova do aceite` no lugar de `ensaio`. Quando o usuário a pedir nesta sessão, siga "Prova do aceite", do comum.

Pronto quando: o usuário sabe como pedir o ensaio, ou o ensaio terminou como diz o comum.

### 8. Encerrar

- Diga o que foi gravado e onde. Ofereça o ensaio numa linha, como no passo 7, e, no time com aceite, a prova dele. Com a página, diga numa linha que o show do time está no painel, logo depois do Gravado, no botão "Abrir o show"; só no chat, que o `.agents/team/team.html` abriu no navegador, com o caminho. Para abrir o show de novo depois, há o `/build-with-team-show` (no Codex, `$build-with-team-show`). Não mostre de novo o time que o usuário acabou de aprovar no rascunho final.
- Siga "Reinício", do comum.
- Explique o uso:
  - `/build-with-team <feature>` roda o laço;
  - `/build-with-team-update <o que mudar>` muda o time;
  - `/build-with-team-retro` faz o time aprender com as últimas features;
  - no Codex, os mesmos nomes com `$`.

Pronto quando: o usuário sabe o que foi gravado, se precisa reiniciar e como usar.
