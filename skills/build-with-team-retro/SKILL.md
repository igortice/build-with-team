---
name: build-with-team-retro
description: Retro do time de agents do build-with-team neste projeto. Lê o histórico do laço, a sessão e o git desde a última retro, e propõe melhorias nos agents, cada uma com evidência. Use quando o usuário pedir a retro do time ou que o time aprenda com as últimas features. Não serve para a retro de uma sessão qualquer. Portuguese-language skill for the team retro, which proposes agent improvements, each with evidence.
argument-hint: "[desde AAAA-MM-DD | caminho de uma sessão .jsonl]"
---

# Build with team: retro

Olha o que aconteceu nas últimas features e propõe como o time deve mudar: regras que faltaram, regras que só fizeram barulho, o erro repetido que deve virar checagem, lentes, validação e modelos. Cada proposta vem com a evidência. O usuário escolhe, vê o rascunho final e aprova; só então a retro grava.

Antes de começar, leia o [procedimento comum](../build-with-team-setup/references/comum.md). Os moldes citados aqui ficam na mesma pasta dele.

**Instalação completa:** as cinco skills do build-with-team funcionam juntas, instaladas lado a lado. Antes de qualquer outro passo, confira se existem os arquivos `../build-with-team/SKILL.md`, `../build-with-team-setup/SKILL.md`, `../build-with-team-show/SKILL.md`, `../build-with-team-update/SKILL.md`, contados a partir da pasta desta skill. Se faltar algum, pare e diga ao usuário que falta instalar o conjunto, com o comando `npx skills add igortice/build-with-team`, escolhendo as cinco.

**Idioma:** fale com o usuário e escreva todos os arquivos em português do Brasil, do começo ao fim, mesmo que o projeto, as ferramentas ou os textos do app estejam em inglês.

**Gravar:** nada é gravado no projeto antes do "Aprovo" do rascunho final. Até lá, toda mudança vai só para o rascunho. Sem nenhum candidato, não há rascunho, e a marca da retro só é gravada com o ok do cartão do passo 6.

**Limites:** a retro só lê o projeto e só grava no time: os arquivos de `TIME`, os adaptadores e, quando "Gravar e checar" pedir, o exclude local e a allowlist. Ela nunca mexe em código, lint, CI, `CLAUDE.md` nem `AGENTS.md`; o que for desses lugares vira sugestão. Tudo é lido nesta máquina, e nada é enviado para fora.

## A página da retro

A retro mostra o que aconteceu, as propostas e o time numa página no painel ao lado, como o setup e o update. O contrato é o mesmo de "A página do setup", no [SKILL.md do setup](../build-with-team-setup/SKILL.md):
- as boas-vindas antes de abrir qualquer coisa;
- uma linha só no chat por passo;
- os limites do painel;
- "só no chat" quando a pessoa escolher, ou sem o Node.

O script é o mesmo [passo.mjs](../build-with-team-setup/scripts/passo.mjs), com `--skill retro` na abertura, e a página fica em `<git-dir>/build-with-team/retro.html` (numa worktree, em `<worktree>/.build-with-team/`; veja "Onde fica", na página do setup).

- **O rascunho começa como cópia do `TIME/team.json`, em dia com os arquivos do time, mais o campo `negocio`, lido do `TIME/negocio.md`, se ele existir** (`{"produto", "regras", "fora_do_escopo"}`, como no [molde do negócio](../build-with-team-setup/references/negocio.md)). Assim o negócio de hoje também é a referência do "novo" e do "sai". Antes de copiá-lo, rode `node <pasta da skill build-with-team-show>/scripts/montar.mjs <TIME> --conferir`, que não grava nada: ele aponta um `team.json` mais velho que algum arquivo do time, ou com agents diferentes dos papéis, e os agents que não trazem o papel de hoje, como depois de uma edição à mão. Um `team.json` velho, escreva de novo a partir do `team.md` e dos papéis, como no passo 2 do show, e confira de novo. Os agents velhos são refeitos ao gravar. Esse é o "time de hoje", e o script marca tudo o que muda em relação a ele. Num agent que muda, a regra nova leva "· novo" e a que sai aparece riscada, com o bloco "Regras e evidências" já aberto.
- **Os campos da retro no rascunho:**
  - `periodo`: de onde a retro começa, como "desde 2026-10-01 14:00, a última retro";
  - `aconteceu`: `{"laco", "git", "sessao"}`, uma linha cada, com o que o passo 2 achou;
  - `propostas`: os candidatos do passo 3, na ordem. Cada um vira, na página, um cartão de decisão, e o fluxo do topo mostra o número dele no agent que ele muda. Os campos:
    - `agent`: o id do papel, `builder`, ou `negocio` numa mudança do `negocio.md` (que entra com o passo `negocio`, antes do rascunho final);
    - `texto`: a proposta em uma frase;
    - `tipo`: como "regra nova", "regra sai" ou "quando maior";
    - `evidencia`: obrigatória;
    - `historia`: os passos do que aconteceu, em ordem, e o último é o sinal, como `["feature \"reembolso\"", "testes: PASS", "resumo", "2 dias depois: commit a1b2c3d corrige"]`;
    - `muda`: `{"entra", "sai"}`, o texto que entra no agent e o que sai;
    - `melhora`: onde o laço melhora, como "pega na 1ª rodada, antes do resumo";
    - `aceitar`: o que muda se a pessoa aceitar;
    - `recusar`: opcional; o padrão é que nada muda e a proposta só volta com evidência nova;
    - `recomendada`: opcional;
    - `coberto`: a regra que já cobre o caso. Basta ele, com o `texto` e a evidência;
    - `fora: true`: no que vira sugestão de spec. Ela não precisa de `agent`, e o mapa não a conta em nenhum agent. A checagem de um achado repetido entra assim, sem `coberto`: a regra que já pega o achado vai na `evidencia`.
  - `escolhidas`: os números das propostas que entraram, gravados depois da escolha.
- **Os passos:**
  - `abertura` (1), com `--skill retro`;
  - `ler` (2), antes de coletar, com o `periodo` e a resposta do cartão "Está vendo o painel ao lado…?", quando ele foi feito;
  - `aconteceu` (2), com o que foi coletado;
  - `propostas` (3), com as propostas e os casos "já coberto";
  - `escolher` (4), na pergunta de quais entram;
  - `negocio` (5), só quando uma proposta escolhida muda o `negocio.md`, com o campo `negocio` já mudado;
  - `rascunho` (5), com as mudanças escolhidas já no rascunho e as `escolhidas`, de novo a cada ajuste;
  - `gravado` (6), que acrescenta o item "Ver o time no show". Com a página, não abra o `team.html` com `open`.
- **Sem nenhum candidato,** vá de `propostas` direto para `gravado`, se o usuário quiser anotar a retro.

`refazer` redesenha o passo atual depois de uma correção no rascunho.

## 1. Achar o time e o período

- Ache o time como em "Achar o time", do comum. Sem time, diga para rodar `/build-with-team-setup` (no Codex, `$build-with-team-setup`) e pare. Com time no formato antigo, diga para rodar `/build-with-team-update` antes (no Codex, `$build-with-team-update`) e pare.
- Com a página, comece pelas boas-vindas, como no passo 0 do setup, mas com as 5 etapas daqui e sem prometer um número de perguntas, que depende das propostas. Depois, grave o rascunho (a cópia do `TIME/team.json` mais o `negocio`, como em "O rascunho começa…") e rode o passo `abertura`. Se, antes da abertura, a pasta da página já tinha uma página do build-with-team (`setup.html`, `update.html` ou `retro.html`), o painel já funcionou antes: pule o cartão "Está vendo o painel ao lado…?". Só no chat, siga "Abertura", do comum. As etapas:
  1. **Ler o que aconteceu** (passos 1 e 2): o histórico do laço, a sessão e o que mudou no projeto, só lendo.
  2. **Propor mudanças** (passo 3): por agent, cada uma com a evidência.
  3. **Você escolhe** (passo 4): quais mudanças entram.
  4. **Rascunho final** (passo 5): para você aprovar ou ajustar.
  5. **Gravar** (passo 6): só depois do seu "Aprovo", com a retro anotada no histórico.
- Leia o `team.md`, os papéis, o `TIME/negocio.md` e o `TIME/historico.md`, se existirem. Anote se `.claude/agents/` existe (veja "Reinício", no comum).
- **Período:** começa na data passada no argumento, às 00:00. Sem data, começa na data e na hora da última marca `## Retro AAAA-MM-DD HH:MM` do histórico; sem marca, na data e na hora da primeira entrada do histórico; sem histórico, 30 dias atrás. Diga ao usuário de onde o período começa. Com uma data no argumento, o período pode cobrir retros que já aconteceram: o que veio antes da última marca `## Retro` já foi julgado por uma retro. Desse trecho só voltam o achado repetido, a sugestão que ficou sem fazer e o caso cujo sinal só apareceu depois daquela retro, como um commit de correção ou um relato do usuário, e você diz em cada um se é novo ou em qual retro foi tratado.

Pronto quando: o usuário escolheu começar, o time foi lido e o período está definido.

## 2. Coletar, só lendo

- **Histórico:** as entradas `## AAAA-MM-DD HH:MM · <spec>` que vêm depois da última marca `## Retro` no arquivo, ou, com data no argumento, as de então para cá. Cada uma traz como a feature terminou, as rodadas, o veredito de cada papel por rodada, os achados com a rodada de cada um, as contestações com o papel e quem ganhou, as correções da spec, o conflito de negócio e a decisão (a linha `negócio:`), os afrouxamentos e a decisão (a linha `afrouxamentos:`), se o builder era diferente do `team.md`, o tempo e o número de revisores de cada rodada com o tamanho da mudança (a linha `tempo:`), o que o aceite respondeu e quanto levou (a linha `aceite:`, só no time que o tem), o que mudou depois do resumo e se era um defeito que passou ou um pedido novo (a linha `depois do resumo:`, só quando houve ajuste) e os arquivos alterados.
  - **Para comparar, de qualquer data:** os achados das entradas mais velhas, para saber se um achado deste período já tinha aparecido em outra feature (o achado repetido, do passo 3), e as linhas `sugerido fora do time:` e `recusado:` de todas as marcas `## Retro`, inclusive as que caem dentro do período, para saber o que já foi sugerido e o que já foi recusado.
  - **A conta das features:** uma feature é uma spec. Conte pelas entradas `## AAAA-MM-DD`, sem as marcas `## Retro`, e conte uma vez só as entradas da mesma spec, como uma obra retomada ou feita em partes. A mesma spec é o mesmo caminho do arquivo, sem contar o que vier depois dele na linha; um `-2` no nome é outra feature.
- **Sessão:** por padrão, esta conversa. Se o argumento for o caminho de uma sessão (um `.jsonl` do Claude, em `~/.claude/projects/`, ou do Codex, em `~/.codex/sessions/`), leia nela só o que o usuário escreveu, sem os resultados de ferramentas. Procure correções do usuário ("não, faz assim"), pedidos para refazer e decisões sobre achados.
- **Git do período**, em todas as branches locais (`git log --branches --since="<data> <hora>"`), com a branch do commit (`git branch --contains <commit>`) quando ela importa, como numa correção feita fora da branch da feature:
  - commits que corrigem algo, feitos depois de uma entrada que terminou em resumo e nos arquivos dela: o time deixou passar algo. Julgue pela mensagem, em qualquer idioma ("fix", "corrige", "sem <problema>", "que não <falha>"), e confira o diff quando a mensagem não bastar. Diga, para cada commit, por que ele conta como correção;
  - pastas e arquivos novos que batem com os sinais de uma lente do [catálogo](../build-with-team-setup/references/lentes.md), ou que caem fora do `quando` de uma lente que já existe;
  - comandos novos nos manifestos (`package.json`, `pyproject.toml`, `Makefile`), separando os offline;
  - caminhos citados nas regras que não existem mais. Confira só o caminho, e não a linha, e ignore as entradas do histórico citadas como "(historico.md, AAAA-MM-DD HH:MM)".
- **Fora do git:** os servidores MCP configurados (`.mcp.json`, os MCPs do usuário no Claude e o `mcp_servers` do Codex) e as skills em disco (`.claude/skills/`, `.agents/skills/` e as do usuário), comparados com o que o time já usa.
- **Papel vazio, ou com "Nenhuma":** procure o insumo dele, como em "Insumo de cada papel", do comum. Numa lente, procure os sinais dela no projeto, como em "Lente que entra", do comum.

Se faltar uma fonte, como num projeto que ainda não rodou o laço, diga isso e siga com as outras.

Pronto quando: cada fonte foi lida, ou você disse por que ela faltou.

## 3. Analisar por agent

Para cada agent (cada papel, cada lente, o aceite e o builder), monte os candidatos. Cada candidato tem o agent que ele muda, a proposta concreta e a evidência. A proposta concreta é o texto da regra, o foco, o novo `quando`, o comando ou o modelo. A evidência é a entrada do histórico (numa regra, citada como "(historico.md, AAAA-MM-DD HH:MM)"), o commit, a fala da sessão (com a data) ou, para o insumo de um papel, o caminho no projeto.

| Sinal | Proposta |
|---|---|
| O time deixou passar algo: um `defeito que passou` na linha `depois do resumo:` do histórico, um bug depois do resumo, ou achado que só apareceu na 2ª rodada | regra nova, no papel que devia ter pegado, que a linha do histórico já nomeia. Se esse papel já tinha a regra, não a repita: o caso conta para subir o esforço ou o modelo dele, como na última linha desta tabela. Um `pedido novo` não é falha do time |
| O mesmo erro em duas ou mais features, ou seja, em specs diferentes, com pelo menos uma delas no período; as outras podem ser de antes dele. O erro volta e custa uma rodada ou um ajuste a cada vez. Conta a feature em que ele apareceu, quem quer que o tenha pego: um revisor, uma lente, uma nota que virou correção, o aceite ou o usuário depois do resumo (só o `defeito que passou`, nunca o `pedido novo`) | se o erro é mecânico, a checagem, pela regra "Mecânico vira checagem", abaixo, com as features como evidência. A regra que já o pega fica como está, até a checagem existir. Se só uma parte dele é padrão fixo, separe: essa parte vira a sugestão quando ela, contada sozinha, apareceu em duas ou mais features. O que não é mecânico não muda por este sinal e segue pelas outras linhas: "já coberto", quando uma regra o pegou com CHANGES; a primeira linha ou a do aceite, quando ele passou |
| O revisor reclamou à toa: contestação que o builder ganhou, ou achado ignorado que se repete | afrouxar ou tirar a regra, ou mudar o `quando` da lente |
| Um afrouxamento mantido, na linha `afrouxamentos:` do histórico | se o mesmo teste voltou a ser afrouxado, regra no papel que devia ter pegado ou sugestão de spec para consertar o teste. Isso não conta como revisor que reclamou à toa |
| O problema é mecânico, do tipo que um lint ou teste pega | entra no `validar` (ou, se for lenta, no `validar-final`) se o projeto já tem um comando que pega esse padrão (ter um lint não basta: ele precisa barrar isto); senão, vira sugestão de spec para o laço |
| O projeto mudou | lente nova ou `quando` maior, `validar` novo, regra cujo caminho sumiu sai ou muda |
| Papel vazio, ou com "Nenhuma", e agora há insumo no projeto | foco e regras desse papel |
| A spec foi corrigida várias vezes no mesmo ponto | regra no spec-writer |
| Um conflito de negócio que o usuário decidiu (linha `negócio:` do histórico), uma spec corrigida por motivo de negócio ou uma feature recusada por isso | regra nova, ajuste de regra ou item fora do escopo no `negocio.md`, com o `agent` `negocio`. Quando o usuário seguiu "assim mesmo" mais de uma vez contra a mesma regra, proponha revê-la. Num time sem o `negocio.md`, a proposta vira a indicação de rodar o `/build-with-team-update`, que o cria |
| O aceite achou o que os revisores aprovaram: um `faltou` na linha `aceite:` do histórico | regra nova no revisor ou na lente que devia ter pegado, se o problema se vê lendo a mudança; se só o uso mostra, fica com o aceite, e o caso conta a favor de mantê-lo |
| O aceite não conseguiu usar: `não usou` repetido na linha `aceite:` | corrigir o Como usar do papel dele, com o usuário; se o app não liga offline, propor tirar o aceite |
| O aceite só aprovou no período, e o tempo dele pesa (a linha `aceite:`) | mostrar o tempo somado e perguntar se ele fica, sem recomendar a saída: um período sem achado não prova que ele não serve |
| O modelo ou o esforço não combinam com o uso: um papel que só deu PASS no período, rodada longa em mudança pequena (a linha `tempo:` do histórico) ou builder trocado quase sempre | baixar o esforço um nível antes de trocar o modelo, como em "Modelos e esforços", do comum, inclusive no padrão do builder. Subir, só com um caso do período em que o papel deixou passar algo, e pela ordem que "Modelos e esforços" dá |

Regras da análise:
- **Sem evidência, não entra.**
- **Já coberto:** antes de propor, leia o arquivo do agent (numa proposta do negócio, o `negocio.md`). Se uma regra ou a base do papel (Papel, Lê, Checa, Limites e Responda) já cobre o problema e levou ao veredito certo, não proponha; mostre o caso como "já coberto", com a regra que o cobre. Se o revisor viu o problema e mesmo assim deu PASS (por exemplo, deixou em Notas), não está coberto: proponha a mudança que leva ao CHANGES. O achado repetido e mecânico é a exceção: a regra levou ao veredito certo e fica, e o caso entra mesmo assim como candidato a checagem, pela linha do achado repetido.
- **Ajuste já classificado:** um ajuste que está na linha `depois do resumo:` do histórico vale pela classificação dela. A fala do usuário que o pediu e o commit que o gravou não contam de novo: se a linha diz `pedido novo`, eles não são sinal de que o time deixou passar algo.
- **Mecânico vira checagem, não regra.** Um padrão fixo, que um lint ou um teste pegaria, não vira regra de revisor. A retro não escreve essa checagem: ela propõe o comando no `validar`, quando o projeto já tem um que pega esse padrão, ou uma sugestão de spec para o `/build-with-team`. A sugestão é o pedido pronto, numa frase que se entende sem esta conversa: o que a checagem barra e onde ela entra (o lint, um teste ou um comando do `validar`). Por exemplo: "acrescentar ao lint a regra que barra valor formatado à mão nas telas, fora do `formatarReais`". Recomende a sugestão quando ela vem de um achado repetido. Uma sugestão que não é mudança no projeto, como a configuração de uma ferramenta do usuário, vai sem o comando do laço: diga o que mudar, onde, e que é do usuário fazer.
- **Sugestão que ficou sem fazer:** se a marca de uma retro anterior já traz essa checagem em `sugerido fora do time:`, o projeto ainda não a tem e o achado voltou depois daquela marca, a sugestão volta, com as features de depois dela como evidência, e você diz que ela ficou sem fazer. Se a marca a traz em `recusado: fora do time:`, vale "Recusado antes": o achado que voltou depois dela é a evidência nova, e você diz que ela tinha sido recusada. Se o projeto já tem a checagem e o `validar` a roda, proponha tirar a regra em texto que ela substituiu, como "regra sai".
- **Lente:** proponha uma lente quando um assunto juntar 3 ou mais regras num mesmo papel. O número 3 é só uma heurística: se a lente estiver nascendo cedo demais, suba o limite.
- **Recusado antes:** o que o usuário recusou numa retro anterior só volta com evidência nova, e você diz qual.
- **Ordem:** deixou passar, achado repetido, reclamou à toa, mecânico, projeto mudou, papel vazio, spec-writer, negócio, aceite, modelo e esforço.

Depois, num cartão, pergunte: "Algo que os fatos não mostram, como um bug que você viu depois?", com as opções "Não, só isso (Recomendado)" e "Sim, vou contar". Cada relato vira um candidato, com a evidência "relato do usuário em <data>".

Pronto quando: cada candidato tem proposta, evidência e o agent que ele muda, e o usuário respondeu à pergunta.

## 4. Escolher

Mostre a lista em ordem, numerada, numa tabela com o agent, a proposta e a evidência, junto com os casos "já coberto". Se a lista já foi mostrada no passo 3, não repita: as perguntas apontam para os números dela. Se não houver nenhum candidato, diga isso e vá para "Sem nenhum candidato", no passo 6.

Pergunte quais entram, num cartão de múltipla escolha, com uma pergunta por agent e "(Recomendado)" nos candidatos que você recomenda. Cada pergunta leva até 3 candidatos e, por último, a opção "Nenhum deste agent". Se a pessoa marcar um candidato e "Nenhum deste agent" na mesma pergunta, vale o candidato. Um agent com mais de 3 candidatos ganha uma segunda pergunta, e as sugestões fora do time sem agent vão numa pergunta delas. Cada cartão leva até 4 perguntas; o que passar disso vai no cartão seguinte.

O que entra segue o procedimento de cada tipo:
- uma regra ou um foco seguem os formatos do [molde dos papéis](../build-with-team-setup/references/papeis.md);
- uma skill segue "Skill nova num papel", do comum;
- uma lente segue "Lente que entra", do comum;
- o aceite que entra, ou o Como usar dele, segue "Aceite que entra", do comum;
- um modelo ou um esforço seguem "Modelos e esforços", do comum;
- uma mudança do negócio segue o [molde do negócio](../build-with-team-setup/references/negocio.md), com a fonte "retro de <data>: <evidência>", e entra pelo campo `negocio` do rascunho.

O desenho com o que entrou marcado como novo vem no rascunho final, no passo 5.

Pronto quando: o usuário escolheu os candidatos.

## 5. Rascunho final

Siga "Rascunho final", do comum. Nos cartões, cada regra nova traz a evidência, e cada regra que sai aparece marcada como "sai".

Pronto quando: o usuário escolheu "Aprovo" depois de ver a última versão do fluxo completo e dos cartões.

## 6. Gravar

Siga "Gravar e checar", do comum. No mesmo "Aprovo", acrescente ao fim do `TIME/historico.md` (crie o arquivo se não existir):

```markdown
## Retro AAAA-MM-DD HH:MM
- período: desde AAAA-MM-DD HH:MM
- aplicado: <agent>: <mudança>
- recusado: <agent>: <proposta>; numa sugestão fora do time que o usuário recusou, "fora do time: <sugestão>"
- sugerido fora do time: <sugestão que o usuário escolheu, com o texto do pedido; se houver>
```

**Sem nenhum candidato:** pergunte num cartão "Anotar a retro sem mudanças (Recomendado)" ou "Não anotar". Com o ok, grave só a marca, sem "Gravar e checar". Depois, pare.

Depois, diga o que foi gravado. Com a página, rode o passo `gravado` e diga numa linha que o show do time está no fim do painel, no botão "Abrir o show". Só no chat, diga que o `.agents/team/team.html` abriu no navegador, com o caminho. Para abrir o show de novo depois, há o `/build-with-team-show` (no Codex, `$build-with-team-show`). Não mostre de novo o time que o usuário acabou de aprovar, e siga "Reinício", do comum. Se houve sugestão de spec, mostre o comando de cada uma, já com o texto dela, pronto para colar: `/build-with-team <sugestão>` (no Codex, `$build-with-team <sugestão>`). A que é do usuário fazer, fora do projeto, vai sem comando.

Pronto quando: as checagens de "Gravar e checar" passam, a marca da retro está no histórico e o usuário sabe o que foi gravado. Sem nenhum candidato: a marca foi gravada, ou o usuário escolheu não anotar.
