<h1 align="center"><img src="assets/branding/banner.svg" width="100%" alt="Build with Team para Claude Code e OpenAI Codex"></h1>

<p align="center"><strong>Um time de desenvolvimento com IA sob medida para o seu projeto.</strong></p>

Monte um time de agentes especializados que conhece seu projeto, revisa código e testes em paralelo e evolui a cada retrospectiva que você aprova.

Da especificação à entrega, você decide o que entra no projeto.

<p align="center">
  <a href="README.md">English</a> · <strong>Português (Brasil)</strong> ·
  <a href="#primeiros-passos">Primeiros passos</a> · <a href="#conheça-o-time">Conheça o time</a> ·
  <a href="#um-time-que-evolui">Retro</a> · <a href="COMO-FUNCIONA.md">Guia</a> · <a href="LICENSE">MIT</a>
</p>

<p align="center"><a href="https://www.skills.sh/igortice/build-with-team/build-with-team"><img src="https://skills.sh/b/igortice/build-with-team" alt="Build with Team no skills.sh"></a></p>

## Veja em ação

Acompanhe a simulação de uma entrega, do pedido inicial ao resultado de cada requisito.

[![Você aprova a especificação, a sessão implementa, os revisores trabalham em paralelo e o time apresenta os resultados.](assets/simulacao.gif)](assets/simulacao.gif)

[Ampliar o GIF](assets/simulacao.gif) · [Imagem estática](assets/show-fluxo.png) · [Conhecer um caso real de retrospectiva](#um-time-que-evolui)

## Primeiros passos

### 1. Instale pelo terminal

Em um projeto Git com Node.js 22.20 ou superior, instale **uma skill com cinco modos**. Selecione o cliente que você usa no instalador.

```bash
npx skills add igortice/build-with-team --skill build-with-team
```

### 2. Monte seu time

A partir daqui, envie os comandos no **chat** do cliente escolhido.

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team setup` | `$build-with-team setup` |

**Para usar português do Brasil desde o início**, acrescente `em português do Brasil` ao comando de Setup. Por exemplo, no Codex, envie `$build-with-team setup em português do Brasil`.

Confira os papéis, as regras e os comandos de validação antes de aprovar o rascunho. No Codex, abra uma sessão nova no projeto confiável após salvar o time. No Claude Code, reinicie quando solicitado.

### 3. Explore o painel

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team show` | `$build-with-team show` |

Selecione um agente para ver suas regras ou simule uma entrega sem alterar o código do projeto.

### 4. Desenvolva sua primeira funcionalidade

Troque o exemplo da fila por um pedido pequeno do seu projeto. Revise e aprove os critérios antes da implementação.

| Claude Code | OpenAI Codex |
| --- | --- |
| `/build-with-team build mostrar só as senhas pendentes da fila` | `$build-with-team build mostrar só as senhas pendentes da fila` |

[Já usava as cinco skills separadas?](COMO-FUNCIONA.md#instalar) · [Todos os comandos](#comandos)

## Por que usar o Build with Team?

**Identifique conflitos antes de implementar.** Se estornos exigem autorização manual, o agente de especificação pode apontar o conflito em um pedido para automatizá-los. Você decide como seguir.

**Saiba quem conferiu cada requisito.** Um teste aprovado e uma interação observada na tela são evidências diferentes. O resumo mostra o que passou, o que precisa de ajuste e o que ainda depende de uma pessoa.

**Leve decisões para as próximas sessões.** Uma regra de negócio pode orientar o revisor na próxima entrega, mesmo em uma conversa nova. Você escolhe o que fica.

## Conheça o time

Com sua autorização, o Setup lê o repositório e propõe três agentes iniciais. A própria sessão implementa a funcionalidade.

| Papel | Pergunta que responde |
| --- | --- |
| Agente de especificação | O que deve acontecer e como vamos conferir? |
| Implementação · sua sessão | O que precisa mudar para atender aos critérios aprovados? |
| Revisor de código | A mudança cumpre a especificação e respeita as regras do projeto? |
| Revisor de testes | Os testes detectariam uma implementação incorreta? |
| Especialista opcional | A mudança afeta acessibilidade, segurança ou integridade dos dados? |
| Agente de aceite opcional | O que consigo confirmar no aplicativo local com os acessos aprovados? |

### Um time para cada projeto

Uma fila de atendimento pode precisar de um especialista em UX para verificar o foco do teclado. Um serviço de compras pode exigir um revisor de segurança para conferir quem acessa um pedido. Defina quando cada especialista entra, escolha os modelos por papel e revise o rascunho antes de salvar.

![Exemplo ilustrado de configuração. Aos três agentes iniciais se juntam uma lente de UX e um agente de aceite.](assets/pt-BR/setup.gif)

[Abrir um rascunho de configuração](assets/setup.png) · [Entender o ensaio do time](COMO-FUNCIONA.md#da-proposta-à-entrega)

### Explore o painel

Use `show` para acompanhar o caminho de uma entrega, inspecionar regras e modelos ou simular uma funcionalidade. A demonstração alterna entre a visão geral e os detalhes de um revisor.

[![Visão geral do time e detalhes das verificações do especialista em segurança.](assets/pt-BR/show.gif)](assets/pt-BR/show.gif)

[Ampliar a demonstração](assets/pt-BR/show.gif) · [Fluxo completo](assets/show-fluxo.png) · [Por dentro do revisor](assets/show-agent.png)

## Como funciona

<picture>
  <source media="(max-width: 640px)" srcset="assets/pt-BR/flow-mobile.svg">
  <img src="assets/pt-BR/flow.svg" width="100%" alt="Após a aprovação, a sessão implementa. Código, testes e especialistas revisam em paralelo. As correções voltam à revisão antes do resumo.">
</picture>

[Diagrama vertical](assets/pt-BR/flow-mobile.svg) · [Diagrama horizontal](assets/pt-BR/flow.svg)

\* Especialistas, comando de validação final e agente de aceite são opcionais. Cada especialista entra conforme as regras do seu papel. A sessão tem até duas rodadas de correção. Quando as verificações exigidas passam, o agente de aceite pode usar o aplicativo local. Você recebe as evidências e decide se abre o PR ou MR.

## Um time que evolui

**Para onde vai o foco do teclado quando a última senha desaparece?**

No Fila Clara, um projeto de demonstração para recepção, a regra original de UX pedia que o foco permanecesse em um controle utilizável. Indicamos qual deveria ser esse controle. Aprovamos a regra na `retro` e consultamos o revisor em uma sessão nova do Codex.

![Exemplo ilustrado do Fila Clara. Ao esvaziar a fila, o foco volta ao botão Só pendentes.](assets/pt-BR/retro.gif)

O revisor indicou o botão **Só pendentes** e disse que pediria correção se o foco fosse para outro lugar. A regra fica nos arquivos do time no projeto. Você pode consultá-la no painel e ajustá-la com `update`.

[Ver uma retrospectiva](assets/retro.png) · [Como o time escolhe propostas](COMO-FUNCIONA.md#retro-do-time)

## Claude Code e OpenAI Codex

Exercitamos os cinco modos em dois projetos locais descartáveis. Selecione uma imagem para ampliar o painel de cada time.

| Claude Code · Pedido Fácil | OpenAI Codex · Fila Clara |
| --- | --- |
| [![Time do checkout com revisão de segurança e aceite por comando.](assets/pt-BR/claude.png)](assets/pt-BR/claude.png) | [![Time da fila com revisão de UX e aceite na tela.](assets/codex-fila-clara.png)](assets/codex-fila-clara.png) |
| Responda no chat. Acompanhe o painel lateral ou recarregue a página no navegador externo a cada escolha. | Envie sua resposta pelo cartão quando disponível ou responda no chat. O painel local temporário é atualizado automaticamente. |
| Agentes em `.claude/agents/` | Agentes em `.codex/agents/` |

No Fila Clara, o Codex CLI apresentou as escolhas em texto. Um operador autorizado conferiu o aplicativo no navegador do Codex Desktop. Registramos essa evidência separadamente das verificações do próprio agente.

## Comandos

Envie pelo chat. Você também pode informar o caminho de uma especificação existente.

| Modo | Claude Code | OpenAI Codex |
| --- | --- | --- |
| [Montar](skills/build-with-team/modes/setup.md) | `/build-with-team setup` | `$build-with-team setup` |
| [Ver](skills/build-with-team/modes/show.md) | `/build-with-team show` | `$build-with-team show` |
| [Ajustar](skills/build-with-team/modes/update.md) | `/build-with-team update incluir lente de UX` | `$build-with-team update incluir lente de UX` |
| [Desenvolver](skills/build-with-team/modes/build.md) | `/build-with-team build adicionar filtro` | `$build-with-team build adicionar filtro` |
| [Aprender](skills/build-with-team/modes/retro.md) | `/build-with-team retro` | `$build-with-team retro` |

## Segurança e privacidade

- Confira comandos e permissões. Os agentes podem herdar os acessos da sessão. Mantenha privada a URL temporária do [painel do Codex](skills/build-with-team/references/codex.md).
- Use aplicativo local, dados de teste e ações aprovadas no [aceite](skills/build-with-team/references/comum.md#acceptance-safety). Uma interação na tela fica pendente até que alguém a verifique.
- A [auditoria da Snyk de 3 de dezembro de 2026](https://www.skills.sh/igortice/build-with-team/build-with-team/security/snyk) apontou avisos adiados numa versão anterior. O [fluxo atual](skills/build-with-team/modes/build.md) comunica alertas de segurança imediatamente. [Pedido de reavaliação](https://github.com/vercel-labs/skills/issues/3061)

## Perguntas frequentes

**Todo pedido aciona o time?** Se já existe um time e você pede uma implementação comum, a skill pergunta se deve usá-lo ou trabalhar diretamente. Para chamar o time, mencione-o pelo nome ou use o comando de desenvolvimento.

**O time consome mais tokens?** Pode consumir. Cada revisor faz sua própria análise, e uma correção pode exigir outra rodada. Para começar, use os três agentes iniciais e adicione especialistas apenas quando a mudança exigir.

**O que entra no Git?** As especificações em `docs/specs/` podem ser versionadas. Os arquivos em `.agents/team/` e os agentes dos clientes usam exclusões locais. Arquivos já versionados continuam no Git. [Lista completa](COMO-FUNCIONA.md#o-que-fica-no-projeto)

**Dá para trabalhar sem o painel?** Sim. Escolha só o chat durante a configuração. O aceite visual ainda exige acesso ao aplicativo.

## Como contribuir

[Execute as verificações locais](COMO-FUNCIONA.md#testar-a-skill) ou [relate um problema](https://github.com/igortice/build-with-team/issues). Informe o cliente, o modo e um exemplo mínimo sem dados privados.

Inspirado na [fábrica de software do zazencodes](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code). [Licença MIT](LICENSE) · [Avisos de terceiros](skills/build-with-team/references/vendor/THIRD_PARTY_NOTICES.md)
