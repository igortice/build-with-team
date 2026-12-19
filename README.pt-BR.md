<h1 align="center"><img src="assets/branding/banner.svg" width="100%" alt="Build with Team para Claude Code e OpenAI Codex"></h1>

<p align="center"><strong>Seu projeto evolui. Seu time de IA também deveria evoluir.</strong></p>

O Build with Team sugere especialistas para o seu projeto no **Claude Code** e no **OpenAI Codex**. Explore a proposta no navegador. Você pode aceitar, ajustar ou recusar cada sugestão. Com a Retro, as lições que você aprova orientam a próxima revisão.

<p align="center">
  <a href="README.md">English</a> · <strong>Português (Brasil)</strong> ·
  <a href="#primeiros-passos">Primeiros passos</a> · <a href="#conheça-o-time">Conheça o time</a> ·
  <a href="#um-time-que-evolui">Retro</a> · <a href="#acompanhe-o-time-no-navegador">Painéis</a> ·
  <a href="HOW-IT-WORKS.pt-BR.md">Guia</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="LICENSE">MIT</a>
</p>

<p align="center"><a href="https://www.skills.sh/igortice/build-with-team/build-with-team"><img src="https://skills.sh/b/igortice/build-with-team" alt="Build with Team no skills.sh"></a></p>

## Veja em ação

Na simulação, você aprova a especificação, os agentes revisam código e testes em paralelo e o time mostra o resultado de cada requisito.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 640px)" srcset="assets/pt-BR/flow-mobile.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/show-flow.png">
  <source media="(max-width: 640px)" srcset="assets/pt-BR/feature-mobile.gif">
  <img src="assets/simulation.gif" width="100%" alt="Você aprova a especificação, a sessão implementa, os revisores trabalham em paralelo e o time apresenta os resultados.">
</picture>

[GIF original com aceite opcional](assets/simulation.gif) · [Fluxo atual de uma loja fictícia](assets/show-flow.png) · [Conhecer um caso real de retrospectiva](#um-time-que-evolui)

## Primeiros passos

Em um projeto Git com Node.js 22.20 ou superior, instale **uma skill para os cinco modos**. Selecione Claude Code, OpenAI Codex ou ambos no instalador.

```bash
npx skills add igortice/build-with-team --skill build-with-team
```

Envie `/build-with-team setup` no **Claude Code** ou `$build-with-team setup` no **Codex**. Escolha o painel no navegador para acompanhar. Responda pelo chat, confira os papéis e os comandos sugeridos e aprove o rascunho quando estiver pronto.

O Setup reconhece o português da conversa. Equipes novas usam nomes de arquivo em inglês e escrevem as instruções, os títulos e os relatórios em português. Equipes anteriores preservam o formato que já utilizam. Em um chat novo sem texto anterior, você também pode acrescentar `em português do Brasil` (por exemplo, `$build-with-team setup em português do Brasil`).

Depois de salvar, abra uma sessão nova no projeto confiável no Codex. No Claude Code, reinicie quando solicitado. Explore o time com `show` e peça uma pequena funcionalidade.

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team show` | `$build-with-team show` |
| `/build-with-team build mostrar só as senhas pendentes da fila` | `$build-with-team build mostrar só as senhas pendentes da fila` |

[Já usava as cinco skills separadas?](HOW-IT-WORKS.pt-BR.md#instalar) · [Todos os comandos](#comandos)

## Por que criei o Build with Team

Eu já conseguia coordenar vários agentes na mesma entrega. Mas, conforme o projeto mudava, ainda cabia a mim lembrar cada revisor do que tínhamos aprendido na entrega anterior.

Se um problema passava pela revisão, eu queria mudar o que o revisor conferia dali em diante. Se surgia uma área nova no projeto, queria trazer para o time alguém que soubesse o que procurar. Foi por isso que criei o Build with Team.

## Um time que evolui

**O que seu revisor vai fazer diferente na próxima entrega?**

No Fila Clara, um aplicativo de demonstração, a recepção atende pelo teclado. Com o filtro **Só pendentes** ativo, a senha A01 desaparece da lista assim que é atendida. O foco deve ir para a próxima senha ou voltar ao filtro?

Para o revisor de UX, qualquer controle utilizável servia. Explicamos qual era o destino certo e aprovamos uma regra mais precisa na `retro`.

<picture>
  <source media="(max-width: 640px)" srcset="assets/pt-BR/evolution-mobile.svg">
  <img src="assets/pt-BR/evolution.svg" width="100%" alt="Da entrega à próxima revisão. Você pode ajustar, aprovar ou recusar uma proposta. Só as mudanças aprovadas entram no time.">
</picture>

Abrimos uma **sessão nova do Codex** e apresentamos dois cenários ao revisor sem repetir a regra.

| Para onde foi o foco | Parecer do revisor de UX |
| --- | --- |
| Para o botão de atender a próxima senha, A03 | **Pediu correção.** O botão era utilizável, mas o destino estava errado. |
| De volta ao filtro **Só pendentes** | **Aprovou.** O foco voltou ao filtro. |

O projeto guarda as regras aprovadas em `.agents/team/`. A Retro também pode sugerir a remoção de uma regra que gera falsos alarmes, a criação de um especialista ou a automação de uma verificação recorrente. Se for preciso escrever um teste novo, isso vira uma tarefa separada.

Você escolhe as propostas e aprova o rascunho final. Uma sugestão recusada só volta com novas evidências.

[Leia a proposta ilustrada](assets/pt-BR/proposal.png) · [Ver a proposta de teste do Mercado Aurora](assets/retro.png) · [Veja o foco mudar](assets/pt-BR/retro.gif) · [Como a Retro escolhe as propostas](HOW-IT-WORKS.pt-BR.md#retro-do-time)

## Conheça o time

**Comece pelas recomendações.** Com sua autorização, o Setup lê o projeto, confirma suas prioridades e explica os riscos que encontrou. Três agentes formam o time inicial. Um prepara a especificação e os outros dois revisam o código e os testes de forma independente. A sessão atual implementa a funcionalidade.

> **Exemplo de sugestão**<br>
> A recepção opera a fila pelo teclado. Recomendo um revisor de UX para mudanças na fila e na navegação por teclado. Como a mudança afeta só a exibição das senhas, deixaria o especialista em dados de fora por enquanto.

Você pode aceitar a configuração recomendada, escolher item por item ou propor outro time. Ajuste papéis, modelos e verificações antes de salvar. Quando o projeto mudar, envie `update` sem argumentos para reavaliar lacunas de cobertura ou peça um ajuste específico.

### Crie seus próprios especialistas

O Setup e o Update consultam [áreas de conhecimento](skills/build-with-team/references/knowledge-areas.md) junto ao [catálogo inicial](skills/build-with-team/references/lenses.md) (UX, segurança, dados, concorrência, prompts de IA e n8n). Quando há acesso permitido, também comparam os catálogos públicos da VoltAgent para [Claude Code](https://github.com/VoltAgent/awesome-claude-code-subagents) e [Codex](https://github.com/VoltAgent/awesome-codex-subagents). Você acompanha a consulta e vê qual verificação cada proposta acrescenta. O time pode continuar como está. [Quando a consulta acontece e quais dados saem](HOW-IT-WORKS.pt-BR.md#referências-de-especialistas).

**Imagine uma tela de pagamento que passou nos testes.** No protótipo aprovado, o botão Confirmar fica visível durante a digitação. Na captura da tela com 390 px de largura, o teclado cobre o botão. Com acesso às duas referências, um especialista em fidelidade visual poderia pedir uma correção antes da entrega.

> **Exemplo de parecer · Fidelidade visual**<br>
> O cliente precisa fechar o teclado para confirmar o pedido. Mantenha o botão visível como prevê a especificação e apresente uma nova captura com o teclado aberto.

Um especialista em pagamentos poderia identificar uma cobrança duplicada ao reprocessar um evento. Outro, em prazos, poderia perceber que o cálculo incluiu um feriado. Você descreve essas regras com suas próprias palavras.

[Configure um especialista](HOW-IT-WORKS.pt-BR.md#especialistas-personalizados) · [Ver o rascunho do Mercado Aurora](assets/setup.png) · [Veja a proposta de time](assets/pt-BR/setup.gif)

## Acompanhe o time no navegador

Ao escolher o modo visual, a skill abre um painel no próprio cliente ou no navegador. Você responde no chat e acompanha cada mudança passo a passo. As demonstrações usam os painéis HTML da skill com dados e respostas de exemplo.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/pt-BR/proposal.png">
  <source media="(max-width: 640px)" srcset="assets/pt-BR/browser-tour-mobile.gif">
  <img src="assets/pt-BR/browser-tour.gif" width="100%" alt="O Setup explica cada papel, o Show abre o revisor de UX, o Update inclui um especialista visual e a Retro compara as regras de foco.">
</picture>

| Demonstração | O que observar |
| --- | --- |
| [Setup](HOW-IT-WORKS.pt-BR.md#setup) | Entenda por que um revisor foi sugerido e confira o rascunho antes de salvar. |
| [Show](HOW-IT-WORKS.pt-BR.md#show) | Abra um agente, consulte as regras e simule o fluxo sem acionar os revisores. |
| [Update](HOW-IT-WORKS.pt-BR.md#update) | Compare o time atual com a proposta que inclui um especialista visual. |
| [Retro](HOW-IT-WORKS.pt-BR.md#retro) | Veja a evidência, as consequências de aceitar ou recusar e a regra que vai mudar. |

[Rascunho do Setup](assets/setup.png) · [Mapa do time](assets/show-flow.png) · [Por dentro de um revisor](assets/show-agent.png) · [Exemplo de retrospectiva](assets/retro.png)

## Como funciona

**Você aprova os critérios antes da implementação.** Se os estornos exigem autorização manual e você pede para automatizá-los, o agente de especificação pode apontar o conflito. Você decide se muda o pedido, abre uma exceção ou revê a regra de negócio.

<picture>
  <source media="(max-width: 640px)" srcset="assets/pt-BR/flow-mobile.svg">
  <img src="assets/pt-BR/flow.svg" width="100%" alt="Após a aprovação, a sessão implementa. Código, testes e especialistas revisam em paralelo. As correções voltam à revisão antes do resumo.">
</picture>

[Diagrama vertical](assets/pt-BR/flow-mobile.svg) · [Diagrama horizontal](assets/pt-BR/flow.svg)

\* Especialistas, comando de validação final e agente de aceite são opcionais. Cada especialista entra conforme as regras do seu papel. A sessão tem até duas rodadas de correção. Quando as verificações exigidas passam, o agente de aceite pode usar o aplicativo local. Você recebe as evidências e decide se abre o PR ou MR.

O resumo separa o que passou nos testes do que alguém observou no aplicativo em execução. Se uma tela ainda precisa ser verificada, você vê qual requisito ficou pendente.

### Coloque os revisores à prova

O especialista percebe um erro e deixa passar uma mudança correta? No [ensaio opcional do time](HOW-IT-WORKS.pt-BR.md#ensaio-dos-revisores), os revisores recebem uma mudança com uma violação proposital e outra correta em worktrees temporárias do Git. O placar mostra erros que passaram despercebidos e falsos alarmes. Você decide quais regras ajustar.

## Claude Code e OpenAI Codex

Exercitamos os cinco modos em dois projetos locais descartáveis. Selecione uma imagem para ampliar o painel de cada time.

| Claude Code · Pedido Fácil | OpenAI Codex · Fila Clara |
| --- | --- |
| [![Time do checkout com revisão de segurança e aceite por comando.](assets/pt-BR/claude.png)](assets/pt-BR/claude.png) | [![Time da fila com revisão de UX e aceite na tela.](assets/codex-light-queue.png)](assets/codex-light-queue.png) |
| Responda no chat. Acompanhe o painel lateral. Se o navegador abrir um arquivo local, recarregue a página a cada escolha. | Envie sua resposta pelo cartão quando disponível ou responda no chat. O painel local temporário é atualizado automaticamente. |
| Agentes em `.claude/agents/` | Agentes em `.codex/agents/` |

No Fila Clara, o Codex CLI apresentou as escolhas em texto. Um operador autorizado conferiu o aplicativo no navegador do Codex Desktop. Registramos essa evidência separadamente das verificações do próprio agente.

## Comandos

Envie pelo chat. Você também pode informar o caminho de uma especificação existente.

| Modo | Claude Code | OpenAI Codex |
| --- | --- | --- |
| [Montar](skills/build-with-team/modes/setup.md) | `/build-with-team setup` | `$build-with-team setup` |
| [Ver](skills/build-with-team/modes/show.md) | `/build-with-team show` | `$build-with-team show` |
| [Reavaliar o time](skills/build-with-team/modes/update.md) | `/build-with-team update` | `$build-with-team update` |
| [Pedir um ajuste](skills/build-with-team/modes/update.md) | `/build-with-team update incluir lente de UX` | `$build-with-team update incluir lente de UX` |
| [Desenvolver](skills/build-with-team/modes/build.md) | `/build-with-team build adicionar filtro` | `$build-with-team build adicionar filtro` |
| [Aprender](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

## Segurança e privacidade

- Confira comandos e permissões. Os agentes podem herdar os acessos da sessão. Mantenha privada a URL temporária do [painel do Codex](skills/build-with-team/references/codex.md).
- Use aplicativo local, dados de teste e ações aprovadas no [aceite](skills/build-with-team/references/common.md#acceptance-safety). Uma interação na tela fica pendente até que alguém a verifique.
- Em 13 de dezembro de 2026, a [Snyk](https://www.skills.sh/igortice/build-with-team/build-with-team/security/snyk) apontou riscos no uso de credenciais de teste, no conteúdo de terceiros e nas alterações de configuração local. O relatório não identificava o commit. Consulte as [proteções de acesso](skills/build-with-team/references/access.md), as [instruções dos agentes](skills/build-with-team/SKILL.md#common-rules) e os [arquivos que a skill grava](HOW-IT-WORKS.pt-BR.md#o-que-fica-no-projeto). [Pedido de reavaliação](https://github.com/vercel-labs/skills/issues/3061)

## Perguntas frequentes

**Todo pedido aciona o time?** Se já existe um time e você pede uma implementação comum, a skill pergunta se deve usá-lo ou trabalhar diretamente. Para chamar o time, mencione-o pelo nome ou use o comando de desenvolvimento.

**O time consome mais tokens?** Pode consumir. Cada revisor faz sua própria análise, e uma correção pode exigir outra rodada. Para começar, use os três agentes iniciais e adicione especialistas apenas quando a mudança exigir.

**O que entra no Git?** As especificações em `docs/specs/` podem ser versionadas. Os arquivos em `.agents/team/` e os agentes dos clientes usam exclusões locais. Arquivos já versionados continuam no Git. [Lista completa](HOW-IT-WORKS.pt-BR.md#o-que-fica-no-projeto)

**Dá para trabalhar sem o painel?** Sim. Escolha só o chat durante a configuração. O aceite visual ainda exige acesso ao aplicativo.

## Inspirações e agradecimentos

Para aprender com sessões anteriores, me inspirei na [Retro do Matt Pocock](https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md). A divisão de responsabilidades teve como referência o [trabalho do Google com subagentes especializados](https://developers.googleblog.com/en/subagents-have-arrived-in-gemini-cli/). A [fábrica de software do ZazenCodes](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code) me inspirou a coordenar a entrega da especificação à revisão.

## Como contribuir

[Execute as verificações locais](HOW-IT-WORKS.pt-BR.md#testar-a-skill) ou [relate um problema](https://github.com/igortice/build-with-team/issues). Informe o cliente, o modo e um exemplo mínimo sem dados privados.

[Changelog](CHANGELOG.md) · [Licença MIT](LICENSE) · [Avisos de terceiros](skills/build-with-team/references/vendor/THIRD_PARTY_NOTICES.md)
