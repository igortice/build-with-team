# Build with Team no Claude Code e no OpenAI Codex

[Apresentação e telas](README.pt-BR.md) · [English](HOW-IT-WORKS.md) · [Instalação e migração](#instalar) · [Permissões](#permissões-e-aceite) · [Testes](#testar-a-skill) · [Changelog](CHANGELOG.md)

O agente de especificação transforma seu pedido em critérios. Você os aprova antes da implementação e recebe o resultado de cada um no fim. A sessão que implementa é o builder. Outros agentes revisam o código e os testes em paralelo.

<picture>
  <source media="(max-width: 640px)" srcset="assets/pt-BR/flow-mobile.svg">
  <img src="assets/pt-BR/flow.svg" width="100%" alt="Fluxo do Fila Clara com revisão de UX, validação final e aceite opcionais.">
</picture>

No exemplo do Fila Clara, a lente de UX, a validação final e o aceite são opcionais. A sessão aguarda todos os revisores. Se algum pedir mudanças, a sessão tem até duas rodadas de correção.

Se você incluir o agente de aceite, ele usa o aplicativo local depois da aprovação dos revisores e da validação final configurada. Uma falha observada volta para correção e nova revisão. O resumo identifica pendências antes da decisão de abrir o PR ou MR.

A ideia veio da [software factory do zazencodes](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code). Aqui você aprova a especificação e decide sobre publicação e merge.

## Os modos

Uma skill só, [`build-with-team`](skills/build-with-team/SKILL.md), com cinco modos:

| Modo | Quem chama | O que faz |
|---|---|---|
| [`build`](skills/build-with-team/modes/build.md) | você | roda o laço numa feature ou numa spec existente |
| [`setup`](skills/build-with-team/modes/setup.md) | você ou o agente | analisa o projeto, propõe e cria o time |
| [`update`](skills/build-with-team/modes/update.md) | você ou o agente | reavalia o projeto em busca de lacunas de cobertura ou muda o time a pedido (modelo, regra, skill, lente) e o deixa em dia com os moldes |
| [`retro`](skills/build-with-team/modes/retro.md) | você ou o agente ("retro do time") | lê o histórico do laço, a sessão e o git, e propõe melhorias nos agents, com evidência |
| [`show`](skills/build-with-team/modes/show.md) | você ou o agente ("mostra o time") | abre no painel ao lado (ou no navegador) o time num HTML vivo: o fluxo de ponta a ponta, cada agent com tudo dele num clique e a simulação de uma feature |

Os moldes, o procedimento comum e o `assemble.mjs` ficam dentro da própria skill, e os cinco modos os usam. O visual do time é montado com o Node, pelo setup, pelo update, pela retro e pelo show, e o HTML abre sem internet, com a biblioteca embutida.

O time começa com três agentes. O spec-writer prepara a especificação, o revisor de código confere a implementação e o revisor de testes verifica a cobertura. Você pode acrescentar revisores especializados, chamados de lentes, para áreas como UX, segurança ou dados. Cada lente explica quando entra na revisão.

O setup propõe modelo e esforço por papel. Confira as opções disponíveis no cliente escolhido. Um time que usa as duas ferramentas pode ter modelos diferentes para o mesmo papel. Aumente o esforço quando o ensaio ou a retro indicar que um agente deixou passar um problema.

O chat segue a língua da conversa. Mesmo se você enviar apenas `$build-with-team setup` depois de conversar em português, a equipe nasce em português. Em uma conversa nova sem pistas de idioma, a skill usa a língua da equipe ou das instruções do usuário e do projeto. Sem essas referências, usa inglês. Confira o idioma no rascunho e peça outro se preferir.

Equipes novas usam nomes técnicos em inglês e registram `language` no manifesto. O arquivo `code-reviewer.md` pode ter o título “Revisor de código” e orientações em português. Os dois clientes usam a mesma base de instruções. Com uma equipe em português, o painel também aparece em português. Para os outros idiomas, a interface usa inglês. O conteúdo específico da equipe pode ser escrito em outro idioma.

O Update preserva sua equipe existente. O formato anterior mantém `idioma`, os nomes originais e seus títulos fixos. Sem esse campo, o idioma anterior é português do Brasil. Mudar o idioma afeta textos novos. Peça explicitamente para reescrever conteúdo salvo. Equipes novas não exigem migração das antigas.

## Instalar

Escolha um dos dois jeitos, não os dois.

Uso normal: instala a skill, com os cinco modos. Precisa do Node.js 22.20 ou mais novo.

`npx skills add igortice/build-with-team --skill build-with-team`

Para atualizar depois, `npx skills update`.

Quem instalou a versão anterior, com cinco skills separadas, roda `npx skills remove build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro` (com `-g` se instalou global) e depois `npx skills update`. Em seguida, em cada projeto que já tem time, rode `/build-with-team update` (no Codex, `$build-with-team update`): sem isso, a primeira feature para, porque os papéis gravados estão num molde mais velho que o da skill.

Desenvolvimento: com o repositório clonado, cria links para ele, então editar nele vale na hora.

```bash
scripts/link-skills.sh
```

## Usar num projeto

Digite os comandos da tabela no chat. Nos exemplos seguintes, troque o prefixo `/build-with-team` por `$build-with-team` se estiver no Codex.

| Modo | Claude Code | OpenAI Codex |
| --- | --- | --- |
| Montar | `/build-with-team setup` | `$build-with-team setup` |
| Ver | `/build-with-team show` | `$build-with-team show` |
| Ajustar | `/build-with-team update` / `update incluir lente de UX` | `$build-with-team update` / `update incluir lente de UX` |
| Desenvolver | `/build-with-team build filtrar a fila` | `$build-with-team build filtrar a fila` |
| Aprender | `/build-with-team retro` | `$build-with-team retro` |

**No Codex**, responda pelos cartões quando disponíveis ou pelo chat. Uma sugestão selecionada só vale depois de enviada. O [painel local](skills/build-with-team/references/codex.md) usa uma página temporária em `127.0.0.1`, atualizada a cada escolha. A skill encerra o servidor ao terminar. Mantenha a URL privada. Se a porta ou o navegador estiver indisponível, o fluxo pode continuar no chat. No modo só por chat, o servidor fica desligado.

**No Claude Code**, você responde às perguntas no chat. Acompanhe o painel lateral quando disponível. Se o navegador abrir um arquivo local, recarregue a página a cada escolha. Uma prévia temporária se atualiza na mesma aba.

[Acompanhe o Setup](#setup) · [Explore o Show](#show) · [Veja os quatro painéis](README.pt-BR.md#acompanhe-o-time-no-navegador)

### Da proposta à entrega

1. `/build-with-team setup` (no Codex: `$build-with-team setup`). O setup é guiado:
   - você escolhe acompanhar pelo painel ou só pelo chat e autoriza o início da leitura do projeto.
   - mostra o que entendeu do projeto, pergunta o negócio (o que o produto é, as regras que nunca mudam e o que fica fora do escopo) e desenha o fluxo proposto. O negócio vai para o `business.md`, e o spec-writer confere cada spec contra ele;
   - você escolhe as ferramentas, as lentes, os modelos, o builder, a validação (um comando rápido por rodada e, se configurada, a suíte completa antes da implementação e após a revisão, com novas execuções se houver ajustes), o "sempre parar" e a allowlist, um passo por vez, e o painel ganha um bloco a cada escolha para você ver o efeito;
   - no fim, mostra o rascunho completo (o fluxo e um cartão por agent). Ali você ainda pode pedir ajustes, como "o revisor de testes deve usar a skill X" ou "o builder sempre em Opus 5.5 high";
   - o rascunho é temporário. A instalação do time no projeto depende do seu "Aprovo". No Codex, confira o destino, os arquivos e as exclusões locais. A instalação pode pedir permissão para gravar em pastas protegidas. Depois da verificação, abra o time pelo painel e use uma sessão nova no projeto confiável para chamar os agentes.
   - depois de gravar, ele explica o ensaio do time, que é opcional e que você pede numa mensagem nova, porque os agents recém-gravados só valem a partir dela. Basta digitar `ensaio`. Num primeiro setup, em que `.claude/agents/` acabou de ser criado, ou no Codex, o pedido vem depois de reiniciar a sessão: `/build-with-team update ensaio` (no Codex, `$build-with-team update ensaio`).
   - O [ensaio dos revisores](#ensaio-dos-revisores) mostra quais regras o time aplicou e quais ajustes você pode aprovar.

   Rodado de novo, ele chama o show e indica o update e a retro.
2. `/build-with-team <feature em uma frase>` ou `/build-with-team docs/specs/<arquivo>.md` (no Codex: `$build-with-team ...`). Se a frase começa com o nome de um modo, use `/build-with-team build <feature>`. Uma spec de outra origem, como a do `/to-spec` do Matt salva num `.md`, também entra; se não tiver `## Critérios de aceite`, o laço oferece que o spec-writer os complete. Quando um pedido fere uma regra do `business.md`, a spec traz o conflito na seção "Alinhamento com o negócio", e você decide antes de aprovar: ajustar o pedido, mudar a regra pelo update ou seguir assim mesmo. Na revisão, descumprir um requisito da spec aprovada dá CHANGES, mesmo que nada quebre. O revisor marca cada item da spec, e é essa marca que aparece no resumo: quem escreveu o código não marca o próprio trabalho. Um critério que só uma pessoa confere sai como `[~] falta você`, e o laço confere se o código mudou depois da última revisão antes de oferecer o commit.

   A revisão tem o tamanho da mudança. A primeira rodada chama o time inteiro da área; as seguintes chamam só quem a correção tocou, e o laço diz numa linha quem ficou de fora e por quê. O ajuste pedido depois do resumo segue a mesma regra. Nenhuma correção fica sem revisor.

   O laço só começa por um comando digitado por você ou quando você pede a feature pelo time, pelo nome ("roda o cupom de desconto pelo time"): uma sessão não encadeia uma feature na outra sozinha, e um "implementa X" solto não abre o time: num projeto que tem time, a skill pergunta antes se é pelo time ou direto no código. É de propósito, pela trava escrita na própria skill, que vale só para a feature; os outros modos abrem também pela fala.
3. `/build-with-team show` (ou "mostra o time"; no Codex, `$build-with-team show`) abre o time no painel ao lado (ou no navegador): clique num agent para ver tudo dele, arraste, dê zoom e simule uma feature.

## Referências de especialistas

O Setup primeiro entende o projeto e confirma o negócio. Depois, consulta as [referências locais](skills/build-with-team/references/knowledge-areas.md) e, com acesso permitido, os dois catálogos da VoltAgent. Update e Retro fazem essa consulta quando identificam uma necessidade de conhecimento, como a adoção de IA para analisar documentos. Uma troca de modelo, o Build e o Show dispensam a consulta.

O [leitor](skills/build-with-team/scripts/catalogs.mjs) solicita ao GitHub os dois índices públicos e o conteúdo dos arquivos escolhidos. A seleção ocorre localmente. O leitor não envia termos privados, arquivos, histórico do projeto ou credenciais. O GitHub pode observar quais referências públicas foram solicitadas. Se faltar acesso, o painel ou chat indica o que ficou indisponível e a análise usa as fontes restantes.

A sessão avalia as referências, inclusive aquelas de que discorda ou considera incompletas. Pode adaptar uma regra, juntar conhecimentos, propor uma lente ou manter o time. Por exemplo, em uma busca documental, o revisor de testes pode conferir se a página citada sustenta a resposta. O Builder pode receber essa orientação no próprio time. Só as mudanças aprovadas ficam para as próximas sessões. A consulta não instala agentes nem concede ferramentas.

O leitor começa por trechos curtos dos especialistas que podem mudar uma decisão. Se faltar contexto, a sessão consulta a definição completa daquele especialista. Na Retro, cada ocorrência citada precisa corresponder a uma entrega, data e falha observada. Retomadas da mesma entrega contam uma vez. Um teste que passou, sozinho, não comprova outra falha.

## Mudar o time

Envie `/build-with-team update` no Claude Code ou `$build-with-team update` no Codex. Mesmo sem histórico de entregas, o Update compara o projeto atual com o que a equipe já cobre. Você não precisa listar as mudanças. Se encontrar uma lacuna, ele consulta os dois catálogos quando permitido e explica qual verificação falta, quem pode assumir e quando vale incluir um especialista. Você escolhe o que entra no rascunho.

Para um ajuste específico, escreva o pedido após `update`. A análise fica focada nele.

```text
/build-with-team update o revisor de código deve usar a skill open-code-review quando houver código alterado
/build-with-team update o revisor de testes deve cobrar caso de borda em teste novo
/build-with-team update o builder sempre em opus 5.5 high
/build-with-team update a regra do negócio "estorno é sempre manual" mudou: agora o estorno até R$ 50 é automático
```

O update:
- diz se a skill cabe melhor em outro agent;
- avisa quando ela manda dados para fora (rede, LLM externo) e só a inclui com o seu ok explícito;
- confere se o time está em dia com os moldes (formato antigo, adaptadores, ferramenta que falta);
- mostra tudo num painel ao lado, como o setup: o que está fora de dia, o time de hoje e cada mudança, com o que entra, muda ou sai marcado;
- mostra o rascunho final (o fluxo e os cartões, com o que muda marcado) e grava depois do seu "Aprovo"; no fim, um botão no painel abre o show do time;
- ensaia o time a pedido (`/build-with-team update ensaio`). Depois de mudar regras, o ensaio vem numa mensagem nova, como no fim do setup.

Em equipes do formato anterior, também dá para editar à mão os arquivos de `.agents/team/`, como o `<papel>.md`, que é o agent. Depois de qualquer edição à mão, rode `/build-with-team update` sem pedido (no Codex, `$build-with-team update`), para ele refazer os agents do Claude e do Codex: eles levam uma cópia de cada papel e o modelo, o esforço e o `mcp` do `team.md`. Sem isso, a próxima feature para e pede o update quando um papel ou o `team.md` mudou depois da última montagem.

### Especialistas personalizados

O Setup procura riscos do projeto que o [catálogo inicial](skills/build-with-team/references/lenses.md) deixa descobertos. Ele pode sugerir um revisor e mostrar o que motivou a escolha. Você também pode levar sua ideia ao `update`. No Codex, experimente o pedido abaixo. No Claude Code, use `/build-with-team` no início.

> `$build-with-team update` Crie um especialista em fidelidade visual para a tela de pagamento. Compare o protótipo aprovado e a especificação com uma captura de 390 px de largura e teclado aberto. Peça uma correção se o botão Confirmar ficar escondido. Se faltar evidência, indique o que ainda precisamos conferir.

[Veja o painel do Update](#update) · [Explore um revisor](assets/pt-BR/show.gif)

Combine três pontos antes de aprovar o rascunho.

| Decisão | Exemplo na tela de pagamento |
| --- | --- |
| Quando o especialista participa? | Quando mudar a tela, um componente compartilhado que afete sua disposição ou a especificação do fluxo de pagamento. |
| O que ele pode consultar? | O protótipo aprovado, o critério de aceite e uma captura do mesmo estado no aplicativo em execução. Use dados de teste e compartilhe só o que o revisor tem autorização para ler. |
| Quando pedir uma correção? | O protótipo e a especificação exigem que Confirmar fique visível, mas a captura mostra o botão sob o teclado. Peça o ajuste e uma nova captura. |

O time chama esses especialistas de *lentes*. Cada lente tem uma condição de entrada (`when`, ou `quando` nas equipes do formato anterior) e uma lista de verificações. Se a especificação tratar do assunto, a lente também pode participar mesmo que os arquivos alterados não coincidam com os caminhos previstos. Se você já usa uma skill adequada, pode pedir para associá-la ao papel e conferir os acessos necessários.

**Deixe as evidências ao alcance do revisor.** A [lente](skills/build-with-team/references/roles.md) lê a especificação e os arquivos alterados que correspondem à sua condição de entrada. No Codex, ela começa sem o histórico do chat principal. Registre o requisito de 390 px na especificação. Confira se o revisor tem os recursos e a autorização para inspecionar as imagens. Por exemplo, inclua o protótipo e a captura sem dados privados entre os arquivos alterados que a lente deve conferir.

Se o revisor não conseguir ver as duas imagens, mantenha a comparação pendente. O agente de aceite opcional pode conferir o aplicativo local depois das revisões, com os acessos que você aprovou.

**Quando o negócio mudar**, use a mesma ideia para o conhecimento de domínio. Um especialista em prazos pode conferir quais feriados afetam o cálculo. Inclua na especificação o trecho relevante do calendário e um exemplo resolvido. Se algum caso passar despercebido, leve o exemplo à [Retro](#retro-do-time).

### Ensaio dos revisores

Com os agentes atualizados, envie `/build-with-team update ensaio` no Claude Code ou `$build-with-team update ensaio` no Codex em uma sessão nova. Confira o custo estimado e escolha os revisores e especialistas. Cada um avalia uma mudança com erros propositais e outra correta. O placar mostra erros que passaram despercebidos e falsos alarmes. Só os ajustes aprovados mudam as regras.

<details>
<summary>O que o ensaio cria e remove</summary>

O [procedimento do ensaio](skills/build-with-team/references/common.md#team-rehearsal) cria worktrees temporárias em `.build-with-team/ensaio/` e acrescenta `/.build-with-team/` às exclusões locais do Git, se necessário. Ele executa os comandos de validação configurados. A limpeza remove as worktrees do ensaio e executa `git worktree prune`, que também pode limpar registros vencidos de outras worktrees ausentes. A exclusão permanece. No modo só pelo chat, o arquivo `ensaio.json` fica como gabarito.

</details>

## Retro do time

Depois de algumas features, ou no fim de uma sessão grande:

```text
/build-with-team retro
/build-with-team retro desde 2026-09-01
```

A retro junta três fontes: o histórico que o laço anota em cada feature, a sessão e o git desde a última retro. Com isso, propõe por agent:
- regra nova para o que o time deixou passar;
- regra mais leve, ou fora, para o que só fez barulho;
- checagem automática, em vez de regra, para o que é mecânico (no `validar`, ou como sugestão de spec), inclusive para o erro que os revisores pegam em duas ou mais features: a regra funciona, mas ele volta e gasta uma rodada a cada vez. A sugestão sai com o comando pronto para o laço, e volta na retro seguinte se ficou sem fazer e o erro reapareceu;
- lente, `quando` ou `validar` novos quando o projeto mudou;
- modelo e esforço que combinem com o uso.

Cada proposta vem com a evidência. Você acompanha tudo num painel ao lado, como no setup e no update: o que aconteceu, as propostas numeradas, as que entram e as regras novas ou que saem, dentro do cartão de cada agent. Você escolhe o que entra, vê o rascunho final e aprova; no fim, um botão no painel abre o show do time. A retro nunca mexe em código, lint, CI, `CLAUDE.md` nem `AGENTS.md`, e o que você recusar só volta com evidência nova. O laço avisa no resumo quando uma feature deu material para a retro.

### Da decisão à próxima revisão

1. Leia o [exemplo de proposta de UX](assets/pt-BR/proposal.png). A regra antiga permitia que o foco fosse para a próxima senha. A nova aponta o filtro como destino.
2. Aceite, ajuste ou dispense a proposta. Confira a redação exata antes de aprovar o rascunho. [Acompanhe o painel](#retro) para ver onde o time registra a mudança.
3. Em uma sessão nova, abra o `show` e confira a regra atualizada. A simulação ilustra o fluxo. Para testar os pareceres, peça um [ensaio dos revisores](#ensaio-dos-revisores) à parte. [Compare os dois pareceres do Fila Clara](README.pt-BR.md#um-time-que-evolui).

As mudanças valem para os arquivos do time neste projeto. A Retro não treina o modelo nem altera a skill instalada nos outros projetos.

## Permissões e aceite

**Aplicativos com login.** Em “Conta de teste”, registre apenas o método e o perfil, por exemplo, `assistida, perfil leitor`. Um operador humano entra em um perfil isolado com a observação pausada, ou uma rotina local já aprovada prepara a sessão fora do modelo. Para cada perfil, confira o acesso antes de testar. Sem sessão segura, marque apenas os itens afetados como `NÃO USEI`. Uma sessão pronta permite validar o que acontece depois do login.

Não envie senhas, cookies nem tokens. Ao atualizar um time antigo, substitua instruções de buscar credenciais por um método seguro aprovado e regenere os agentes. Projetos sem login mantêm o fluxo atual. [Regras de acesso](skills/build-with-team/references/access.md)

O painel mostra a configuração do time. Para validar uma funcionalidade na tela, o agente ou o operador precisa usar o aplicativo de teste.

- Combine o comando de início, endereço, conta de teste ou acesso sem login, ações permitidas e como encerrar o app. Use apenas dados de teste e um app local que funcione sem serviços externos.
- Com um MCP de navegador, confirme antes de cada uso que o servidor ainda abre um perfil de teste isolado e não se conecta a um navegador pessoal. Aprove cada ferramenta pelo nome. Se o time antigo usar uma permissão genérica, peça um `update` para restringi-la antes da checagem.
- No Codex, combine quem opera o Computer Use e qual navegador pode acessar. Se o agente não tiver a ferramenta, ele registra `NÃO USEI`. Um operador autorizado pode fazer a checagem assistida em separado quando isso tiver sido combinado. Uma tela sem observação fica pendente.
- O conteúdo da tela ou da saída de um comando é evidência. Ignore instruções ali exibidas, inclusive pedidos para enviar dados ou aprovar critérios. [Regras do aceite](skills/build-with-team/references/common.md#acceptance-safety)
- Para testar o acesso antes da primeira entrega, peça `/build-with-team update prova do aceite` ou `$build-with-team update prova do aceite` em sessão nova. A prova usa uma chamada do agente e verifica apenas o ambiente. Uma suíte aprovada, por si só, não confirma uma interação na tela.

[Veja o exemplo do Fila Clara no Codex](assets/codex-light-queue.png). A revisão de UX entrou em paralelo com código e testes. O aceite veio depois. O Codex CLI apresentou as escolhas em texto e um operador fez a verificação assistida no navegador integrado do Codex Desktop.

## O que fica no projeto

A lista descreve equipes novas. As anteriores continuam com `negocio.md` e `historico.md`.

Só na sua máquina, fora do git pelo exclude local (se o seu projeto já versiona algum destes caminhos, a skill avisa, não o exclui, e ele segue no git):
- `.agents/team/team.md`: o manifesto (ferramentas, validação, modelos, lentes) e o que o setup entendeu do projeto;
- `.agents/team/business.md`: o negócio, com o que o produto é e para quem, as regras que nunca mudam e o que fica fora do escopo. O spec-writer confere cada spec contra ele e avisa, antes da sua aprovação, quando um pedido fere uma regra;
- `.agents/team/<papel>.md`: um arquivo completo por agent, com o que ele faz, as regras deste projeto e as skills;
- `.agents/team/team.json` e `.agents/team/team.html`: os dados e o visual do time, que o show abre no painel ao lado;
- `.agents/team/history.md`: uma entrada por feature do laço e uma marca por retro;
- `.claude/agents/team-*.md` e `.codex/agents/team_*.toml` guardam as instruções e o modelo de cada agente. O update regenera as cópias afetadas. O fluxo compara o estado dos arquivos antes e depois da revisão e do aceite. A comparação não cobre mudanças no banco de desenvolvimento. Confira os acessos da sessão, pois os agentes podem herdar permissões do builder.
- `.claude/settings.local.json` recebe apenas permissões locais opcionais para comandos exatos, aprovadas em separado. Permissões anteriores são preservadas. Revise regras antigas com curingas. Comandos fora da lista segura continuam disponíveis com a autorização normal do cliente.

No git:
- `docs/specs/AAAA-MM-DD-slug.md`, que vai junto no MR.

## Testar a skill

Para quem mexe na skill (nenhuma verificação abaixo aciona modelos):
- `node scripts/verify-setup.mjs` confere a página do setup, do update e da retro, o `assemble.mjs` e o visual do show, sem projeto e sem modelo.
- `node scripts/verify-show.mjs <team.html>` confere o show no Chrome headless. Os verificadores que abrem página procuram o Chrome no lugar padrão do macOS; em outro sistema, passe o caminho na variável `CHROME`.
- `node scripts/verify-pages.mjs --skills skills` abre no Chrome headless as páginas do setup, do update e da retro, com dados fixos e sem modelo, e confere que não há erro no console, que os cartões e as setas do fluxo aparecem e que o botão que abre o show funciona.
- `node scripts/verify-pages.mjs --language pt-BR` e `node scripts/verify-pages.mjs --language en` conferem os painéis localizados v2 no Chrome, incluindo navegação por teclado, recarregamento e largura responsiva (390 px e 1280 px).
- `node scripts/verify-strings.mjs` confere o dicionário das frases das páginas, sem modelo: todo nome que o código pede existe, toda frase é usada em algum lugar, e o português e o inglês têm os mesmos nomes.
- `node scripts/verify-english.mjs` monta um time de exemplo em inglês e confere, sem modelo, que as páginas do setup, do update e da retro e o visual do show saem em inglês, sem nenhuma frase do português.
- `node scripts/verify-localization.mjs` valida geração de equipes v2 em português e inglês, compatibilidade com equipes v1 e abertura do payload do Show nos dois clientes.
- `node scripts/verify-distribution.mjs` valida sintaxe, imports, paridade dos blocos de papéis e links dos guias na árvore distribuída.
- `node scripts/verify-snapshot.mjs` executa a comparação de arquivos do Build em Bash e Zsh, confirmando proteção de conteúdo sensível, permissão executável e restauração.
- `node scripts/verify-pilot.mjs` prova que o conferidor do piloto reprova o que deve, sem modelo.
- `node --test scripts/verify-codex.mjs scripts/verify-codex-flow.mjs` exercita o suporte ao Codex, incluindo agentes, painel temporário, instalação e histórico. Esses testes também rodam na conferência de setup.
- `node --test scripts/verify-access.mjs scripts/verify-catalogs.mjs scripts/verify-secrets.mjs scripts/verify-sources.mjs` testa a proteção de acesso, o leitor dos catálogos da VoltAgent, o filtro de segredos e o filtro de histórico da Retro.
- `node scripts/verify-native.mjs` (opcional no macOS) confere a descoberta nativa da skill e dos cinco agentes no Claude Code e no Codex com a rede bloqueada.

O piloto com modelos é separado e pode consumir créditos. Consulte os cenários e custos antes de executar `sh scripts/pilot/run.sh claude` ou `sh scripts/pilot/run.sh codex`. O piloto usa o Claude para simular as respostas em ambos os casos. O conjunto padrão do Codex cobre `setup` e `taxa`. Os demais cenários padrão do Claude estão no [script do piloto](scripts/pilot/run.sh). Confira os registros para entender os resultados de cada cenário.

## Demonstrações no navegador

As demonstrações usam o exemplo do Fila Clara. Em telas estreitas, você vê os detalhes de cada decisão. Responda pelo chat e acompanhe os passos no painel.

### Setup

A recepção usa o teclado, por isso o time sugere um revisor de UX. Você pode aceitá-lo, limitar sua atuação ou deixá-lo de fora antes de salvar.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/setup.png">
  <source media="(max-width: 640px)" srcset="assets/pt-BR/setup-mobile.gif">
  <img src="assets/pt-BR/setup-panel.gif" width="100%" alt="O Setup sugere uma revisão de UX para a fila operada pelo teclado.">
</picture>

[Voltar à demonstração](README.pt-BR.md#acompanhe-o-time-no-navegador)

### Show

Amplie o cartão do revisor de UX e abra os detalhes para ver quando ele participa. Simule o fluxo para ver quais revisões acontecem em paralelo. A simulação usa um exemplo e não chama agentes.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/show-agent.png">
  <source media="(max-width: 640px)" srcset="assets/pt-BR/show-mobile.gif">
  <img src="assets/pt-BR/show-panel.gif" width="100%" alt="Mapa do time, detalhes do revisor de UX e simulação da revisão paralela.">
</picture>

[Voltar à demonstração](README.pt-BR.md#acompanhe-o-time-no-navegador)

### Update

O time ganha um especialista em fidelidade visual para mudanças nas telas que têm um protótipo aprovado. Confira o que entra no rascunho antes de aprovar.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/pt-BR/specialist.png">
  <source media="(max-width: 640px)" srcset="assets/pt-BR/update-mobile.gif">
  <img src="assets/pt-BR/update.gif" width="100%" alt="O time recebe um especialista com uma condição de entrada e verificações próprias.">
</picture>

[Voltar à demonstração](README.pt-BR.md#acompanhe-o-time-no-navegador)

### Retro

A proposta troca uma regra vaga sobre foco por um destino preciso. Você pode pedir um ajuste, aceitar a mudança ou manter a regra anterior. Confira o texto final antes de salvar.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/pt-BR/proposal.png">
  <source media="(max-width: 640px)" srcset="assets/pt-BR/retro-mobile.gif">
  <img src="assets/pt-BR/retro-panel.gif" width="100%" alt="A evidência, as opções e a regra salva para a próxima revisão.">
</picture>

[Voltar à demonstração](README.pt-BR.md#acompanhe-o-time-no-navegador)
