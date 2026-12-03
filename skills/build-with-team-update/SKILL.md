---
name: build-with-team-update
description: Muda o time de agents do build-with-team neste projeto a pedido do usuário (modelo, esforço, regra, skill, lente, aceite, ferramenta, validação, regra do negócio) e deixa o time em dia com os moldes. Use quando o usuário pedir uma mudança no time, como "o revisor-codigo deve usar a skill X". Portuguese-language skill that changes the agent team on request and keeps it up to date.
argument-hint: "[o que mudar, ex.: o revisor-codigo deve usar a skill X; a regra do negócio Y mudou; ou ensaio; ou prova do aceite]"
---

# Build with team: update

Muda o time que já existe no projeto: aplica o que o usuário pede e confere se o time está em dia com os moldes. O update não reexplora o projeto inteiro; quem faz isso é a retro (`/build-with-team-retro`).

Antes de começar, leia o [procedimento comum](../build-with-team-setup/references/comum.md). Os moldes citados aqui ficam na mesma pasta dele.

**Instalação completa:** as cinco skills do build-with-team funcionam juntas, instaladas lado a lado. Antes de qualquer outro passo, confira se existem os arquivos `../build-with-team/SKILL.md`, `../build-with-team-setup/SKILL.md`, `../build-with-team-show/SKILL.md`, `../build-with-team-retro/SKILL.md`, contados a partir da pasta desta skill. Se faltar algum, pare e diga ao usuário que falta instalar o conjunto, com o comando `npx skills add igortice/build-with-team`, escolhendo as cinco.

**Idioma:** fale com o usuário e escreva todos os arquivos em português do Brasil, do começo ao fim, mesmo que o projeto, as ferramentas ou os textos do app estejam em inglês.

**Gravar:** nada é gravado no projeto antes do "Aprovo" do rascunho final. Até lá, toda mudança vai só para o rascunho.

O pedido do usuário é o texto que vem depois do nome da skill (no Claude, `$ARGUMENTS`), ou o que ele disse na conversa.

## A página do update

O update mostra o time numa página no painel ao lado, como o setup. O contrato é o mesmo de "A página do setup", no [SKILL.md do setup](../build-with-team-setup/SKILL.md):
- as boas-vindas antes de abrir qualquer coisa;
- uma linha só no chat por passo;
- os limites do painel;
- "só no chat" quando a pessoa escolher, ou sem o Node.

O script é o mesmo [passo.mjs](../build-with-team-setup/scripts/passo.mjs), com `--skill update` na abertura, e a página fica em `<git-dir>/build-with-team/update.html` (numa worktree, em `<worktree>/.build-with-team/`; veja "Onde fica", na página do setup).

- **O rascunho começa como cópia do `TIME/team.json`, em dia com os arquivos do time, mais o campo `negocio`, lido do `TIME/negocio.md`, se ele existir** (`{"produto", "regras", "fora_do_escopo"}`, como no [molde do negócio](../build-with-team-setup/references/negocio.md)). Assim o negócio de hoje também é a referência do "novo" e do "sai". Antes de copiá-lo, rode `node <pasta da skill build-with-team-show>/scripts/montar.mjs <TIME> --conferir`, que não grava nada: ele aponta um `team.json` mais velho que algum arquivo do time, ou com agents diferentes dos papéis, e os agents que não trazem o papel de hoje, como depois de uma edição à mão. Um `team.json` velho, escreva de novo a partir do `team.md` e dos papéis, como no passo 2 do show, e confira de novo. Os agents velhos entram no que está fora de dia, no passo 2, e são refeitos ao gravar. Esse é o "time de hoje": o script o guarda na abertura e marca tudo o que muda em relação a ele, com "novo · …" no que mudou, "novo" no que entrou e "sai", apagado, no que saiu. Num time sem `team.json`, monte o rascunho a partir do `team.md` e dos papéis, no formato de [dados.md](../build-with-team-show/references/dados.md).
- **O campo `conferir`** lista o que o passo 2 achou fora de dia, um item por cartão: `[{"titulo", "texto"}]`. Vazio, a página diz que o time está em dia.
- **Os passos:**
  - `abertura` (1), com `--skill update`;
  - `conferir` (2), antes de conferir, com a resposta do cartão "Está vendo o painel ao lado…?", quando ele foi feito;
  - `fora` (2), com o `conferir`;
  - `hoje` (3), com o que o passo 2 achou já aplicado ao rascunho;
  - `pedido` (3), uma vez por mudança, com a resposta que a pediu;
  - `negocio` (3), quando o negócio é criado ou muda, com o campo `negocio` já mudado;
  - `ensaio` (3), quando o pedido é ensaiar o time, ou depois do `gravado`, quando o usuário o pede numa mensagem nova;
  - `rascunho` (4), de novo a cada ajuste;
  - `gravado` (5), que acrescenta o item "Ver o time no show". Com a página, não abra o `team.html` com `open`.

  `refazer` redesenha o passo atual depois de uma correção no rascunho.

## 1. Achar o time e abrir

Ache o time como em "Achar o time", do comum. Sem time, diga para rodar `/build-with-team-setup` (no Codex, `$build-with-team-setup`) e pare.

Com a página, comece pelas boas-vindas, como no passo 0 do setup, mas com as 4 etapas daqui e sem prometer um número de perguntas, que depende do pedido. Depois, grave o rascunho (a cópia do `TIME/team.json` mais o `negocio`, como em "O rascunho começa…") e rode o passo `abertura`. Se, antes da abertura, a pasta da página já tinha uma página do build-with-team (`setup.html`, `update.html` ou `retro.html`), o painel já funcionou antes: pule o cartão "Está vendo o painel ao lado…?". Só no chat, siga "Abertura", do comum. As etapas:
1. **Conferir o time** (passo 2): se ele está em dia com os moldes, só lendo.
2. **Fazer o pedido** (passo 3): uma mudança por vez, com o desenho mostrando o efeito.
3. **Rascunho final** (passo 4): o time com o que muda marcado, para você aprovar ou ajustar.
4. **Gravar** (passo 5): só depois do seu "Aprovo".

Depois que o usuário escolher começar, leia o `team.md`, os papéis, o `negocio.md` e os adaptadores, e anote se `.claude/agents/` existe (veja "Reinício", no comum).

Pronto quando: o usuário escolheu começar e o time foi lido.

## 2. Conferir o time, sem gravar

Liste o que precisa mudar, sem explorar o projeto de novo:
- **Time antigo** (veja "Achar o time", no comum):
  - leve o conteúdo de cada `### <papel>` de `## Regras deste projeto` para o arquivo do papel: no núcleo, para Regras deste projeto; numa lente, para Checa;
  - leve o `foco` de cada lente para Foco deste projeto, e as `skills` (de papéis e de lentes) para a seção Skills, tirando essas chaves do frontmatter;
  - complete o frontmatter com `ferramentas` e `builder`;
  - reescreva o corpo do `team.md` pelo [molde](../build-with-team-setup/references/team.md);
  - o formato antigo não tem o Foco dos papéis do núcleo nem "O que o setup entendeu do projeto". Para esses campos, e só para eles, explore o que pede "Insumo de cada papel", do comum, e pergunte num cartão "O que não pode quebrar neste projeto, ou o que mais te preocupa quando ele muda?", com as áreas críticas que você achou como opções. Proponha o texto no rascunho.
- **O negócio:** num time sem o `negocio.md`, anote no `conferir` "O negócio não está escrito". No passo 3, proponha criá-lo, com as perguntas do 2b do setup: para isso, e só para isso, explore o item Negócio de "Insumo de cada papel", do comum, e use o "O que não pode quebrar" do `team.md` no lugar da resposta do 2a. A resposta vai para o campo `negocio` do rascunho, e o passo `negocio` da página a mostra. Pergunte antes "Escrever o negócio agora?", com "Sim (Recomendado)" e "Não agora". Com "Não agora", confirme num cartão só a frase do produto e grave o `negocio.md` com ela e "Nenhuma ainda.", para não perguntar de novo.
- **Base do papel:** atualize quando a versão marcada na primeira linha for menor que a do [molde dos papéis](../build-with-team-setup/references/papeis.md), ou quando o `montar.mjs --conferir` da abertura apontar que a base de um papel do molde atual não está inteira (aí, só a base volta a ser a do molde). Um papel sem marcador conta como versão 0. Nunca troque as partes do projeto sem ok, e numa lente isso inclui a seção Checa. Leia cada papel inteiro, um arquivo por vez: uma saída longa da ferramenta pode vir cortada, e o fim da saída não é o fim do arquivo. Antes de dizer que um papel está cortado, confira o fim dele e o número de linhas.
- **Em poucas palavras:** num papel sem essa seção (molde v2), proponha o texto a partir do Papel, do Foco e das Regras, para o usuário aprovar no rascunho final.
- **Adaptadores:** gere de novo quando faltarem, estiverem diferentes do `team.md` (modelo, esforço, nome ou o `mcp` em `tools`), forem de formato antigo (sem `Skill` em `tools`, ou com um prompt que só aponta para o arquivo do papel) ou não trouxerem o papel de hoje, o que o `montar.mjs --conferir` da abertura aponta.
- **"Sempre parar":** ao subir um papel de um molde menor que o v7, se o `team.md` não tem o item de apagar, pular ou enfraquecer teste do [molde](../build-with-team-setup/references/team.md), proponha acrescentá-lo. Ele só entra com o ok do usuário, no rascunho final. Depois disso, a falta dele é escolha do usuário.
- **Allowlist:** ao subir um papel de um molde menor que o v7, se o `.claude/settings.local.json` tem as leituras de git, mas não as regras de `git cat-file` de [adaptadores.md](../build-with-team-setup/references/adaptadores.md), proponha acrescentá-las. Elas só entram com o ok do usuário, no rascunho final.
- **Modelo e esforço:** ao subir um papel de um molde menor que o v8, compare o modelo e o esforço de cada agent com "Modelos e esforços", do comum. Compare o esforço e o modelo em separado. Esforço acima do da tabela, como um revisor em `xhigh`: proponha o da tabela. Modelo mais caro que o da tabela, como um revisor em `opus`: proponha o da tabela. Modelo mais barato que o da tabela, como a lente de segurança em `sonnet`: mostre a diferença e pergunte, sem recomendar a troca, porque subir pede um caso em que o papel deixou passar algo. Em todos, mostre o de hoje e o da tabela lado a lado, com o motivo da tabela. Só entra com o ok do usuário, no rascunho final. Se ele mantiver o de hoje, é escolha dele, e você não propõe de novo.
- **Regra que virou base:** ao subir a versão de um papel, compare cada regra das Regras deste projeto com a base nova (Papel, Lê, Checa, Limites e Responda), sempre com o ok do usuário no rascunho final e a do projeto e a da base lado a lado:
  - a regra que só repete uma da base: proponha tirá-la;
  - a que repete uma parte e traz algo deste projeto além dela: proponha cortar só o trecho repetido, mostrando o antes e o depois;
  - a que contradiz a base nova: mostre as duas e pergunte qual vale. Se ele escolher a do projeto, reescreva-a como exceção explícita, "Neste projeto, no lugar de <o item da base>: <o que fazer>", para o agent saber qual vale;
  - um papel pode ficar com menos de duas regras: a base cobre o resto.

  Numa lente, a Checa é do projeto, e não entra nessa comparação. Se o usuário mantiver uma regra, é escolha dele, e você não propõe de novo.
- **Comando do aceite:** ao subir o aceite de um molde menor que o v9, se ele confere por comando (o Tela do Como usar diz "não usa") e o `.claude/settings.local.json` tem a allowlist, mas não o comando do Onde, proponha acrescentá-lo, como em [adaptadores.md](../build-with-team-setup/references/adaptadores.md). Só entra com o ok do usuário, no rascunho final.
- **Texto do `team.md`:** se o parágrafo que começa com "Gerado pelo" for diferente do [molde](../build-with-team-setup/references/team.md), troque pelo do molde.
- **Ferramenta:** se a ferramenta desta sessão (Claude ou Codex) não está em `ferramentas`, ofereça acrescentá-la. Não ofereça de novo uma ferramenta que o usuário deixou de fora.
- **Evidências:** confira se os caminhos de evidência das regras, que vêm entre parênteses no fim de cada regra, ainda existem. Endereços da web, entradas do histórico citadas como "(historico.md, AAAA-MM-DD HH:MM)" e exemplos citados no texto da regra não contam. Uma regra cuja evidência sumiu vai para o rascunho como proposta de ajuste ou de saída.
- **Papel vazio, ou com "Nenhuma":** não invente regras. Diga que a retro reexplora o projeto e pode propor as regras desse papel.

Pronto quando: cada item foi conferido e o que precisa mudar está na lista.

## 3. Fazer o pedido

Mostre o time de hoje, como no "Rascunho final" do comum: o desenho e os cartões dos agents, com as mudanças do passo 2 marcadas como novas. O usuário pede a mudança pelo que vê ali, então tudo o que o cartão de pergunta oferece mudar tem de estar visível nos cartões.

Se não houver pedido:
- Se o `TIME/historico.md` tiver 3 entradas de feature ou mais depois da última marca `## Retro`, diga numa linha que a retro já tem material.
- Pergunte num cartão de várias respostas o que mudar, dizendo que dá para marcar mais de uma e escrever o que quiser no campo livre.
  - **As opções são mudanças concretas**, cada uma nomeando o agent e a parte do cartão que muda (a linha Skills, o "Neste projeto, cuida de" ou o modelo), com o porquê. Recomende as que têm evidência: o que o passo 2 achou, uma skill instalada que o [catálogo de lentes](../build-with-team-setup/references/lentes.md) indica para uma lente e que ela ainda não usa, ou um pedido que o usuário já fez antes.
  - Se o passo 2 achou algo para pôr em dia, ele entra como a primeira opção recomendada.
  - Se não houver nenhuma recomendação, a primeira opção é "Nada a mudar (Recomendado)". Com ela, diga que o time está em dia e pare.
- O usuário pode escrever outra coisa, como uma lente, o aceite, o builder, uma ferramenta, o `validar` ou o `validar-final`, o "sempre parar" ou a base.

**Se o pedido é ensaiar o time** ("ensaio", "ensaiar o time", "testar os agents"), siga "Ensaio do time", do comum, no lugar do cartão acima. Se o passo 2 achou um agent fora de dia, ponha o time em dia antes, com os passos 3 a 5, e encerre o turno: o ensaio roda quando o usuário digitar `ensaio` numa mensagem nova, com os agents já relidos (veja o passo 1 de "Ensaio do time", do comum). Os ajustes aceitos seguem para o passo 4, como as outras mudanças.

**Se o pedido é provar o aceite** ("prova do aceite", "testar o aceite", "o aceite consegue usar o app?"), siga "Prova do aceite", do comum, no lugar do cartão acima. Num time sem aceite, diga isso e ofereça acrescentá-lo. Se o passo 2 achou o agent do aceite fora de dia, ponha o time em dia antes, com os passos 3 a 5, e encerre o turno: a prova roda quando o usuário a pedir numa mensagem nova. Sem outra mudança pedida, pare depois da prova: não há rascunho nem gravação. O que o usuário decidir resolver pelo Como usar segue como uma mudança, pelos passos 3 a 5.

Em cada mudança, siga "A cada passo", do comum:
- **Modelo ou esforço** de um papel, de uma lente, do aceite ou do builder: siga "Modelos e esforços", do comum.
- **Skill num papel:** siga "Skill nova num papel", do comum.
- **Regra num papel:** escreva uma regra curta, no papel certo, com a evidência "pedido do usuário em <data>". Se a regra couber melhor em outro papel, diga. Se um assunto passar a juntar 3 ou mais regras num mesmo papel, proponha uma lente para ele.
- **Lente que entra:** siga "Lente que entra", do comum.
- **Lente que sai:** tire do fluxo. O papel, os adaptadores e a entrada no `team.md` saem na gravação.
- **Aceite que entra** ("acrescenta o aceite", "quero alguém que use a feature no fim"): siga "Aceite que entra", do comum. Para isso, e só para isso, explore o item aceite de "Insumo de cada papel", do comum. Ele não muda os outros papéis nem a versão do molde.
- **Aceite que sai:** tire do fluxo. O papel, os adaptadores e o bloco `aceite` do `team.md` saem na gravação.
- **O "Como usar" do aceite** (o comando de ligar mudou, a conta de teste é outra): mude a seção no rascunho, com o usuário, pelas mesmas regras de "Aceite que entra".
- **O navegador do aceite** ("o navegador do aceite", "duas sessões disputam o navegador"): leia os argumentos do servidor de tela dele e mostre a mudança de "Um por sessão", em [adaptadores.md](../build-with-team-setup/references/adaptadores.md): o que acrescentar e em qual arquivo. Quem muda é o usuário. Nada vai para o rascunho, salvo se o item Tela do Como usar precisar dizer outra coisa: sem outra mudança pedida, pare aí, sem rascunho nem gravação.
- **Ferramenta nova:** os modelos dela seguem "Modelos e esforços", do comum, e os adaptadores dela entram na gravação.
- **Validar, "sempre parar" e base:** anote no rascunho. No `validar` e no `validar-final`, só comandos offline. Um pedido de validação em dois níveis ("a suíte inteira só no fim", "o validar está lento") segue o passo 5 do setup: o rápido no `validar` e a suíte inteira no `validar-final`. Tirar o `validar-final` volta ao laço de antes: só o `validar`, em toda rodada.
- **O negócio** ("a regra X mudou", "isso agora está no escopo"): mude o campo `negocio` do rascunho, que veio do `negocio.md`, e rode o passo `negocio`: a regra que entra leva "· novo", e a que sai fica riscada. Ao gravar, o `negocio.md` é escrito de novo.

Pronto quando: cada mudança pedida e cada item do passo 2 foi para o rascunho ou foi recusado pelo usuário.

## 4. Rascunho final

Siga "Rascunho final", do comum, com o que muda marcado como novo.

Pronto quando: o usuário escolheu "Aprovo" depois de ver a última versão do fluxo completo e dos cartões.

## 5. Gravar

Siga "Gravar e checar", do comum. Depois, diga o que foi gravado. Com a página, rode o passo `gravado` e diga numa linha que o show do time está no painel, logo depois do Gravado, no botão "Abrir o show". Só no chat, diga que o `.agents/team/team.html` abriu no navegador, com o caminho. Para abrir o show de novo depois, há o `/build-with-team-show` (no Codex, `$build-with-team-show`). Não mostre de novo o time que o usuário acabou de aprovar, e siga "Reinício", do comum.

Se a gravação trouxe o aceite, diga numa linha que ele entra na próxima feature, depois de todos os PASS, e que o tempo dele fica no histórico. Ele fica fora do ensaio e tem a prova dele. Se a gravação o trouxe ou mudou o Como usar dele, diga numa linha que dá para provar que ele usa o app, com o custo de uma chamada, digitando `prova do aceite` numa mensagem nova. Não prove neste turno, pelo motivo do ensaio (veja o passo 1 de "Prova do aceite", do comum).

Se a gravação mudou regras ou trouxe uma lente, diga numa linha que dá para ensaiar só esses agents, com o custo, digitando `ensaio` numa mensagem nova. Não ensaie neste turno: os agents só são relidos na próxima mensagem digitada (veja o passo 1 de "Ensaio do time", do comum). Os ajustes aceitos no ensaio voltam ao passo 4.

Pronto quando: as checagens de "Gravar e checar" passam, o usuário sabe o que foi gravado e, quando o ensaio ou a prova do aceite cabem, como pedi-los.
