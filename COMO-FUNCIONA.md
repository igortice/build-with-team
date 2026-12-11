# build-with-team: como funciona, em detalhe

A apresentação curta, com as telas, está no [README](README.md). Este texto traz os detalhes.

Um laço curto para entregar uma feature com mais segurança, no Claude Code. No Codex ele ainda está em teste:

```text
feature → spec-writer → você aprova → builder → [código, testes, +lentes] → ESPERA TODOS
                                         ▲                                        │
                                         └──── algum CHANGES: volta (máx. 2) ◄────┤
                                                                                  ▼ todos PASS
                                                               você abre o MR ◄── resumo para você
```

No time que tem o agent de aceite, que é opcional, ele entra depois de todos os PASS e antes do resumo: usa a feature pronta e confere os critérios pelo uso. Se faltar algo, a volta é a mesma. Quando ele entra no time, dá para pedir a prova dele (`prova do aceite`): uma chamada que mostra se ele liga o app, entra com a conta de teste e vê uma tela, antes da primeira feature. Se algo faltar, a prova diz o quê e o caminho para resolver, sem consertar sozinha. Quem roda mais de uma sessão ao mesmo tempo precisa de um navegador de teste por sessão: no chrome-devtools, a opção `--isolated`.

Nasceu da [software factory do zazencodes](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code), numa versão menor: sem approver, sem merge automático e sem servidor. A spec fica registrada, quem escreve o código nunca aprova o próprio código, e o MR é sempre seu.

## Os modos

Uma skill só, [`build-with-team`](skills/build-with-team/SKILL.md), com cinco modos:

| Modo | Quem chama | O que faz |
|---|---|---|
| [`build`](skills/build-with-team/modes/build.md) | você | roda o laço numa feature ou numa spec existente |
| [`setup`](skills/build-with-team/modes/setup.md) | você ou o agente | analisa o projeto, propõe e cria o time |
| [`update`](skills/build-with-team/modes/update.md) | você ou o agente | muda o time a pedido (modelo, regra, skill, lente) e o deixa em dia com os moldes |
| [`retro`](skills/build-with-team/modes/retro.md) | você ou o agente ("retro do time") | lê o histórico do laço, a sessão e o git, e propõe melhorias nos agents, com evidência |
| [`show`](skills/build-with-team/modes/show.md) | você ou o agente ("mostra o time") | abre no painel ao lado (ou no navegador) o time num HTML vivo: o fluxo de ponta a ponta, cada agent com tudo dele num clique e a simulação de uma feature |

Os moldes, o procedimento comum e o `montar.mjs` ficam dentro da própria skill, e os cinco modos os usam. O visual do time é montado com o Node, pelo setup, pelo update, pela retro e pelo show, e o HTML abre sem internet, com a biblioteca embutida.

O time de cada projeto começa com três agents (spec-writer, revisor de código e revisor de testes) e só ganha lentes (ux, segurança, dados, concorrência, n8n, prompts de IA ou uma nova) quando o projeto pede. Um projeto cujo app liga nesta máquina, sem rede de fora, pode ganhar também o aceite, que usa a feature pronta como uma pessoa usaria e devolve a prova de cada critério; ele parte de Opus 5.5 medium quando usa a tela e de Sonnet 5.5 medium quando só roda comando. O builder é a própria sessão. Recomendado: Opus 5.5 medium, ou high em spec difícil; numa refatoração ou migração grande, Fable 5.2 medium. O spec-writer começa em Opus 5.5 high, o revisor de código em Sonnet 5.5 high, o revisor de testes e as lentes em Sonnet 5.5 medium, e as lentes de segurança e de concorrência, ou de outra área em que o erro custa caro, em Opus 5.5 high. Um agent só sobe com um caso que mostre o ganho, no ensaio ou na retro: primeiro o esforço, até high, e depois o modelo acima num esforço menor.

A skill conversa na língua em que você escreve; quando só há o comando, sem texto seu, vale a língua do time, e, sem time, a das instruções que você e o projeto deram à ferramenta (`AGENTS.md`, `CLAUDE.md`) ou, se elas não decidem, o inglês. O que a skill escreve para o time sai numa língua só: no setup, a do que você digitou, salvo se pedir outra. Ela fica no `idioma` do `team.md`, e sem essa chave o time é em português do Brasil; o update troca a língua a pedido, para o que for escrito dali em diante (o que já está escrito só muda se você pedir). A spec, o histórico e o que a skill escreve nos arquivos do time seguem essa língua. As páginas do setup, do update e da retro e o visual do show saem em português num time em português e em inglês em qualquer outra língua. Nomes de arquivo, chaves e os títulos fixos da spec, do histórico e dos papéis, como `## Regras deste projeto`, ficam como estão em qualquer língua, e o texto-base de cada papel, copiado do molde, vem em inglês.

## Instalar

Escolha um dos dois jeitos, não os dois.

Uso normal: instala a skill, com os cinco modos. Precisa do Node.js 22.20 ou mais novo.

```bash
npx skills add igortice/build-with-team
```

Para atualizar depois, `npx skills update`.

Quem instalou a versão anterior, com cinco skills separadas, roda `npx skills remove build-with-team-setup build-with-team-show build-with-team-update build-with-team-retro` (com `-g` se instalou global) e depois `npx skills update`. Em seguida, em cada projeto que já tem time, rode `/build-with-team update` (no Codex, `$build-with-team update`): sem isso, a primeira feature para, porque os papéis gravados estão num molde mais velho que o da skill.

Desenvolvimento: com o repositório clonado, cria links para ele, então editar nele vale na hora.

```bash
scripts/link-skills.sh
```

## Usar num projeto

1. `/build-with-team setup` (no Codex: `$build-with-team setup`). O setup é guiado:
   - antes de tudo, explica como vai ser: você responde no chat e acompanha o time se formando num painel ao lado (o navegador do Claude desktop ou do Codex app), ou faz tudo só no chat, se preferir;
   - mostra o que entendeu do projeto, pergunta o negócio (o que o produto é, as regras que nunca mudam e o que fica fora do escopo) e desenha o fluxo proposto. O negócio vai para o `negocio.md`, e o spec-writer confere cada spec contra ele;
   - você escolhe as ferramentas, as lentes, os modelos, o builder, a validação (um comando para cada rodada e, se a suíte inteira for lenta, ela uma vez no fim), o "sempre parar" e a allowlist, um passo por vez, e o painel ganha um bloco a cada escolha para você ver o efeito;
   - no fim, mostra o rascunho completo (o fluxo e um cartão por agent). Ali você ainda pode pedir ajustes, como "o revisor-testes deve usar a skill X" ou "o builder sempre em Opus 5.5 high";
   - nada é gravado antes do seu "Aprovo". Depois de gravar, um botão no painel abre o show do time ali mesmo;
   - depois de gravar, ele explica o ensaio do time, que é opcional e que você pede numa mensagem nova, porque os agents recém-gravados só valem a partir dela. Basta digitar `ensaio`. Num primeiro setup, em que `.claude/agents/` acabou de ser criado, ou no Codex, o pedido vem depois de reiniciar a sessão: `/build-with-team update ensaio` (no Codex, `$build-with-team update ensaio`).
   - Numa worktree temporária, cada revisor e cada lente recebe uma mudança que fere as regras dele e uma mudança limpa, como no laço. Você vê um placar ("o revisor de código pegou 4 de 5 regras") e decide os ajustes propostos para as regras que ele não pegou. Nada muda sem o seu ok, e a worktree é apagada no fim.

   Rodado de novo, ele chama o show e indica o update e a retro.
2. `/build-with-team <feature em uma frase>` ou `/build-with-team docs/specs/<arquivo>.md` (no Codex: `$build-with-team ...`). Se a frase começa com o nome de um modo, use `/build-with-team build <feature>`. Uma spec de outra origem, como a do `/to-spec` do Matt salva num `.md`, também entra; se não tiver `## Critérios de aceite`, o laço oferece que o spec-writer os complete. Quando um pedido fere uma regra do `negocio.md`, a spec traz o conflito na seção "Alinhamento com o negócio", e você decide antes de aprovar: ajustar o pedido, mudar a regra pelo update ou seguir assim mesmo. Na revisão, descumprir um requisito da spec aprovada dá CHANGES, mesmo que nada quebre. O revisor marca cada item da spec, e é essa marca que aparece no resumo: quem escreveu o código não marca o próprio trabalho. Um critério que só uma pessoa confere sai como `[~] falta você`, e o laço confere se o código mudou depois da última revisão antes de oferecer o commit.

   A revisão tem o tamanho da mudança. A primeira rodada chama o time inteiro da área; as seguintes chamam só quem a correção tocou, e o laço diz numa linha quem ficou de fora e por quê. O ajuste pedido depois do resumo segue a mesma regra. Nenhuma correção fica sem revisor.

   O laço só começa por um comando digitado por você ou quando você pede a feature pelo time, pelo nome ("roda o cupom de desconto pelo time"): uma sessão não encadeia uma feature na outra sozinha, e um "implementa X" solto não abre o time: num projeto que tem time, a skill pergunta antes se é pelo time ou direto no código. É de propósito, pela trava escrita na própria skill, que vale só para a feature; os outros modos abrem também pela fala.
3. `/build-with-team show` (ou "mostra o time"; no Codex, `$build-with-team show`) abre o time no painel ao lado (ou no navegador): clique num agent para ver tudo dele, arraste, dê zoom e simule uma feature.

## Mudar o time

Diga o que quer, em linguagem natural:

```text
/build-with-team update o revisor-codigo deve usar a skill open-code-review quando houver código alterado
/build-with-team update o revisor-testes deve cobrar caso de borda em teste novo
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

Também dá para editar à mão os arquivos de `.agents/team/`, como o `<papel>.md`, que é o agent. Depois de qualquer edição à mão, rode `/build-with-team update` sem pedido (no Codex, `$build-with-team update`), para ele refazer os agents do Claude e do Codex: eles levam uma cópia de cada papel e o modelo, o esforço e o `mcp` do `team.md`. Sem isso, a próxima feature para e pede o update quando um papel ou o `team.md` mudou depois da última montagem.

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

## O que fica no projeto

Só na sua máquina, fora do git pelo exclude local (se o seu projeto já versiona algum destes caminhos, a skill avisa, não o exclui, e ele segue no git):
- `.agents/team/team.md`: o manifesto (ferramentas, validação, modelos, lentes) e o que o setup entendeu do projeto;
- `.agents/team/negocio.md`: o negócio, com o que o produto é e para quem, as regras que nunca mudam e o que fica fora do escopo. O spec-writer confere cada spec contra ele e avisa, antes da sua aprovação, quando um pedido fere uma regra;
- `.agents/team/<papel>.md`: um arquivo completo por agent, com o que ele faz, as regras deste projeto e as skills;
- `.agents/team/team.json` e `.agents/team/team.html`: os dados e o visual do time, que o show abre no painel ao lado;
- `.agents/team/historico.md`: uma entrada por feature do laço e uma marca por retro;
- `.claude/agents/team-*.md` e `.codex/agents/team_*.toml`: o agent em cada ferramenta, com o modelo, o esforço, as ferramentas permitidas e, como prompt, uma cópia do arquivo do papel. O update os refaz quando um papel muda, e o show avisa se algum ficou para trás. O papel proíbe gravar, e o laço tira uma foto do repositório antes e depois de cada rodada e para se algum revisor mudou um arquivo. Essa foto é a garantia: no Claude, o revisor não tem as ferramentas de editar, mas tem o `Bash`, para rodar os testes e o git; no Codex, o agent roda com as permissões do builder, porque o Codex não aplica a sandbox de leitura do agent. O aceite é o único que usa o app: ele liga e usa o que o "Como usar" do papel dele descreve, com a conta de teste, e a mesma foto confere que ele não mexeu nos arquivos do projeto. O que ele grava no banco de desenvolvimento a foto não vê, e por isso o "Como usar" é combinado com você antes;
- `.claude/settings.local.json`: só se você aceitar a allowlist opcional, que libera os comandos de validação e as leituras de git, e nega a gravação de arquivo pelo `--output` do `git diff`, do `git log` e do `git show`.

No git:
- `docs/specs/AAAA-MM-DD-slug.md`, que vai junto no MR.

## Testar a skill

Para quem mexe na skill:
- `node scripts/verificar-setup.mjs` confere a página do setup, do update e da retro, o `montar.mjs` e o visual do show, sem projeto e sem modelo.
- `node scripts/verificar-show.mjs <team.html>` confere o show no Chrome headless. Os verificadores que abrem página procuram o Chrome no lugar padrão do macOS; em outro sistema, passe o caminho na variável `CHROME`.
- `node scripts/verificar-paginas.mjs --skills skills` abre no Chrome headless as páginas do setup, do update e da retro, com dados fixos e sem modelo, e confere que não há erro no console, que os cartões e as setas do fluxo aparecem e que o botão que abre o show funciona.
- `node scripts/verificar-textos.mjs` confere o dicionário das frases das páginas, sem modelo: todo nome que o código pede existe, toda frase é usada em algum lugar, e o português e o inglês têm os mesmos nomes.
- `node scripts/verificar-ingles.mjs` monta um time de exemplo em inglês e confere, sem modelo, que as páginas do setup, do update e da retro e o visual do show saem em inglês, sem nenhuma frase do português.
- `node scripts/verificar-foto.mjs` executa o comando da foto escrito no laço e prova que o desfazer funciona, sem modelo.
- `node scripts/verificar-piloto.mjs` prova que o conferidor do piloto reprova o que deve, sem modelo.
- `sh scripts/piloto/rodar.sh claude|codex` roda a skill de ponta a ponta numa cópia do projeto fictício `scripts/piloto/projeto`, com um usuário simulado respondendo a cada pergunta: o setup, o ensaio, a retomada de uma feature com defeitos plantados, um pedido que fere uma regra do negócio, uma entrega com ajuste depois do resumo, a retro, a retro com o mesmo erro pego em duas features, uma spec entregue sem dizer que está aprovada, em que o laço tem de pedir o seu ok, uma spec que já chega aprovada, o aceite, que entra no time pelo update e confere uma feature usando o checkout por comando, e, por último, a prova do aceite, com o app inteiro e com o comando dele fora do projeto. No Claude, ele também testa cada revisor sozinho em casos fixos (`scripts/piloto/revisores/`). No Codex, o padrão roda menos cenários. Para escolher os cenários, passe a pasta de saída e depois os nomes, como em `sh scripts/piloto/rodar.sh claude <pasta> setup suite`; fora do padrão há também o sinal, a suite, o rapido, o subir, os da porta de entrada (solto, conversa, pelotime, mostra, duvida e fala) e os gatilhos (`gatilho-*`), e o cabeçalho do `scripts/piloto/rodar.sh` e cada arquivo de `scripts/piloto/cenarios/` dizem o que cada um prova e o que ele precisa antes. Com `PILOTO_LINGUA=en`, o usuário simulado fala inglês, com os cenários de `scripts/piloto/cenarios/en/` (hoje setup, taxa, solto, pelotime, duvida e os gatilhos); ali os cenários vão sempre nomeados, como em `PILOTO_LINGUA=en sh scripts/piloto/rodar.sh claude <pasta> setup taxa`, porque o padrão do Claude tem cenários sem versão em inglês e o piloto para antes de começar. Sem `PILOTO_ISOLADO=1`, a sessão usa a skill instalada na máquina (`~/.claude/skills` no Claude, `~/.agents/skills` no Codex), e não a pasta que você editou; com ele, só no Claude, o piloto copia a `skills/` deste repositório para o projeto e roda sem a sua configuração de usuário. Outro jeito é ligar a pasta antes com `scripts/link-skills.sh`. Para comparar modelos antes de mudar um time, rode `node scripts/piloto/revisores.mjs --dir <projeto com time> --modelo sonnet --esforco high`, uma vez por combinação: a troca vale só na cópia, e cada caso sai com o acerto e o tempo. Para um resultado limpo, use uma pasta nova: repetir um cenário na mesma pasta herda as branches e o histórico. Cada cenário tem um `## Contrato`, e o piloto reprova sozinho: a tabela do fim diz PASS, FAIL ou INCOMPLETO, e o comando sai com erro se algum não passou. Demora, porque cada cenário é uma sessão inteira do Claude ou do Codex. Os logs na pasta que ele imprime continuam valendo a leitura: regra fixa não pega tudo.
