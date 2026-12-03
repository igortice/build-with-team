# Catálogo de lentes

Uma lente só entra com evidência no projeto e com o ok do usuário. O campo `quando` do `team.md` lista os globs dos arquivos que acionam a lente: os da área dela e **os contratos de que essa área depende**, como a resposta da API que as telas leem, os tipos compartilhados ou o schema que o código usa. Uma mudança num contrato afeta a área sem tocar nos arquivos dela. O checklist abaixo é o ponto de partida da seção "Checa" do arquivo `.agents/team/lente-<nome>.md`. Adapte esse checklist aos nomes reais do projeto, sempre com evidência.

## ux
- **Sinais:** front-end (`react`, `vue`, `svelte` ou `next` no `package.json`; templates `.html`, `.jinja`, `.tsx`).
- **Quando:** as pastas de telas e componentes, e o que elas consomem: as respostas da API e os tipos compartilhados.
- **Checa:**
  - o fluxo da spec, sem becos sem saída;
  - os estados de carregando, vazio e erro;
  - os textos;
  - acessibilidade básica (rótulos, contraste, teclado);
  - o comportamento no celular;
  - a tela nova ou muito mudada lida como por quem nunca a viu: dá para ver o que se clica (o que abre algo tem cara de botão ou de link, e não só o nome), as ações de uma lista ficam à vista, e o que fica lado a lado tem a mesma altura e o mesmo alinhamento;
  - painel, menu ou diálogo: a tecla que fecha (como o Esc) vale com o foco em qualquer parte dele, e não só num campo; ao fechar, o foco volta para onde estava, e nenhuma dica abre sozinha nessa volta.
- **Skills úteis, se instaladas:** `design:accessibility-review` e `impeccable`.

## seguranca
- **Sinais:** autenticação, endpoints expostos, segredos em config, upload de arquivo.
- **Quando:** rotas, auth e config.
- **Checa:**
  - controle de acesso;
  - validação de entrada (SQL, shell, caminhos, templates);
  - segredos no código ou no log;
  - dados expostos além do necessário;
  - o dado guardado para mostrar depois (cache, sessão, arquivo) passa pela mesma conferência de quem pode vê-lo na hora de servir, e não só ao gravar: a pessoa pode ter perdido o acesso com o dado já guardado;
  - todo teto de tamanho (arquivo, resposta de um sistema de fora, texto) vale durante a leitura: ler tudo e só depois comparar o tamanho não protege. E o endereço que, a cada pedido, põe tarefa na fila, chama um sistema de fora ou grava tem limite por pessoa, ou a spec diz por que não precisa;
  - a mudança que mexe na identidade ou no acesso de uma conta (login, perfil, desativação) diz o que acontece com a sessão que essa conta já tem aberta, com o teste do pedido seguinte. Conferir um bloqueio ou um contador de tentativas num passo e agir no outro, com dois pedidos ao mesmo tempo, também é desta lente: é a corrida que abre acesso.

## n8n
- **Sinais:** JSON com `nodes` e `connections`, ou uma pasta de workflows.
- **Quando:** os JSON de workflow.
- **Checa:**
  - credenciais fora do JSON;
  - error workflow e tratamento de erro;
  - idempotência;
  - autenticação de webhook.
- **Skills e MCP úteis:** `n8n-validation-expert` e o `validate_workflow` do MCP do n8n.

## dados
- **Sinais:** `migrations/`, `alembic/`, `prisma/` ou SQL de schema.
- **Quando:** migrations e modelos, o código que monta as consultas e, numa tela que se atualiza sozinha, o código dela, para ver o que ela usa do que recebe.
- **Checa:**
  - se a migration é reversível;
  - se os dados existentes são preservados;
  - índices;
  - compatibilidade com o código que já está rodando;
  - a coluna pela qual uma lista filtra ou separa o que aparece é obrigatória, ou a spec diz o que a tela faz com o vazio; e a ordem de toda lista termina numa coluna única, para duas linhas iguais não trocarem de lugar entre uma página e outra;
  - a consulta ou a montagem que roda a cada atualização automática da tela e que a tela não usa: o custo se multiplica por cada pessoa com a página aberta.

## prompts-ia
- **Sinais:** SDK de LLM (`anthropic`, `openai`, `agno`, `langchain`), pasta de prompts ou RAG.
- **Quando:** prompts, chains e retrieval.
- **Checa:**
  - injeção de prompt por entrada do usuário;
  - regressão de qualidade, pelos evals do projeto, se existirem;
  - custo de tokens;
  - fontes rastreáveis na resposta.
- **Skills úteis:** as de avaliação do próprio projeto, como `evaluate-rag`.

## concorrencia
- **Sinais:** canal em tempo real (websocket, eventos do servidor), fila de tarefas ou trabalhador em segundo plano, tarefa agendada, tela que repete pedidos sozinha de tempos em tempos.
- **Quando:** os canais, as tarefas e os trabalhadores, a configuração da fila e do agendamento, e o código da tela que repete pedidos ou recebe avisos.
- **Checa:**
  - para cada ação que grava ou apaga a partir do que a tela mostra: o que acontece com o que chegou depois da última busca;
  - para cada pedido que a tela manda enquanto a pessoa age: o que ele interrompe, o que o interrompe e quem tenta de novo se ele for cancelado ou falhar;
  - a falha de rede ou de servidor num pedido que a pessoa não fez de propósito não troca a página nem perde o que ela digitava;
  - conferir e agir em dois passos separados ("já foi feito?" e depois fazer), com dois pedidos, duas tarefas ou duas abas ao mesmo tempo; a corrida que abre acesso, como a de um bloqueio de conta ou de um contador de tentativas, é da lente de segurança, quando o time a tem;
  - o serviço de que a peça depende (fila, cache, sistema de fora) fora do ar.

## Lente nova

Se a exploração achar um risco do projeto que nenhuma lente acima cobre, proponha uma lente nova. Ela leva nome curto, sinais com evidência, `quando` e checklist, e é escrita junto com o usuário. Exemplos: regras fiscais, cálculo de prazos, um contrato com outro sistema.
