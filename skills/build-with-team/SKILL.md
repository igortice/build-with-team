---
name: build-with-team
description: Roda uma feature pelo laço spec → aprovação → build → revisão em paralelo → resumo, com o time configurado do projeto. Portuguese-language skill that runs one feature through the team loop (spec, your approval, build, parallel review, summary).
disable-model-invocation: true
argument-hint: "<feature em uma frase | caminho de uma spec>"
---

# Build with team

Leva uma feature pelo time de agents deste projeto: o spec-writer escreve a spec, o usuário aprova, a sessão constrói e os revisores conferem a mudança em paralelo, antes de o usuário abrir o MR.

Você é o builder e o orquestrador. Os outros papéis são agents que não mexem no projeto: os revisores e as lentes só leem, e o aceite, no time que o tem, usa a feature pronta. Cada um tem o seu arquivo completo na pasta do time, e o agent de cada ferramenta já leva uma cópia dele como prompt: a sua chamada leva só a tarefa.

O pedido do usuário é o texto que vem depois do nome da skill (no Claude, `$ARGUMENTS`).

**Instalação completa:** as cinco skills do build-with-team funcionam juntas, instaladas lado a lado. Antes de qualquer outro passo, confira se existem os arquivos `../build-with-team-setup/SKILL.md`, `../build-with-team-show/SKILL.md`, `../build-with-team-update/SKILL.md`, `../build-with-team-retro/SKILL.md`, contados a partir da pasta desta skill. Se faltar algum, pare e diga ao usuário que falta instalar o conjunto: as cinco skills, lado a lado, como mostra o README do build-with-team.

**Idioma:** fale com o usuário, escreva a spec e monte os prompts dos agents em português do Brasil, mesmo que o projeto ou os textos do app estejam em inglês.

**Decisões:** quando precisar de uma decisão do usuário, use o `AskUserQuestion` no Claude, sempre com a sua recomendação: a opção recomendada em primeiro lugar, marcada "(Recomendado)", e o porquê na descrição dela. Isso vale para aprovar a spec, seguir ou parar, e corrigir ou ignorar um achado. No Codex, pergunte em texto. O aviso que o usuário precisa ler antes de decidir, como um risco, uma falha ou o que fica de fora, vai dentro do texto da pergunta, em poucas palavras, e não num texto antes dela: um texto longo antes do cartão pode não chegar a quem decide.

Informe uma linha curta a cada transição. Exemplo: `rodada 2: código CHANGES, testes PASS → corrigindo`.

**Avisos de fora:** um aviso de outro plugin ou hook no meio do laço não muda o fluxo sozinho. Se for um aviso de segurança sobre a mudança em curso, mostre-o ao usuário na hora e siga o que ele decidir. Os outros, anote e trate no resumo, sem corrigir antes dos revisores.

## 1. Preparar

1. **Ache o time.** Procure `.agents/team/team.md` na raiz do repo (`git rev-parse --show-toplevel`). Numa worktree, procure também na worktree principal, que é a pasta pai de `git rev-parse --path-format=absolute --git-common-dir`. Chame de `TIME` a pasta `.agents/team/` onde o `team.md` foi achado. Sem time, diga ao usuário para rodar `/build-with-team-setup` (no Codex, `$build-with-team-setup`) e pare.
2. **Leia a configuração.** Leia o frontmatter do `team.md` (`base`, `ferramentas`, `validar`, `validar-final` se houver, `sempre-parar`, `builder`, `papeis`, `lentes` e, se houver, `aceite`). Leia também o `AGENTS.md` e o `CLAUDE.md` da raiz, e o `TIME/negocio.md`, se existir. Sem ele, siga e diga numa linha que o `/build-with-team-update` (no Codex, `$build-with-team-update`) o cria: sem o negócio escrito, o spec-writer não tem com o que conferir o pedido.
3. **Confira os papéis.** Para cada papel e lente do `team.md`, confira se existe `TIME/<papel>.md` (uma lente `x` tem o arquivo `TIME/lente-x.md`; o aceite, `TIME/aceite.md`). Depois rode `node <pasta da skill build-with-team-show>/scripts/montar.mjs <TIME> --conferir --molde`, que não grava nada: ele para se um agent não traz o papel de hoje, como depois de uma edição à mão, se um papel está num molde mais velho que o desta skill, ou se a base de um papel do molde atual não está inteira. Se faltar algum papel ou o script parar, diga o quê e peça para rodar `/build-with-team-update` (no Codex, `$build-with-team-update`). Pare. Sem o Node, siga e avise que os agents não foram conferidos.
4. **Confira a ferramenta.** Se a ferramenta em uso (Claude ou Codex) não estiver em `ferramentas`, avise que os agents dela não existem e sugira o `/build-with-team-update` para acrescentá-la (no Codex, `$build-with-team-update`). Se o usuário quiser seguir assim, use o fallback de "Chamar um papel".
5. **Confira a base.** Use `origin/<base>` se existir, senão `<base>`, e confirme com `git rev-parse --verify`. Se não existir, pergunte qual usar.
6. **Confira a branch.** Se `git branch --show-current` for igual à `base`, pare e pergunte como seguir.
7. **Confira a árvore** com `git status --porcelain -uall`:
   - **O arquivo passado como pedido**, uma spec ainda não commitada: tudo bem.
   - **Mudanças de uma execução anterior desta mesma spec**, ou seja, os arquivos e funções do diff batem com os Requisitos da spec, ou o histórico tem essa spec com `fim: parou…` ou `fim: desistência`: ofereça retomar. Se o usuário aceitar, faça o 1.8 e o 1.10, use essa spec (passo 2, pelo caminho) e pule para a revisão (passo 4). Antes dela:
     - mostre os critérios da spec e peça o ok, como no "Aprovar" do passo 2, inclusive o alinhamento com o negócio;
     - passe o diff pelo `sempre-parar`: se ele toca algum item, diga qual e pergunte se segue, como no passo 3.

     Na retomada não há linha de base do `validar` nem do `validar-final`, então toda falha conta como do builder.
   - **Spec não commitada de outra execução** em `docs/specs/`: ofereça usá-la. Se o usuário recusar, peça que ele a commite, mova ou apague antes de seguir.
   - **Qualquer outra mudança:** pare e pergunte.
8. **Calcule o início:** `INICIO = git merge-base HEAD <base>`. Se `git rev-list --count INICIO..HEAD` for maior que zero, mostre esses commits (`git log --oneline INICIO..HEAD`) e pergunte por onde a revisão começa:
   - pelo `INICIO`, que inclui esses commits;
   - pelo `HEAD`, que pega só o que o laço fizer. Nesse caso, `INICIO = git rev-parse HEAD`.
9. **Rode o `validar` uma vez**, e o `validar-final`, se o `team.md` o tiver. Se algo já falhar antes de qualquer mudança, mostre a falha e pergunte se o laço segue assim. Essa falha não é do builder.
10. **Confira o builder.** Diga o modelo e o esforço da sessão (no Claude, o esforço está em `$CLAUDE_EFFORT`). Compare com o `builder` do `team.md` para a ferramenta em uso; um id completo, como `claude-opus-5-5/high`, se compara literalmente.
    - **Diferentes e `exigido: true`:** pare e peça a troca (no Claude, `/model` e `/effort`, e depois chamar o laço de novo). Só siga se o usuário mandar seguir assim mesmo, e registre isso no resumo.
    - **Diferentes, sem `exigido`:** não pare nem pergunte. Diga numa linha e siga com o modelo desta sessão: `builder: a sessão está em <modelo/esforço>, e o time pede <modelo/esforço>, sem exigir: sigo assim`. A diferença vai ao resumo e ao histórico. O time que quer a parada marca `exigido: true`.
    - **Você não sabe o modelo ou o esforço da sessão:** com `exigido: true`, diga isso e pergunte ao usuário. Sem ele, diga na mesma linha o que não sabe e siga.

Pronto quando: o time e os papéis foram lidos, a base, a branch e a árvore foram conferidas, o `INICIO` está definido e você sabe como o `validar` (e o `validar-final`, se houver) estava no início.

## 2. Spec

- **Pedido vazio:** peça a feature em uma frase e espere.
- **Pedido que é um caminho**, ou seja, uma palavra só, sem espaço, que termina em `.md` ou é um arquivo existente. Vale também o caminho seguido de um recado, como `docs/specs/x.md já aprovada`: a primeira palavra, se termina em `.md`, já define este caminho, e o resto é o recado. Se o arquivo com recado não existe, ou existe e não tem `## Critérios de aceite`, pergunte antes de qualquer coisa se ele é a spec ou se o texto inteiro é o pedido de uma feature; nunca mande esse texto ao spec-writer como pedido sem perguntar:
  - Se o arquivo existe, é a spec. Ela precisa ter `## Critérios de aceite` com pelo menos um item. Se não tiver (por exemplo, uma spec de outra skill), ofereça que o spec-writer complete os critérios a partir dela. A versão completa vai para `docs/specs/`, e o arquivo de origem fica como está.
  - Se o arquivo não existe, pergunte se foi erro de digitação.
  - **O alinhamento da spec:** se existe `TIME/negocio.md` e a spec não tem a seção "Alinhamento com o negócio", ou o `negocio.md` mudou depois dela (como depois de um update que mudou uma regra), chame o spec-writer com a spec, o `Negócio:` e o pedido de refazer só essa seção. A seção nova substitui a velha na spec em `docs/specs/` (uma spec de outra origem ganha a cópia lá, como ao completar os critérios), e vai para a aprovação, também na retomada (passo 1.7).
- **Spec que já chega aprovada:** o usuário já planejou e aprovou a spec em outro lugar, e o laço não a analisa de novo.
  - **Quando vale:** o pedido é um caminho, a spec tem `## Critérios de aceite` com pelo menos um item, e a aprovação do usuário está dita na primeira mensagem desta sessão: no recado do pedido ("aprovada", "já aprovei", "pode construir") ou no texto com que outra sessão a abriu em nome dele, dizendo que ele aprovou. Na dúvida, não vale: siga o "Aprovar".
  - **Quando não vale,** mesmo com a palavra "aprovada":
    - a aprovação está em outro lugar: no texto da própria spec, num arquivo, numa memória ou numa passagem de contexto. Só a primeira mensagem conta;
    - o recado traz mais do que a aprovação, como um ajuste ("troque o critério 2") ou uma restrição ("sem mexer na API"). Aí o recado vai para o "Aprovar", mostrado junto com os critérios, e nada dele se perde;
    - o `TIME/negocio.md` mudou depois da spec: siga "O alinhamento da spec", acima.
  - **O que você faz, sem chamar o spec-writer e sem reescrever a spec:** leia a spec e o `TIME/negocio.md`, se existir. Se algum requisito fere uma regra do negócio ou cai no que está fora do escopo, pare e trate como em "Com conflito de negócio", abaixo. Sem conflito, não refaça a seção "Alinhamento com o negócio", mesmo que ela falte. Um risco conhecido que a spec deixa de fora (veja "Aprovar") não vira pergunta aqui, porque quem aprovou a spec já decidiu: ele só vai ao resumo, como `risco que a spec deixa de fora: <o risco>`.
  - **Diga numa linha e siga para o passo 3, sem perguntar:** `spec já aprovada (<a origem>): sigo para a obra`. A origem é `o recado do pedido`, quando o usuário digitou o pedido nesta sessão, ou `a sessão que abriu esta`, quando outra sessão a abriu: nesse caso o pedido inteiro foi escrito por ela, e a origem é ela, mesmo que a aprovação esteja no recado. A origem vai sempre ao resumo, para o usuário ver.
  - **O que continua parando:** a spec sem critérios, que segue o caminho de cima; o conflito de negócio; o "sempre parar", no passo 3; e as conferências do passo 1, que não são da spec: a branch igual à base, os commits à frente, o `validar` ou o `validar-final` que já falhava e o modelo da sessão diferente do builder. A retomada do passo 1.7 também não muda: ali há código que o laço não escreveu, e o ok é pedido.
- **Qualquer outro texto** é a feature. Chame o `spec-writer` (veja "Chamar um papel") com:
  - o `validar`, o `validar-final` (se houver) e o `sempre-parar` do `team.md`;
  - `Negócio: <caminho absoluto de TIME/negocio.md>`, ou `Negócio: não há`. Numa worktree, o `TIME` fica na worktree principal, e o agent não o acha pelo caminho relativo;
  - `Pedido: <texto literal>`.
- **Gravar:** salve a resposta em `docs/specs/<AAAA-MM-DD>-<slug>.md`, com um slug curto tirado do pedido.
  - Se o nome já for de outra feature, acrescente `-2`.
  - Se o spec-writer for chamado de novo para a mesma feature, sobrescreva o mesmo arquivo.
  - Se a resposta termina num bloco `## Notas para o laço` (pendências, item do `sempre-parar` tocado), grave a spec sem ele e mostre as notas na aprovação.
- **Aprovar:** mostre os critérios de aceite, o Fora do escopo, as suposições e a seção "Alinhamento com o negócio", e pergunte se o usuário aprova.
  - **Notas, uma a uma:** mostre também cada nota do bloco `## Notas para o laço`, uma por linha e em palavras que o usuário entenda sem ler o código. Nenhuma fica de fora, e você não junta nem escolhe quais valem a pena: quem decide o que importa é o usuário. A nota que pede uma decisão antes do ok também vai, em poucas palavras, dentro do texto da pergunta de aprovação.
  - **Risco conhecido vira pergunta:** procure nas notas, no Fora do escopo e nas Suposições um risco conhecido, que é algo que pode dar errado com a feature em uso e que a spec decidiu não tratar, como um prazo padrão menor que o tempo que a feature precisa. O trabalho que só ficou para depois não é risco. Cada risco ganha uma pergunta própria, antes do ok da spec, em palavras simples e que se entenda sem o resto da mensagem: o texto da própria pergunta diz o que pode acontecer e pergunta se ele entra nesta feature ou fica de fora. Recomende uma das duas pelo que pode acontecer e pelo tamanho da correção, com o porquê, e nunca deixar de fora só porque a spec deixou. Sem risco conhecido, não invente a pergunta.
    - **Entra:** é mudança de escopo, abaixo.
    - **Fica de fora:** a spec segue. Marque a decisão no Fora do escopo da spec gravada, no item do risco, com `(risco deixado de fora na aprovação)`; se o risco só estava nas notas, que não são gravadas, acrescente o item. A decisão vai ao resumo, nestas palavras: `risco deixado de fora: <o risco> (decisão sua na aprovação)`.
    - Um risco que a spec já traz com essa marca está decidido: não volta como pergunta numa retomada nem numa nova passagem pela aprovação.
  - **Com conflito de negócio:** ponha o conflito no topo, com a regra e o que o pedido pede, e pergunte o que fazer antes de aprovar:
    - **ajustar o pedido** para respeitar a regra (Recomendado, com o ajuste concreto): chame o spec-writer de novo, com a nota;
    - **mudar a regra:** o laço para aqui, mantém a spec gravada e anota no histórico `fim: parou: regra do negócio em revisão`. Diga para rodar o `/build-with-team-update <a regra nova>` (no Codex, `$build-with-team-update`) e depois `/build-with-team <caminho da spec>`, que refaz o alinhamento;
    - **seguir assim mesmo:** a spec segue, e a decisão fica registrada.

    Anote a decisão no formato `negócio: <regra> → ajustou o pedido | mudou a regra | seguiu assim mesmo`, para o resumo e o histórico.
  - Ajuste pequeno: edite a spec você mesmo.
  - Mudança de escopo: chame o spec-writer de novo, com a spec atual e a nota.
  - Repita até o ok. Esse ok vale também como a autorização para editar o código.
  - Se o usuário desistir, pergunte se a spec gravada fica ou é apagada.
- **Esforço:** se a spec aprovada for grande ou arriscada e o `builder` não for `exigido`, recomende subir um nível o esforço do builder em relação ao do `team.md`, até `high` (por exemplo, de `medium` para `high`). Com o builder já em `high`, ou numa refatoração ou migração grande, recomende o modelo acima num esforço menor, como de Opus `high` para Fable `medium`, em vez de `xhigh`: rende o mesmo por menos. Trocar de modelo refaz o cache da conversa inteira; no Claude, sugira o `/compact` antes da troca.

Pronto quando: o usuário aprovou a spec gravada, ou ela já chegou aprovada e a conferência não achou conflito.

## 3. Build

- Implemente o que a spec pede, e só isso.
- Os critérios de aceite são o seu plano de testes. Se o projeto tem runner e uma skill de TDD está instalada, com ou sem prefixo de plugin (como `tdd` ou `mattpocock-skills:tdd`), use a que estiver instalada. O ok da spec vale como o acordo das costuras de teste que ela cita: não peça outro ok.
- Antes de mexer em qualquer item de `sempre-parar`, pergunte. Mexer é acrescentar, mudar ou tirar; desfazer uma mudança do próprio laço, voltando ao estado do início, não conta.
- Se a spec estiver errada ou incompleta, pare e pergunte. A spec só muda com o ok do usuário.
- Rode cada comando de `validar` até todos passarem, exceto as falhas que já existiam no início.
  - Uma falha aqui não conta como rodada.
  - Depois de 2 tentativas sem progresso, pare, mostre o erro e pergunte.
- Não faça commit.

Pronto quando: os comandos de `validar` passam (salvo as falhas que já existiam) e cada critério tem uma evidência sua.

## 4. Revisar (rodada N, começando em 1)

1. **Liste os arquivos:** `git diff --name-status INICIO` e `git ls-files --others --exclude-standard`, mais os arquivos que você mudou na correção e que voltaram ao original, marcados `(voltou ao original)`: o diff não os mostra.
2. **Decida quem roda:**
   - na rodada 1: `revisor-codigo`, `revisor-testes` e cada lente cujo `quando` casa com algum arquivo da lista;
   - da rodada 2 em diante, a rodada só confere a correção, e roda quem a correção tocou:
     - quem deu CHANGES na rodada anterior e quem escreveu a nota ou a marca que virou correção (veja o passo 5);
     - o `revisor-codigo`, se a correção mudou algum arquivo que não é teste nem documento, ou os Requisitos da spec;
     - o `revisor-testes`, se a correção mudou um teste, um comando ou uma configuração do `validar` ou do `validar-final`, ou os Critérios de aceite da spec. Ele roda também quando a correção mudou código e a spec tem algum critério cujo `Verificar:` o `validar` não roda, como um comando próprio: sem ele, esse critério ficaria com a marca de antes da correção;
     - as lentes cujo `quando` casa com os arquivos que você mudou na correção e as lentes que uma nota da rodada anterior apontou;
     - se ninguém entrou pelas regras acima, como numa correção só de documento, o `revisor-codigo`: nenhuma correção fica sem revisor;
   - a lente cujo assunto a spec toca, mesmo sem casar arquivo, como uma spec que muda a resposta que as telas leem e a lente UX: na rodada 1 e, depois, quando a correção toca esse assunto. Diga o motivo numa linha: `lente ux: a spec muda a resposta que o checkout lê`.

   Da rodada 2 em diante, diga numa linha quem roda e quem fica de fora, com o motivo: `rodada 2: código e lente ux; testes fica de fora (a correção não mexeu em teste nem em critério, e o validar roda todos os Verificar)`. Na dúvida sobre um revisor, ele roda.

   O aceite não entra nestas rodadas: ele tem o passo dele, depois do passo 5.

   A rodada 1 tem o time inteiro da mudança; as seguintes custam o tamanho da correção. Quem fica de fora de uma rodada mantém o veredito e as marcas da última rodada dele: é com eles que o passo 5 e o resumo contam.
3. **Tire a foto de antes.** Guarde a saída de:

   ```bash
   git rev-parse HEAD; git diff --cached --raw
   git ls-files -z -m -o --exclude-standard | while IFS= read -r -d '' f; do
     if [ -e "$f" ] || [ -L "$f" ]; then h=$(git hash-object -w --no-filters -- "$f" 2>/dev/null || git hash-object --no-filters -- "$f" 2>/dev/null || echo ilegivel); else h=apagado; fi
     printf '%s %s\n' "$h" "$f"
   done
   ```

   O `-w` guarda o conteúdo de cada arquivo no git, sem commit: é ele que permite desfazer no item 6. Com o `.git` só leitura, a foto sai igual, mas sem guardar. `ilegivel` marca um arquivo que existe e que a foto não conseguiu ler.

4. **Chame todos numa única mensagem**, para rodarem em paralelo (veja "Chamar um papel"). Conte quantos chamou: são os N vereditos que a rodada espera. O papel já está no agent; o prompt de cada um leva só a tarefa:
   - `Spec: <caminho>. Início: <INICIO>. Rodada: <N>.`;
   - a lista de arquivos e, para uma lente, o `quando` dela e os arquivos da lista que casam com ele;
   - a saída dos comandos de `validar` desta rodada, como o comando imprimiu (cortada só pelo tamanho), sem resumo seu. Num time com `validar-final`, diga numa linha que essa é a validação da rodada e que a suíte inteira roda no fim, pelo laço: o revisor não a pede nas rodadas, e o critério cujo `Verificar:` é a suíte inteira ele confere pelo teste daquele critério, rodado sozinho;
   - da rodada 2 em diante: os achados que esse revisor deu na última rodada dele, as suas contestações e as decisões do usuário sobre elas e sobre afrouxamentos. Sem nenhum CHANGES na rodada anterior, vão no lugar dos achados a nota e a decisão do usuário que levaram à correção, o `FALTOU` do aceite que levou a ela, ou a falha do `validar-final` que levou a ela, como o comando imprimiu.
5. **Espere os N e confira o veredito de cada um.** Não decida nem responda ao usuário com a rodada pela metade. Anote a duração que a ferramenta informa para cada agent (no Claude, o `duration_ms` do aviso de fim): a maior é o tempo da rodada, para o histórico. Sem essa informação, como no Codex, o histórico leva `não medido`.
   - A primeira linha da resposta do revisor tem de ser `VERDICT: PASS` ou `VERDICT: CHANGES`. A ferramenta pode pôr um cabeçalho antes da resposta: procure o `VERDICT:` no começo do que o revisor escreveu. Se não houver, chame esse revisor de novo uma vez pedindo o formato. Se falhar outra vez, conte como CHANGES "sem veredito".
   - Uma resposta parcial (no Claude, o agent bateu no `maxTurns`) ou um erro também é "sem veredito": chame de novo uma vez.
   - O `revisor-codigo` e o `revisor-testes` também trazem `## Spec`, com uma marca por item. Item sem marca não conta como CHANGES nem gasta rodada: chame esse revisor de novo uma vez, pedindo a marcação. Se faltar de novo, o item sai como ressalva no resumo.
   - **Uma chamada barrada** pela ferramenta, como pelo modo automático do Claude, não se repete por conta própria: repetir pode ser lido como contornar o bloqueio. Diga ao usuário qual revisor foi barrado e o motivo, e pergunte se ele libera a chamada ou se a rodada segue sem esse revisor, que conta como CHANGES "sem veredito".
6. **Tire a foto de depois**, com o mesmo comando, só quando todas as respostas tiverem chegado. Se ela for diferente da de antes:
   - mostre só as linhas que mudaram, que são os arquivos que algum revisor alterou;
   - descarte os vereditos desta rodada;
   - pergunte se o usuário desfaz essas alterações e repete a rodada, ou se para.
   - **Para desfazer,** use a foto de antes. Primeiro confira todos os hashes com `git cat-file -e <hash>`: se faltar algum, ou se um arquivo saiu `ilegivel`, o conteúdo não foi guardado; diga isso e pare sem tocar em nada, porque o `>` esvazia o arquivo antes de o git rodar. Depois, um arquivo que estava na foto volta com `git cat-file blob <hash> > <arquivo>` (crie a pasta, se ela sumiu), um marcado `apagado` volta a não existir, e um que não estava nela volta com `git restore -- <arquivo>` ou, se é novo, é apagado. Se o HEAD ou o índice mudou, volte a eles primeiro. Tire a foto de novo: ela tem de bater com a de antes. Se não bater, mostre a diferença e pare.

Pronto quando: cada revisor chamado tem um veredito, e as duas fotos são iguais.

## 5. Decidir

- **Nota que vale como achado:** leia as Notas de todos, inclusive dos que deram PASS. Uma nota que aponta um problema real desta mudança fora do foco de quem a escreveu (como uma lente de segurança que vê a tela quebrar) vale como achado: corrija ou conteste com evidência. Se há lente daquela área, ela entra na rodada seguinte. Uma nota que aponta um requisito da spec aprovada não cumprido também vale como achado, mesmo dentro do foco de quem a escreveu. O mesmo vale para uma marca `PARCIAL` ou `NÃO FEITO` em `## Spec`, mesmo num PASS, salvo a de um item que o usuário já decidiu ignorar ou manter, que vai ao resumo como `[ ]`. Depois da correção ou da contestação, siga como em "Algum CHANGES": rode `validar`, some 1 a N e volte ao passo 4, com quem escreveu a nota ou a marca na rodada e a contestação no prompt dele; com N igual ou maior que 3, pare como em "Algum CHANGES e N igual ou maior que 3".
- **Afrouxamento:** um achado de teste, lint ou comando de `validar` ou de `validar-final` apagado, pulado ou enfraquecido sem a spec pedir não se contesta. Pergunte logo ao usuário se restaura (Recomendado) ou mantém, e com que motivo, e anote a decisão para o resumo e o histórico. Restaurar é uma correção. Manter funciona como ignorar: o achado sai da conta e, se era o único do CHANGES, o revisor conta como PASS. A decisão, ou o ok dado no passo 3, vai no prompt do `revisor-testes` nas rodadas seguintes.
- **Achado que mostra uma lacuna ou um erro na própria spec:** siga a regra do passo 3: pare e pergunte. Com a decisão do usuário, corrija a spec e siga como na nota que vale como achado.
- **Todos PASS, sem nota que valha como achado:** no time com `validar-final`, rode-o agora, uma vez. Depois, vá para o aceite, no time que o tem, ou direto para o resumo. Os achados de um PASS não bloqueiam; guarde-os para o resumo.
  - **A suíte inteira falhou** por causa desta mudança (a falha que já existia no início não conta): com N igual ou maior que 3, pare sem corrigir e pergunte o que fazer, com a falha da suíte dentro da pergunta. Senão, é uma correção: corrija e rode o comando ou o teste do `validar-final` que falhou até passar, e depois o `validar`, com as regras do passo 3 (depois de 2 tentativas sem progresso na mesma falha, pare e pergunte, com o erro dentro da pergunta). Some 1 a N e volte ao passo 4, com quem a correção tocou, pelas regras da rodada 2 em diante, e a falha no prompt. Quando todos derem PASS de novo, rode o `validar-final` outra vez.
  - **A suíte inteira já passou sobre estes mesmos arquivos** (a foto de agora é a mesma em que ela passou, como depois de uma conferência sem correção): não rode de novo.
- **Algum CHANGES e N menor que 3:** trate cada achado de cada CHANGES de um destes jeitos:
  - corrija;
  - ou conteste com evidência, quando o achado não proceder: a linha que o revisor possa abrir ou o comando que ele possa rodar. Comentário no código e alegação sua não contam. A contestação vai para esse revisor na rodada seguinte.

  Depois, rode `validar` até passar, com as mesmas regras do passo 3. Some 1 a N e volte ao passo 4.
- **Contestação mantida pelo revisor:** pergunte ao usuário se corrige ou ignora.
  - Se ele mandar corrigir, corrija.
  - Se ele mandar ignorar, o achado sai da conta e não volta ao revisor como pendência. Se era o único achado desse CHANGES, trate o revisor como PASS. Registre a decisão para o resumo.
- **Algum CHANGES e N igual ou maior que 3:** pare. Liste as pendências de cada revisor e pergunte o que fazer.

Pronto quando: todos deram PASS (ou só sobraram achados que o usuário mandou ignorar) e, no time com `validar-final`, ele passou; ou o usuário decidiu o que fazer com as pendências.

## Aceite (só no time que tem o `aceite`)

Sem `aceite` no `team.md`, pule para o resumo. O aceite usa a feature pronta e confere os critérios de aceite pelo uso; ele não revisa o código.

1. **Quando roda:** depois que o passo 5 terminou com todos PASS e, no time com `validar-final`, com a suíte inteira passando. Ele volta a rodar quando uma correção feita depois dele mudou algo que ele usou ou que um `FALTOU` dele apontou. Se a correção não toca nisso, ele fica de fora, com as marcas da última vez, e você diz o motivo numa linha: `aceite fica de fora: a correção só mexeu no texto do README`. Na dúvida, ele roda.
2. **Foto:** guarde a saída do comando do passo 4.3 antes de chamá-lo.
3. **Chame o `aceite` sozinho** (veja "Chamar um papel"). O "Como usar" já está no papel dele; o prompt leva só a tarefa:
   - `Spec: <caminho>. Início: <INICIO>.`;
   - as marcas que o `revisor-testes` deu na última rodada dele, uma por critério, para ele começar pelos `MANUAL`;
   - depois de uma correção: os `FALTOU` que ele deu, as suas contestações e as decisões do usuário.
4. **Espere e confira a resposta.** A primeira linha tem de ser `VERDICT: PASS` ou `VERDICT: CHANGES`, e a seção `## Aceite` traz uma marca por critério. Para resposta sem veredito, parcial ou barrada, valem as regras do passo 4.5, com uma diferença: o aceite que segue sem veredito depois da segunda chamada não conta como CHANGES. Conta como `NÃO USEI` em todos os critérios. Um critério sem marca: chame-o de novo uma vez, pedindo a marca; se faltar outra vez, conta como `NÃO USEI`. Se o veredito não bate com as marcas, como um PASS com `FALTOU`, valem as marcas, e você diz isso numa linha. Antes de chamá-lo de novo depois de uma resposta parcial, rode o Desligar do Como usar do papel dele, se ele tinha ligado o app: a segunda chamada parte do ambiente como estava. Anote a duração, para o histórico.
5. **Foto de depois:** rode o mesmo comando. Ligar e usar o app só deve gravar o que o git ignora, então a foto tem de bater. Se não bater, trate como no passo 4.6. Se, depois de desfazer e repetir, os mesmos arquivos mudarem de novo, é o app que os grava ao ligar: não repita outra vez. Desfaça, diga ao usuário quais arquivos são e que o Como usar precisa mudar pelo `/build-with-team-update`, e siga com `NÃO USEI` em todos os critérios.
6. **Decida:**
   - **Todos `VISTO` ou `FORA DO USO`:** vá para o resumo.
   - **Algum `FALTOU`:** é um CHANGES. Com N igual ou maior que 3, pare como no passo 5, sem corrigir. Senão, trate cada achado de um destes jeitos:
     - **corrija.** Rode o `validar`, some 1 a N e volte ao passo 4, que põe na rodada quem a correção tocou, com o `FALTOU` no prompt. Com todos PASS de novo, o aceite volta pela regra do item 1;
     - **ou conteste com evidência,** quando o achado não proceder: o comando que ele possa rodar ou o caminho que ele possa refazer. Sem mudar nenhum arquivo, não há o que os revisores verem: chame o aceite de novo, direto, com a contestação, sem somar a N. Se ele aceitar, o achado sai. Se ele mantiver, pergunte ao usuário se corrige ou ignora, como na "Contestação mantida" do passo 5. Um `FALTOU` nunca sai só pela sua contestação.
   - **Algum `NÃO USEI`:** não é CHANGES e não gasta rodada. Diga o motivo ao usuário numa linha e siga. A marca que o `revisor-testes` deu ao critério fica como está: um `MANUAL` continua `[~] falta você`, e o resumo diz que o aceite não usou. Não conserte o ambiente por conta própria. Se o motivo é o navegador de teste em uso por outra sessão, diga também, nessa linha e no resumo, que cada sessão precisa do seu e que o `/build-with-team-update o navegador do aceite` mostra a mudança (no Codex, `$build-with-team-update o navegador do aceite`).
   - **Uma nota dele** que aponta um problema real desta mudança vale como achado: corrija, como num `FALTOU`, ou conteste com ele, do mesmo jeito.

Pronto quando: o aceite respondeu e as duas fotos batem, ou ele ficou de fora e você disse o motivo.

## 6. Resumo

**Confira a foto antes do resumo.** Rode de novo o comando da foto e compare com a foto de depois da última rodada. No time com `validar-final`, ele roda uma vez antes do resumo se ainda não passou sobre os arquivos de agora (o laço parou antes dele, o usuário decidiu seguir com pendências ou a foto diferiu): uma falha que sobrar entra no resumo. Se diferir, como numa correção depois da rodada 3, liste os arquivos e rode o `validar` com as regras do passo 3: uma falha que sobrar entra no resumo. Depois ofereça uma rodada de conferência desses arquivos (Recomendado), com quem a regra da rodada 2 em diante, do passo 4, põe para rodar, tratando esses arquivos como a correção, mais quem deu CHANGES na última rodada. O aceite entra nessa conferência só pela regra do item 1 do passo dele. Diga na pergunta quem roda e quem fica de fora: `ajuste em 2 arquivos de tela: código e lente ux conferem; testes fica de fora`. A rodada soma 1 a N e segue pelos passos 4 e 5. Se o usuário recusar, o resumo diz que esses arquivos não foram revisados, e o histórico anota `revisado: não`.

- O caminho da spec. Se ela chegou aprovada, nesta forma: `spec: <caminho> (chegou aprovada: <o recado do pedido | a sessão que abriu esta>)`.
- Critério a critério, com a marca que o `revisor-testes` deu na última rodada dele e a evidência (o comando e o resultado, ou o que foi visto): `[x]` para `FEITO`, `[~] falta você: <o que conferir>` para `MANUAL`, `[~] não verificado: <por quê>` para `NÃO VERIFIQUEI` ou item sem marca, e `[ ]` para o resto. A marca é do revisor: você só anexa a evidência.
- No time com aceite, junte a marca dele ao critério, sem trocar a do `revisor-testes`: um `MANUAL` que o aceite marcou `VISTO` sai `[x] visto em uso pelo aceite: <a prova>`; um `FEITO` que ele marcou `VISTO` ganha a prova de uso ao lado; num `NÃO USEI`, a marca do revisor fica e a linha diz `o aceite não usou: <motivo>`. Um `FALTOU` nunca chega aqui sem decisão: ele foi corrigido, o aceite aceitou a contestação ou o usuário decidiu. Se um ajuste veio depois da última vez que o aceite rodou e ele não rodou de novo, por ter ficado de fora ou porque a conferência foi recusada, diga ao lado de cada prova dele `visto antes do ajuste`.
- Os Requisitos que o `revisor-codigo` não marcou `FEITO`, se houver.
- O veredito final de cada revisor e o do aceite, quantas rodadas foram, as contestações e o que o usuário decidiu. No time com `validar-final`, se ele passou e quantas vezes rodou.
- O builder, quando a sessão não estava no modelo ou no esforço que o `team.md` pede: os dois, lado a lado.
- Os achados que não bloquearam e as falhas de `validar` e de `validar-final` que já existiam no início.
- Os afrouxamentos e a decisão do usuário, se houve.
- O conflito de negócio da spec e a decisão, se houve.
- Cada risco que o usuário deixou de fora na aprovação e, na spec que chegou aprovada, cada risco que ela deixa de fora, nas palavras do passo 2.
- Os arquivos alterados, incluindo a spec.
- Ofereça o commit. Push e MR são do usuário. Se o usuário pedir um ajuste depois do resumo, faça-o, confira a foto de novo, como acima, e corrija a entrada do histórico antes de oferecer o commit outra vez. A entrada ganha a linha `depois do resumo:`, que diz o que mudou e o que isso era:
  - **defeito que passou:** o que foi entregue estava errado, e os revisores aprovaram: feria a spec aprovada ou uma regra do projeto, ou era um erro que o papel de algum revisor manda checar, como um caso de borda, um erro não tratado ou algo que funcionava e quebrou. Diga o papel que devia ter pegado e quem apontou;
  - **pedido novo:** o usuário quis mudar ou acrescentar algo ao que foi aprovado, e ninguém deixou passar nada. Tratar agora um risco que ele deixou de fora na aprovação também é pedido novo.

  Vale também para o que outra sessão ou outra leitura apontou e o usuário mandou corrigir aqui. Na dúvida entre os dois, pergunte ao usuário numa linha. Se a linha traz um defeito que passou, diga que isso dá material para a retro, como no item "Retro", abaixo. Antes de fazer o commit, confira a foto mais uma vez: se ela mudou depois do resumo, trate como esse ajuste.
- **Histórico:** acrescente uma entrada ao fim do `TIME/historico.md` (crie o arquivo se não existir). Grave também quando o laço parar antes do resumo: com N igual a 3, no passo 5, depois de 2 tentativas sem progresso numa validação, ou quando o usuário desistir, no passo 2. O arquivo fica em `TIME`, que o exclude já tira do git.

  ```markdown
  ## AAAA-MM-DD HH:MM · docs/specs/<arquivo>.md
  - fim: resumo | resumo com ressalvas | parou em N=3 | parou: validação sem progresso | desistência | parou: regra do negócio em revisão
  - revisado: sim | não: <arquivos que nenhum revisor viu>
  - rodadas: <N> · builder: <modelo/esforço> (diferente do team.md: sim | não)
  - tempo: r1 <min> min, <quantos> revisores · r2 <min> min, <quantos>; ou "não medido" · mudança: <quantos arquivos na lista do passo 4.1> arquivos, <linhas> linhas (as do `git diff --shortstat INICIO` mais as dos arquivos novos, que ele não conta) · validar-final: passou | falhou: <o quê>, <min> min, <quantas> vezes (só no time que o tem; a linha de base não conta)
  - <papel>: <veredito de cada rodada em que rodou, ex.: r1 CHANGES → r2 PASS> · achados: r<rodada> <achado> ou r<rodada> nota de <papel> virou correção: <nota>; até 3
  - aceite: <o veredito de cada vez que rodou, ex.: CHANGES → PASS> · <min> min · faltou: <critério e o quê, até 3> · não usou: <critério e o motivo>; ou "ficou de fora: <motivo>"; com um ajuste depois da última vez que ele rodou, acrescente "antes do ajuste". Só no time que tem aceite
  - contestações: <papel>: <achado> → revisor manteve | builder ganhou | usuário corrigiu | usuário ignorou
  - spec corrigida pelo usuário: <quantas vezes, em quê; conta também as decisões do passo 5 sobre um achado que mostrou lacuna ou erro na spec>
  - negócio: <regra> → ajustou o pedido | mudou a regra | seguiu assim mesmo; ou "nenhum"
  - afrouxamentos: <o quê> → restaurado | mantido: <motivo>; ou "nenhum"
  - depois do resumo: <o que mudou> → defeito que passou (devia pegar: <papel>, apontou: usuário | outra leitura) | pedido novo; um por ajuste, separados por ";". Só quando houve ajuste depois do resumo
  - arquivos: <lista>
  ```

  Só essas linhas, cada uma curta. A linha `tempo` é o que mostra à retro uma rodada longa numa mudança pequena. A evidência de cada critério fica no resumo, não no histórico. O `fim` é `resumo com ressalvas` quando algum critério saiu `[~]` ou `[ ]`, algum Requisito não saiu `FEITO`, o `revisado` é "não" ou o `validar-final` terminou falhando.

- **Retro:** se houve contestação, achado ignorado, um `FALTOU` ou um `NÃO USEI` do aceite, a suíte inteira falhando depois de todos PASS, afrouxamento mantido, 3 rodadas, builder diferente do `team.md`, spec corrigida pelo usuário ou conflito de negócio, diga numa linha que isso dá material para a retro: `/build-with-team-retro` (no Codex, `$build-with-team-retro`).

Pronto quando: o usuário recebeu o resumo e respondeu sobre o commit, e a entrada está no histórico.

## Chamar um papel

| Papel | Arquivo | Claude Code (subagent) | Codex (agent) |
|---|---|---|---|
| spec-writer | `TIME/spec-writer.md` | `team-spec-writer` | `team_spec_writer` |
| revisor-codigo | `TIME/revisor-codigo.md` | `team-revisor-codigo` | `team_revisor_codigo` |
| revisor-testes | `TIME/revisor-testes.md` | `team-revisor-testes` | `team_revisor_testes` |
| lente `x` | `TIME/lente-x.md` | `team-lente-x` | `team_lente_x`, com todo hífen trocado por underscore |
| aceite | `TIME/aceite.md` | `team-aceite` | `team_aceite` |

- **No Claude:** chame o agent pelo nome, com o prompt da tarefa. Em sessão interativa, ele roda em segundo plano, e uma notificação só avisa que ele terminou: espere as N. O veredito chega na resposta do agent (a mensagem de retorno dele): leia o `VERDICT` desse relato.
- **No Codex:** peça cada um pelo nome, sem herdar o histórico desta conversa (no `spawn_agent`, `fork_turns: "none"`), porque o prompt já leva tudo: "Peça ao `team_revisor_codigo`, sem o histórico da conversa: <prompt>". Chame até o limite de agents simultâneos (`agents.max_concurrent_threads_per_session`; sem ele, 3) e cada um dos outros quando um terminar: um pedido além do limite falha, em vez de esperar a vez. Espere todos com o `wait_agent`: o veredito vem na mensagem do agent.

**O spec-writer** recebe em toda chamada, inclusive quando é chamado de novo, a linha `Negócio: <caminho absoluto de TIME/negocio.md>` ou `Negócio: não há`.

**Se o agent nomeado não existir,** pare e explique ao usuário. Isso acontece numa worktree nova, numa sessão aberta antes do setup, com uma ferramenta fora de `ferramentas` ou, no Codex, num projeto que não está marcado como confiável: o Codex só carrega o `.codex/agents/` de um projeto confiável. Nesse último caso, peça para marcá-lo como confiável e abrir uma sessão nova. Nos outros, ofereça, nesta ordem:
1. **Numa worktree:** copiar os adaptadores da worktree principal para a atual. O exclude vale para as duas. Depois, reiniciar a sessão, se `.claude/agents/` não existia nela.
2. **Ferramenta fora do time:** rodar o `/build-with-team-update` para acrescentá-la (no Codex, `$build-with-team-update`).
3. **Só com o ok explícito do usuário:** seguir com um subagent genérico. Como ele não traz o papel, o prompt leva o conteúdo de `TIME/<papel>.md` antes da tarefa, acrescido de "Só leia: não edite, não crie e não apague arquivos". O modelo é o do `team.md` para essa ferramenta, ou o da sessão se ele não existir. Avise que esse subagent tem ferramentas de escrita e que a única barreira é a foto do passo 4. O aceite não tem esse caminho: um subagent genérico herdaria todas as ferramentas da sessão, inclusive um navegador com as contas do usuário. Sem o `team-aceite`, diga isso, siga para o resumo com os critérios como os revisores deixaram e anote `aceite: ficou de fora: o agent não existe nesta sessão`.
