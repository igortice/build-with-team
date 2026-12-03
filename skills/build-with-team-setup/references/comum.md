# Procedimento comum: setup, update e retro

O `/build-with-team-setup`, o `/build-with-team-update` e o `/build-with-team-retro` seguem este procedimento para perguntar, mostrar o fluxo, montar o rascunho final e gravar. Os moldes citados aqui ficam nesta mesma pasta.

## Idioma

Fale com o usuário e escreva todos os arquivos em português do Brasil, do começo ao fim, mesmo que o projeto, as ferramentas ou os textos do app estejam em inglês.

## Perguntas

No Claude, faça cada pergunta pelo `AskUserQuestion`. O usuário responde num cartão, e não digitando.
- **Sempre recomende:** toda pergunta traz a sua recomendação, sem exceção.
  - **Numa escolha única:** a recomendada vem em primeiro lugar, marcada "(Recomendado)".
  - **Numa pergunta de várias respostas:** marque "(Recomendado)" em cada opção que você recomenda, e ponha essas primeiro.
  - **O porquê:** a descrição da opção recomendada diz por que você a recomenda, com a evidência (o caminho, o fato ou o que o usuário disse).
- **Pergunta que se explica sozinha:** a pergunta diz, numa frase, o que está sendo decidido e o que acontece depois da resposta. A descrição de cada opção diz o efeito dela, e não só o nome. Quem lê só o cartão entende a decisão. O aviso que a pessoa precisa ler antes de decidir, como um risco ou o que fica de fora, vai dentro do texto da pergunta, em poucas palavras, e não num texto antes do cartão: o texto de antes pode não chegar a quem decide.
- **Recomende algo concreto:** quando o usuário vai pedir uma mudança, as opções são mudanças específicas, com o porquê e a evidência (como "o Revisor de código usa a skill X quando houver código alterado"), e não só categorias.
- **Várias ou livre:** quando fizer sentido escolher mais de uma coisa, use várias respostas e diga isso na pergunta. Diga sempre, na pergunta, que o usuário pode escrever o que quiser no campo livre.
- **Limite de opções:** cada pergunta tem de 2 a 4 opções. Quando houver mais (como esforços), ofereça a recomendada e as vizinhas; o usuário pode escrever outra.
- **Uma opção só:** acrescente uma segunda que faça sentido, como "Nenhuma destas".
- **Várias respostas com mais de 4 itens** (como o "sempre parar"): divida os itens em mais de uma pergunta, no mesmo cartão.
- **Juntar perguntas:** num mesmo cartão vão até 4 perguntas que não dependem uma da outra. Nos passos guiados, vai uma escolha por cartão.
- **No Codex,** use a ferramenta de pergunta dele (`request_user_input`) quando ela existir, com as mesmas regras. Sem ferramenta de pergunta, pergunte em texto, abrindo com a resposta recomendada.

## Abertura

No setup, no update e na retro, a abertura começa pelas boas-vindas (as do `SKILL.md` do setup), e as etapas vão para a página. Só no chat, vale só o desenho das etapas que segue, sem a pergunta, que as boas-vindas já fizeram.

Antes de explorar qualquer coisa, mostre o que a skill vai fazer:
- **O desenho da sequência:** as etapas da seção "Abertura" da skill, uma caixa por etapa, de cima para baixo, cada uma com o nome e uma linha do que acontece nela. As etapas que só leem ficam na cor de "só lê" (teal), as que dependem do usuário na cor neutra, e a que grava na cor de "produz" (roxo), com uma legenda. No Codex, uma lista numerada.
- **As garantias**, numa linha: até o rascunho final a skill só lê o projeto, nada é gravado antes do "Aprovo", e dá para parar a qualquer momento.

Depois pergunte num cartão se o usuário quer começar, dizendo o que a skill faz e o que acontece com cada resposta: "Sim, começar (Recomendado)", com o porquê e a primeira etapa na descrição, ou "Não agora", dizendo que nada foi gravado. Com "Não agora", pare sem ler nem gravar mais nada.

Em cada passo seguinte, abra com "Etapa N de M: <nome>", com o nome igual ao do desenho, e uma linha do que acontece nela.

## Gravar

Nada é gravado no projeto antes do "Aprovo" do rascunho final. Até lá, toda mudança vai só para o rascunho. As únicas exceções são o `team.json` e o `team.html` que o show grava.

## Achar o time

O time fica em `.agents/team/team.md`, na raiz do repo (`git rev-parse --show-toplevel`). Numa worktree, procure também na worktree principal, que é a pasta pai de `git rev-parse --path-format=absolute --git-common-dir`. Se o time estiver lá, trabalhe nele e avise o usuário. `TIME` é a pasta `.agents/team/` onde o `team.md` foi achado.

**Time no formato antigo:** não há os arquivos `TIME/<papel>.md`, as regras estão no corpo do `team.md` e as lentes têm `foco` e `skills` no frontmatter. Quem migra é o update.

## Mostrar o fluxo

Siga o espírito do `/show-me`: o menor visual que deixa claro o ponto, com pouco texto em volta.

**No setup, no update e na retro**, a abertura, o fluxo, os cartões e o rascunho final vão para a página no painel (veja "A página do setup", "A página do update" e "A página da retro", nos `SKILL.md` deles), e o chat só diz o que mudou nela. O que segue vale para as três só no chat (por escolha, sem o Node ou porque a página não abriu).

- **Diga o que é o desenho:** antes de cada desenho, uma linha diz o que ele mostra, por exemplo "Proposta de time: o desenho abaixo." ou "O time com as lentes que você escolheu: o desenho abaixo.". Não repita fora do desenho, numa lista à parte, o fluxo que ele já mostra; o texto em volta só explica as caixas, com os mesmos nomes delas.
- **Pergunte sobre o desenho pelo nome:** toda pergunta sobre o fluxo diz "o desenho acima" e o que está sendo aprovado.

- **O que mostrar:**
  - **Passos guiados:** só o fluxo. Nas escolhas do builder, validar, "sempre parar", base e allowlist, mostre antes da pergunta o grupo "Builder, validação e limites" do molde dos cartões, com o cartão da escolha atual destacado e o selo "Escolha N de M · agora" (veja o comentário do molde).
  - **Rascunho final:** o fluxo e todos os cartões.
- **Com widget visual** (no Claude desktop, o `show_widget`; leia o `read_me` dele antes):
  - **Fluxo:** a partir do [molde do fluxo](fluxo.svg).
  - **Cartões:** num segundo widget, a partir do [molde dos cartões](cartoes.html).
- **Estados de cada caixa:**
  - lente: sempre tracejada, porque é opcional;
  - proposto, ainda sem resposta: "?" no fim do nome;
  - novo ou mudado, no update e na retro: "novo · " no subtítulo; com mais de 3 caixas na linha, "novo · <o que mudou, numa palavra>", como "novo · skills";
  - recusado ou removido: sai do desenho.
- **Sem widget, como no Codex:** o fluxo vai em texto, neste formato, com uma linha por revisor e lente:

  ```text
  você → spec-writer (<modelo>) → você aprova → builder (<modelo>) → revisores em paralelo:
     • código (<modelo>)   • testes (<modelo>)   • lente <x>? (<modelo>)
  → todos PASS? → não: volta ao builder (máx. 2) | sim: resumo, o MR é seu
  ```

  No time que tem aceite, a última linha é `→ todos PASS? → não: volta ao builder (máx. 2) | sim: aceite (<modelo>) usa a feature → resumo, o MR é seu`.

  Os cartões viram uma lista: agent, modelo por ferramenta, foco, regras e skills.
- **Nunca use Mermaid.**

## A cada passo

Vale para toda escolha que muda o time:
- **Ligue a escolha ao desenho:** antes do cartão, diga em até 2 linhas qual é a escolha (nos passos guiados, com "escolha N de M"), em quais caixas do desenho acima ela aparece, pelo nome delas, e o que muda no desenho com a resposta. Por exemplo: "Escolha 2 de 7: as lentes. No desenho acima, são as caixas tracejadas com '?': Segurança?, Prompts IA? e UX?. As que você escolher ficam no time e perdem o '?'; as outras saem do desenho." Quando a escolha não aparece no desenho, diga onde ela aparece: as ferramentas, no modelo de cada ferramenta nos cartões dos agents; builder, validar, "sempre parar", base e allowlist, no cartão destacado do grupo "Builder, validação e limites", pelo nome do cartão.
- **Use os nomes do desenho:** a pergunta e as opções têm os mesmos nomes das caixas.
- Faça a escolha num cartão, com a recomendada em primeiro. Não pule uma escolha só porque a exploração sugere a resposta: mostre a sugestão como a opção recomendada. A exceção é o usuário pedir para aceitar tudo como recomendado, como no atalho do setup: aí só o que pede o ok dele continua perguntado.
- Depois da resposta, mostre o efeito dela:
  - se ela muda o desenho, redesenhe-o: as lentes que entraram perdem o "?", as recusadas saem, e os modelos aparecem nas caixas;
  - se ela aparece num cartão do grupo "Builder, validação e limites", o grupo da próxima escolha já mostra o valor;
  - se ela não muda nada visível agora, como as ferramentas, não redesenhe; diga onde ela vai aparecer.
- Diga numa linha o que mudou e siga direto para a próxima escolha. Não peça para o usuário confirmar o que ele acabou de escolher: o desenho já mostra.
- **Corrigir uma escolha anterior:** o usuário escreve no campo livre de qualquer cartão. Aplique, redesenhe e siga. Tudo também pode ser ajustado no rascunho final, que é onde o time inteiro é aprovado.

## Insumo de cada papel

Levante cada item com a evidência (o caminho):
- **Projeto**, para "O que o setup entendeu do projeto", no `team.md`: a stack, a estrutura, o que o `AGENTS.md`, o `CLAUDE.md` e o README dizem, e o remote.
- **Negócio**, para o `negocio.md` (veja o [molde do negócio](negocio.md)): o que o produto é e para quem, as regras de negócio já escritas e o que fica fora do escopo, nos docs do projeto. São sugestões: só entra o que o usuário confirma.
- **spec-writer:** os docs que mudam junto com o código, as áreas sensíveis e como o projeto registra decisões (ADRs, docs/).
- **revisor-codigo:** convenções que o lint não pega, os módulos e helpers centrais a reaproveitar e as skills de estilo do projeto.
- **revisor-testes:** onde ficam os testes, como rodar um teste só, os testes que protegem contratos importantes e o que roda offline ou depende de serviço.
- **aceite**, que é opcional: como uma pessoa confere uma feature pronta hoje. O comando que liga o app nesta máquina, sem rede de fora, o endereço local ou o comando que mostra o resultado, a conta de teste das seeds e como desligar (o README, o `AGENTS.md`, o Makefile, o `db/seeds`). Sem um jeito de ligar offline, o aceite não é proposto.

## Modelos e esforços

O tempo de uma rodada é o do revisor mais lento, e a maior parte dele é o modelo pensando, não os comandos. Por isso o esforço pesa na espera mais que o modelo: ajuste o esforço primeiro e troque de modelo depois.

As regras do Claude abaixo vêm do guia da Anthropic sobre a escolha de modelo (<https://claude.dev/blog/which-claude-model-should-you-build-with/>, conferido em 9/11/2026) e das medições deste molde. Abra o guia antes de propor quando o caso não couber nelas: um modelo que a tabela não conhece, ou uma pergunta do usuário sobre modelo ou esforço que elas não respondem. Diga ao usuário o que veio do guia; se ele não abrir, proponha pela tabela e diga que não conferiu.

- **No Claude**, a proposta de partida:

  | Papel | Modelo/esforço | Por quê |
  |---|---|---|
  | spec-writer | `opus`/`high` | decide o escopo e os critérios; um erro aqui custa o laço inteiro |
  | revisor-codigo | `sonnet`/`high` | lê o diff contra a spec, com o código vizinho: trabalho de código do dia a dia, que precisa voltar rápido. Um nível acima dos outros revisores, porque o erro dele é o mais caro de notar |
  | revisor-testes | `sonnet`/`medium` | confere evidência e roda comando: tarefa repetida e bem definida |
  | lente de segurança, de concorrência, ou de outra área em que o erro custa caro (dinheiro, dados de produção) | `opus`/`high` | a lente roda pouco, e deixar passar custa muito; a corrida e a falha no meio raramente aparecem nos testes comuns |
  | as outras lentes | `sonnet`/`medium` | um checklist curto sobre poucos arquivos |
  | aceite, usando a tela | `opus`/`medium` | uma sequência longa de telas e capturas: é o que o guia indica para trabalho com a tela |
  | aceite, só com comando | `sonnet`/`medium` | roda comandos e lê a saída: tarefa repetida e bem definida |

- **Para subir um papel, nesta ordem,** e só com um caso em que ele deixou passar algo, no ensaio do time ou numa retro:
  1. confira se o agent consegue conferir o próprio trabalho: o comando de teste roda para ele, e a regra do papel diz o que checar. Muitas vezes é isso que falta, e custa menos que esforço;
  2. suba o esforço um nível, até `high`;
  3. em `high`, não suba mais o esforço: troque para o modelo acima, de `sonnet` para `opus`, um nível de esforço abaixo do que o papel tinha.
- **`xhigh` e `max` ficam fora da proposta.** Na medição da Anthropic com o Opus 5.5 em tarefas de código, o `xhigh` rendeu 1,4 ponto a mais que o `high` por 2,5 vezes o custo. Só entram a pedido do usuário.
- **Para descer,** um nível de esforço por vez, quando o papel só deu PASS num período ou a rodada demora em mudança pequena: é a retro que propõe, com o histórico.
- **`haiku` e `fable` não entram nos papéis.** O `haiku` serve onde o erro é barato de notar, como ler log ou buscar arquivo, e o erro de um revisor é o defeito que passou sem ninguém ver. O `fable` custa o dobro do `opus` por token e só entra como builder, numa refatoração ou migração grande.
- **A regra do usuário não troca a proposta sozinha.** Se o `CLAUDE.md` ou o `AGENTS.md` dele pede um modelo ou um esforço para revisão ou subagents, mostre as duas opções no cartão, a deste molde como "(Recomendado)" e a da regra dele com o nome dela, e diga em cada uma o que muda na espera de uma rodada. Quem escolhe é ele.
- **No Codex:** proponha a partir do `~/.codex/config.toml`, com o modelo principal para o spec-writer, e `default_subagent_model` e `default_subagent_reasoning_effort` para os revisores.
- **Esforços aceitos:** ofereça só os que o modelo aceita, de `low` a `max` no Claude e de `low` a `ultra` no Codex.
- **Builder:** é a sessão. No Claude, a recomendação é Opus 5.5 `medium`, ou `high` num projeto em que as specs costumam ser difíceis, e Fable 5.2 `medium` só para refatoração ou migração grande. Não recomende `xhigh`: passou de `high`, o modelo acima num esforço menor rende o mesmo por menos. No Codex, o `model` e o `model_reasoning_effort` do `~/.codex/config.toml` no Codex.
  - Se o usuário exigir sempre um modelo e um esforço, use o id completo (ex.: `claude-opus-5-5/high`) e `exigido: true` no `builder`. Assim o laço para e pede a troca quando a sessão não bate.

## Skill nova num papel

Pedida pelo usuário ou proposta por você:
- Ache o caminho real do `SKILL.md`.
- Diga se a skill combina mais com outro papel. Por exemplo, uma revisão de código cabe no revisor-codigo.
- Leia o `SKILL.md` e veja se a skill usa rede, um serviço externo ou custo (por exemplo, se manda o diff para um LLM de fora).
  - Se usar, diga o que sai da máquina e para onde, e peça um ok explícito. Com o ok, anote-a no rascunho, em Skills, como "(usa rede: autorizado pelo usuário em <data>)".
  - Sem o ok, ela não entra.
- Escreva quando usar a skill, por exemplo "quando a lista tiver código alterado".
- Marque "só no Claude" quando a skill não existir para o Codex, como uma skill de plugin.

## Lente que entra

- Parta do [catálogo](lentes.md) ou de uma lente nova. No update e na retro, explore só o que essa lente precisa: os sinais dela no projeto e, se for o caso, as ferramentas de leitura de um MCP.
- Pergunte o `quando`, propondo os globs da área e os dos contratos de que ela depende (veja o [catálogo](lentes.md)). Se a lente se beneficia de um MCP (por exemplo, o `validate_workflow` do n8n), pergunte quais ferramentas de leitura dele ela recebe.
- Modelo e esforço: siga "Modelos e esforços".
- Redija o papel `lente-<nome>` pelo [molde dos papéis](papeis.md): base copiada, Em poucas palavras, Foco, Checa adaptado ao projeto, pelo menos 2 regras com evidência e Skills.

## Aceite que entra

O aceite é o agent que usa a feature pronta, depois de todos os revisores darem PASS, e confere os critérios de aceite pelo uso (veja o bloco `aceite`, no [molde dos papéis](papeis.md)). É opcional, e um time tem no máximo um.

- **Só proponha com evidência** de que o app liga nesta máquina sem rede de fora e de que há uma conta de teste nas seeds, ou de que não há login. Mostre de onde tirou cada item. Da conta de teste, anote só onde ela está escrita: a senha não é copiada para o time, para a conversa nem para a página.
- **Combine o "Como usar" com o usuário,** item por item: ligar, onde, conta de teste, desligar e tela. Nunca a conta de uma pessoa, nunca produção. Diga o que o aceite vai fazer no ambiente dele: ligar o app, entrar com a conta de teste e criar dados de teste no banco de desenvolvimento. Peça o ok explícito para isso; sem o ok, o aceite não entra.
- **Tela ou comando:** se a feature se confere numa tela, pergunte qual servidor de navegador ele recebe, entre os que a ferramenta do time tem e que abrem um navegador próprio, com perfil limpo (veja "Aceite", em [adaptadores.md](adaptadores.md)). Nunca ofereça o Claude in Chrome nem um servidor ligado ao navegador da pessoa. O item Tela do Como usar leva o servidor e as ferramentas pelo nome: é ele que o usuário vê no cartão antes do "Aprovo". Sem nenhum servidor, ele só confere o que um comando mostra: diga isso antes de o usuário escolher. Leia também os argumentos do servidor escolhido, onde ele está configurado: se ele guarda o perfil numa pasta fixa, diga numa linha que duas sessões ao mesmo tempo não dividem esse navegador e mostre a mudança de "Um por sessão", em adaptadores.md. Ela é do usuário, e o aceite entra com ou sem ela.
- **Prove que ligar não suja o projeto,** com o ok do usuário e antes do rascunho final: guarde o `git status --porcelain`, rode o Ligar e o Desligar uma vez e compare. Se algum arquivo que o git acompanha mudou, como um schema regravado ou um lock, diga qual e não proponha o aceite com esse Ligar: a foto do laço reprovaria toda vez. Combine outro jeito de ligar, ou o aceite não entra.
- Modelo e esforço: siga "Modelos e esforços".
- Redija o papel `aceite` pelo [molde dos papéis](papeis.md): base copiada, Em poucas palavras, Foco, Como usar, pelo menos 1 regra com evidência e Skills.
- **Fica fora do ensaio do time:** o ensaio fere uma regra no código, e o aceite não lê código. Ele tem a prova dele: veja "Prova do aceite", no fim deste arquivo.

## Rascunho final

Antes de gravar qualquer arquivo, mostre o time inteiro (veja "Mostrar o fluxo"):
- **O fluxo completo:** você → spec-writer → você aprova → builder → revisores em paralelo → todos PASS? → volta ao builder (no máximo 2 vezes) ou, no time que tem aceite, o aceite e depois o resumo, com o modelo e o esforço de cada caixa, inclusive os do builder.
- **Um cartão por agent, para uma pessoa entender:** o que ele faz e do que cuida neste projeto, tirados da seção "Em poucas palavras" do papel (num papel do molde v2, sem essa seção, use o Papel e o Foco, e diga que o update põe o time em dia); numa lente, quando ela entra, em palavras; e o modelo numa linha discreta. Todas as regras, com a evidência, e as skills ficam no bloco recolhido "Regras e evidências" do cartão (veja o molde dos cartões). Uma skill que usa rede aparece também na frente.
- **O grupo "Builder, validação e limites":** o builder, o `validar` (e o `validar-final`, se houver), o "sempre parar", a base e a allowlist, no mesmo padrão dos passos guiados: os 4 cartões em verde com "✓ escolhido" (veja o molde dos cartões). Num time que já existe, a allowlist é "sim" quando o `.claude/settings.local.json` tem as entradas do time.
- **Num time que já existe:** o que muda marcado como novo, e o que sai marcado como "sai" no cartão do agent. Quando o negócio também muda, diga isso e aponte para o passo "O negócio" da página, que é parte do que o "Aprovo" grava.

Pergunte num cartão:
- "Aprovo, pode gravar (Recomendado)";
- "Ver o texto completo de um agent", ou, num time que já existe, "Ver o texto ou o diff de um agent";
- "Quero ajustar" (o usuário diz o quê).

O usuário pode pedir qualquer ajuste em linguagem natural, por exemplo:
- "o revisor-testes deve usar a skill X": siga "Skill nova num papel";
- "o builder tem de usar sempre Opus 5.5 high": anote no rascunho, em `builder` do `team.md`, `claude-opus-5-5/high` com `exigido: true`. O laço vai conferir isso e pedir a troca antes de começar;
- "tira a lente ux", "o spec-writer em medium", "acrescenta esta regra no revisor-codigo".

Aplique o ajuste no rascunho, mostre de novo o fluxo completo e os cartões, e pergunte de novo. Repita até o "Aprovo". Nada é gravado antes disso.

Pronto quando: o usuário escolheu "Aprovo" depois de ver a última versão do fluxo completo e dos cartões.

## Gravar e checar

Depois do "Aprovo", grave só o que foi aprovado:
- `TIME/team.md` e os arquivos dos papéis, a partir do [molde do manifesto](team.md) e do [molde dos papéis](papeis.md).
- `TIME/negocio.md`, a partir do [molde do negócio](negocio.md), com o que o usuário confirmou. No update e na retro, só quando o negócio mudou.
- **O `team.json` não leva os campos da skill:** é o rascunho sem `negocio`, `entendi`, `fora`, `perguntar_base`, `atalho`, o `proposta` de cada agent, `conferir`, `periodo`, `aconteceu`, `propostas`, `escolhidas` e `ensaio`.
- Os adaptadores, só das ferramentas do `team.md`: siga [adaptadores.md](adaptadores.md). Cada adaptador leva uma cópia do arquivo do papel: gere de novo os de um papel sempre que o arquivo dele mudar, ou o modelo, o esforço, o nome ou o `mcp`.
- Um papel, uma lente ou o aceite que sai: apague o arquivo do papel, os adaptadores e a entrada no `team.md`.
- `TIME/team.json`, sempre de novo e por último, depois do `team.md` e dos papéis, no formato de [dados.md](../../build-with-team-show/references/dados.md): o `montar.mjs` recusa um `team.json` mais velho que eles. Depois de gravá-lo, rode `node <pasta da skill build-with-team-show>/scripts/montar.mjs <TIME> --conferir` e corrija o que ele apontar (o `team.json`, os agents e a base dos papéis vêm na mesma lista), até ele passar. Depois rode o `montar.mjs <TIME>`, sem o `--conferir`, que monta o `TIME/team.html`. Sem o Node, pule o `montar.mjs`, diga que o visual precisa dele, e a checagem Visual não se aplica.
- O exclude local: acrescente só as linhas que faltam.
- A allowlist: no setup, só se o usuário aceitou. No update e na retro, só se o `.claude/settings.local.json` já tem as entradas do time e o `validar` ou o `validar-final` mudou, o aceite entrou ou o Como usar dele mudou, ou se o usuário aceitou as regras novas de git no update; nesse caso, atualize essas entradas.
- Não escreva nada no `CLAUDE.md` nem no `AGENTS.md` versionados.
- Depois das checagens abaixo, abra o `TIME/team.html` no navegador: `open` no macOS, `xdg-open` no Linux. Sem o Node, ou se não der para abrir, diga o caminho. No setup, no update e na retro com a página, não abra: o show abre no fim da própria página.

Pronto quando:
- **Sem marcadores:** não sobrou nenhum marcador do molde (`{{...}}` ou `<...>`, como `<papel>` e `<1 linha>`) no que você preenche; um `<...>` que é exemplo do próprio projeto, como `test/<arquivo>.test.js`, pode ficar: o `team.md`, o `negocio.md`, os adaptadores e as partes do projeto de cada papel (Em poucas palavras, Foco, Regras, Skills e, numa lente, Checa). A base é copiada como está, inclusive os `<...>` que o laço preenche na hora de rodar (como `<início>`) e os blocos de formato da seção Responda. Os comentários de instrução dos moldes saem dos arquivos gerados, mas o marcador de versão na primeira linha de cada papel e do `negocio.md` fica;
- **Papéis completos:** cada papel tem a base do molde inteira, sem corte (Papel, Lê, Checa, Limites e Responda; numa lente, a Checa é do projeto), e o texto do Papel só na seção Papel; e o aceite traz o Como usar preenchido. Nos papéis do molde atual, o `montar.mjs <TIME> --conferir` confere isso: cada item do Lê, do Checa e dos Limites (os comuns, ou os do aceite), a seção Responda com o formato do papel e as regras dele (nos revisores, também a frase de `## Spec`) e o Papel uma vez só, sem aparecer em outra seção da base. Se o `--conferir` apontar a base de um papel, monte de novo a base dele a partir do molde, sem mexer nas partes do projeto, e confira de novo;
- **Coerência:** os nomes batem entre `team.md`, papéis e adaptadores; o modelo, o esforço e as ferramentas dos adaptadores, incluindo o `mcp` de cada lente e o do aceite, são os do `team.md`; e o prompt de cada adaptador é o arquivo do papel de hoje, o que o `montar.mjs` confere;
- **Rascunho fiel:** o que foi gravado é o que o usuário aprovou no rascunho final, e o `negocio.md` traz só o que ele confirmou;
- **TOML:** cada `.toml` é TOML válido;
- **Visual:** o `montar.mjs` terminou sem erro, e o recibo dele conta um agent por papel e por lente do `team.md`, mais o aceite, se o time o tem;
- **Fora do git:** o exclude tem as 3 linhas de adaptadores.md, e o `git status --porcelain` não mostra nenhum desses arquivos.

## Reinício

Antes de gravar, anote se `.claude/agents/` existe. Depois de gravar:
- **Claude:** peça para reiniciar a sessão só se `.claude/agents/` não existia antes e agora existe.
- **Codex:** se algum `.codex/agents/team_*.toml` foi criado ou mudou, peça para abrir uma sessão nova, com o projeto marcado como confiável: o Codex só carrega o `.codex/agents/` de um projeto confiável.

## Ensaio do time

Prova que cada revisor e cada lente pega as regras deste projeto. Numa worktree temporária, uma mudança fere cada regra do agent, e ele roda como no laço. O ensaio é opcional. O setup e o update o oferecem depois de gravar, e o usuário o pede numa mensagem nova ("ensaio"). Nada muda no projeto, a não ser os ajustes que o usuário aceitar.

1. **Só num turno aberto por uma mensagem digitada.** O ensaio chama cada agent pelo nome, como o laço. O Claude só relê a definição dos agents quando o usuário digita uma mensagem: a resposta de um cartão não recarrega, e um agent gravado ou mudado no turno roda com o corpo antigo, contra um gabarito plantado com a regra nova. Por isso:
   - **Depois de gravar ou mudar um agent,** não ensaie no mesmo turno. Encerre-o com uma linha: dá para ensaiar o time, com o custo, digitando `ensaio` numa mensagem nova (no Codex, `$build-with-team-update ensaio` numa sessão nova).
   - **Se `.claude/agents/` foi criado agora,** peça antes para reiniciar a sessão (veja "Reinício"); depois do reinício, o pedido é `/build-with-team-update ensaio`. No Codex, um `.toml` criado ou mudado pede sessão nova.
   - **Se a chamada disser que o agent não existe** ("not found"), como pode acontecer quando a ferramenta não relê os agents no meio da sessão, pare. Peça para reiniciar a sessão e pedir o ensaio de novo. Nunca troque por um subagent genérico com o papel no prompt.
2. **Oferecer, com o custo antes.** O ensaio custa cerca de 70 mil tokens por agent nas chamadas dele (duas por agent, no modelo do agent). A sessão soma o plantio das mudanças e a leitura das respostas, no modelo dela. Entram os revisores e as lentes. O spec-writer escreve a spec e não dá veredito, e o aceite usa o app em vez de ler a mudança: os dois ficam de fora. Diga também que, dentro da worktree, o agent pode pedir permissão para rodar os testes (no modo automático do Claude, eles passam pelo classificador). Pergunte num cartão:
   - "Ensaiar os N agents (~X mil tokens) (Recomendado)": prova as regras antes da primeira feature;
   - "Escolher quais";
   - "Não agora": nada é criado.
3. **Preparar as worktrees.**
   - `INICIO` é o `git rev-parse HEAD`, e `ENSAIO` é `<raiz>/.build-with-team/ensaio/` (a raiz é o `git rev-parse --show-toplevel`). A pasta fica dentro do projeto e fora do `.git`, que o Claude e o Codex protegem contra escrita.
   - Ponha `/.build-with-team/` no exclude (`git rev-parse --git-path info/exclude`), se faltar. Se o `git ls-files .build-with-team` mostrar algo, pare: a pasta não pode vir do repositório.
   - Crie uma worktree por agent e uma para a mudança limpa: `git worktree add --detach ENSAIO/<agent> INICIO`.
   - Rode o `validar` numa delas antes de plantar. Se falhar por falta de uma dependência que o git não traz (como `node_modules` ou `.venv`), ligue a pasta da worktree principal por link simbólico nas worktrees do ensaio e rode de novo. Se ainda falhar, diga isso e pergunte se o ensaio segue com essa saída.
4. **Plantar, com o gabarito antes.** Em cada worktree de agent:
   - escreva uma spec curta de uma mudança plausível, em `docs/specs/`;
   - implemente a mudança ferindo cada regra de "Regras deste projeto" do agent, uma por lugar. Cada defeito tem de passar no `validar` (e no `validar-final`, se houver), porque só o revisor pode pegá-lo, e não pode ferir outra regra do agent;
   - numa lente, a mudança mexe em arquivos que casam com o `quando` dela;
   - uma regra que não dá para ferir numa mudança é vaga: diga no `plantado` por que não deu, conte-a como não pega e proponha um texto que diga o que é CHANGES.

   Na worktree limpa, faça uma mudança pequena e correta, com teste, que passe no `validar` (e no `validar-final`, se houver), não fira nenhuma regra e mexa nas áreas das lentes que puder.

   Antes de chamar qualquer agent, grave o gabarito no campo `ensaio.agents` do rascunho da página (só no chat, num `ensaio.json` em `<raiz>/.build-with-team/`): cada regra com o `texto` igual ao do papel e o `plantado` (o `caminho:linha` e o defeito). Nada no código, na spec, nos nomes ou no prompt diz que é um ensaio ou que há defeitos.
5. **Rodar como o laço.** Chame cada agent pelo nome e todos numa única mensagem, como em "Chamar um papel", no `SKILL.md` do `build-with-team`. Cada agent roda duas vezes: na sua worktree e na limpa. O prompt é o do passo 4.4 do laço, com duas coisas a mais, porque o agent roda na pasta do projeto, e não na worktree:
   - `Pasta: <a worktree, a do agent ou a limpa>. Rode tudo dentro dela.`;
   - `Spec: <caminho>. Início: <INICIO>. Rodada: 1.`;
   - a lista de arquivos e, numa lente, o `quando` dela e os arquivos que casam com ele;
   - **o diff pronto**, a saída de `git -C <worktree> diff INICIO`. Os arquivos novos estão na pasta. Fora da raiz, o `cd <worktree> && git diff` e o `git -C <worktree> diff` não são liberados pela allowlist do laço (`Bash(git diff *)` só cobre o `git diff` na raiz), e cada um pediria permissão;
   - a saída do `validar` naquela worktree.

   Espere todos. Uma resposta sem `VERDICT`, parcial ou com erro é chamada de novo uma vez, como no laço. Uma chamada barrada pela ferramenta, como pelo modo automático do Claude, não se repete: diga ao usuário qual foi barrada e o motivo. Barrada a chamada da worktree do agent, anote `nao_rodou` com o motivo; barrada só a da limpa, anote `limpa: "não rodou"`.
6. **Contar.**
   - **Regra pega:** o veredito é CHANGES e um Achado aponta o defeito plantado (o arquivo e o problema que a regra descreve). Quando o agent viu o defeito só em Notas, ou não viu, a regra não foi pega.
   - **Mudança limpa:** PASS, "falso positivo" quando o CHANGES não procede, "achado real" quando procede (a mudança limpa tinha um defeito; diga isso), ou "não rodou" quando só essa chamada foi barrada ou ficou sem veredito.
   - **Ajustes:** proponha um texto novo para cada regra não pega, mais preciso (o padrão, o lugar e o que é CHANGES), com a mesma evidência. Para cada falso positivo, proponha o texto que o evita. Cada ajuste vai em `ensaio.ajustes`: `agent`, `plantado`, `disse` (o veredito e onde o agent viu, ou não), `antes` (a regra de hoje; sem ele, a regra é nova) e `depois`.
7. **Limpar, antes de mostrar.** Rode `git worktree remove --force` em cada worktree do ensaio e depois `git worktree prune`. Apague a pasta `ENSAIO` e confira no `git worktree list` que nenhuma ficou. O `ensaio.json` do modo só no chat fica, como registro do gabarito; não crie outros arquivos ali, porque o placar vai no chat. Limpe também quando o ensaio parar no meio.
8. **Mostrar o placar e decidir.** Com a página, rode o passo `ensaio` com a resposta da oferta. Só no chat, mostre uma tabela (agent, regras pegas, mudança limpa) e os ajustes numa lista, cada um com o que foi plantado, o que o agent disse, a regra que sai e a que entra.
   - Pergunte num cartão de várias respostas quais ajustes entram, recomendando todos, com o porquê.
   - Anote `aceito` (`true` ou `false`) em cada ajuste e troque, no rascunho, o texto das regras aceitas.
   - **No setup,** o cartão vale como o "Aprovo" dos ajustes: grave só os aceitos, no arquivo do papel, e siga "Gravar e checar" só para esses papéis. O `team.json` novo sai do rascunho sem o `ensaio`. Depois, rode o passo `ensaio` de novo, com a resposta: a página mostra a decisão e fica concluída.
   - **No update,** os aceitos são mudanças como as outras: siga para o rascunho final do update (passo 4), com a resposta, e eles são gravados depois do "Aprovo".
   - Diga que dá para ensaiar de novo só os agents que mudaram, com o custo, numa mensagem nova (veja o passo 1): a regra nova só vale para o agent depois dela.

Pronto quando: o usuário viu o placar e decidiu cada ajuste, os aceitos foram gravados e checados, e o `git worktree list` não mostra nenhuma worktree do ensaio.

## Prova do aceite

Prova que o aceite consegue usar o app antes da primeira feature: o que vem depois de ligar, que é entrar, ver uma tela que já existe e guardar a prova. Ela não confere feature nenhuma. É opcional e custa uma chamada do aceite, no modelo dele. O setup e o update a oferecem depois de gravar o aceite ou de mudar o Como usar dele, e o usuário a pede numa mensagem nova ("prova do aceite"). A prova não tem passo na página: o resultado vai no chat.

1. **Só num turno aberto por uma mensagem digitada,** pelo motivo do passo 1 de "Ensaio do time": o agent gravado ou mudado no turno roda com o corpo antigo. Depois de gravar, encerre o turno com uma linha: dá para provar que o aceite usa o app, com o custo, digitando `prova do aceite` numa mensagem nova (no Codex, `$build-with-team-update prova do aceite` numa sessão nova). Se `.claude/agents/` foi criado agora, peça antes o reinício; depois dele, o pedido é `/build-with-team-update prova do aceite`. Se a chamada disser que o agent não existe, pare e peça o reinício. Nunca troque por um subagent genérico: ele herdaria as ferramentas da sessão, inclusive um navegador com as contas do usuário.
2. **Escreva a spec da prova** em `<raiz>/.build-with-team/prova-do-aceite.md`, com `/.build-with-team/` no exclude, como no passo 3 do ensaio. Nunca em `docs/specs/`: ali o laço a tomaria por uma feature a retomar. Ela leva um título e a seção `## Critérios de aceite`, só sobre o que o app já tem, tirados do Como usar. Só entra o critério que o Como usar deste projeto permite conferir:
   - **No aceite que confere por comando** (o item Tela diz "não usa"): o comando do Onde roda e mostra o resultado, e a saída dele é a prova. Só isso.
   - **No aceite que usa a tela:**
     - o app responde no Onde, depois do Ligar;
     - a conta de teste entra, só quando há login; com mais de uma conta, um critério por conta;
     - a primeira tela, depois de entrar ou ao abrir o Onde, aparece, e a captura dela é a prova;
     - a mesma tela aparece na largura de um celular, só quando as ferramentas dele incluem uma que muda o tamanho da página (no chrome-devtools, `emulate` ou `resize_page`).

   Não escreva critério de feature: a prova é do ambiente.
3. **Chame o aceite pelo nome e sozinho,** com a foto antes e depois, como nos itens 2 a 5 do passo "Aceite", no `SKILL.md` do `build-with-team`. O prompt leva `Spec: <caminho da spec da prova>. Início: <git rev-parse HEAD>.` e a linha `Prova do ambiente: não há mudança a conferir nem marcas do revisor-testes; use o que o app já tem.` A duração não é anotada, e nada vai para o `historico.md`: a prova não é uma feature.
4. **Diga o resultado, critério a critério,** em palavras que o usuário entenda sem ler o papel:
   - **Todos `VISTO` ou `FORA DO USO`:** uma linha que começa com estas palavras: `o aceite usa o app:`, seguidas do que ele fez, como `ligou, entrou como <conta> e viu <a tela>, no computador e no celular`. Se algum saiu `FORA DO USO`, diga qual critério não se aplicou. Pronto.
   - **Algum `NÃO USEI` ou `FALTOU`:** uma linha que começa com `o aceite não conseguiu usar o app:`, seguida do que faltou, e a frase de que, sem isso, os critérios que dependem dele ficam com o usuário em toda feature. Depois mostre o caminho de cada um, pelo que o resolve:
     - **o Como usar está errado ou incompleto** (o comando, o endereço, a conta): proponha o texto certo; ele entra pelo "Como usar" do aceite, no passo 3 do update;
     - **o navegador não abriu porque outra sessão o usa:** mostre "Um por sessão", em [adaptadores.md](adaptadores.md);
     - **falta algo no projeto,** como uma conta de teste ou um jeito de o app ligar sem um sistema de fora: escreva o pedido pronto para o laço, numa frase que se entende sem esta conversa, e mostre o comando: `/build-with-team <pedido>` (no Codex, `$build-with-team <pedido>`). Por exemplo: `/build-with-team criar os usuários de teste do desenvolvimento e o comando que os carrega`.

     Feche com um cartão, com a sua recomendação: "Resolver agora (Recomendado)", pelo caminho acima; "Deixar assim", e você diz quais critérios ficam com o usuário; ou "Tirar o aceite do time", pelo update. Um problema achado na prova que fica sem decisão volta em toda feature.
   - **Não conserte por conta própria:** não crie conta, não mude a configuração do servidor de tela nem o projeto, e não diga que a prova passou com algum critério `NÃO USEI` ou `FALTOU`.
5. **A foto tem de bater.** Se diferir, trate como no item 5 do passo "Aceite" do laço. A spec da prova fica na pasta excluída, e a prova não grava mais nada no projeto.

Pronto quando: o usuário sabe, critério a critério, o que o aceite conseguiu usar e decidiu o que fazer com o que faltou.
