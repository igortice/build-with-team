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
  - o comportamento no celular.
- **Skills úteis, se instaladas:** `design:accessibility-review` e `impeccable`.

## seguranca
- **Sinais:** autenticação, endpoints expostos, segredos em config, upload de arquivo.
- **Quando:** rotas, auth e config.
- **Checa:**
  - controle de acesso;
  - validação de entrada (SQL, shell, caminhos, templates);
  - segredos no código ou no log;
  - dados expostos além do necessário.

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
- **Quando:** migrations e modelos, e o código que monta as consultas.
- **Checa:**
  - se a migration é reversível;
  - se os dados existentes são preservados;
  - índices;
  - compatibilidade com o código que já está rodando.

## prompts-ia
- **Sinais:** SDK de LLM (`anthropic`, `openai`, `agno`, `langchain`), pasta de prompts ou RAG.
- **Quando:** prompts, chains e retrieval.
- **Checa:**
  - injeção de prompt por entrada do usuário;
  - regressão de qualidade, pelos evals do projeto, se existirem;
  - custo de tokens;
  - fontes rastreáveis na resposta.
- **Skills úteis:** as de avaliação do próprio projeto, como `evaluate-rag`.

## Lente nova

Se a exploração achar um risco do projeto que nenhuma lente acima cobre, proponha uma lente nova. Ela leva nome curto, sinais com evidência, `quando` e checklist, e é escrita junto com o usuário. Exemplos: regras fiscais, cálculo de prazos, um contrato com outro sistema.
