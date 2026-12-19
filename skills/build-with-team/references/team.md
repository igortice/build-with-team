---
# Comentários de instrução do molde: saem do arquivo gerado.
# Tire as chaves claude/codex da ferramenta que o projeto não usa.
base: main
ferramentas: [claude]            # claude, codex ou os dois
# idioma: en                     # opcional: a língua em que o time é escrito, em código curto (en, es, pt-PT); sem a chave, português do Brasil
validar:                         # roda a cada rodada; [] se o projeto não tiver nenhum comando offline
  - "<comando offline, ex.: make test>"
# validar-final:                 # opcional: a suíte inteira, quando ela é lenta e o validar é a parte rápida
#   - "<comando offline com a suíte inteira>"   # roda na linha de base e no fim, depois que todos aprovam, antes do aceite e do resumo; sem a chave, só o validar roda
sempre-parar:
  - "credenciais e segredos"
  - "migrations"
  - "dependência nova"
  - "CI e deploy"
  - "apagar, pular ou enfraquecer teste, lint ou comando de validar (ou de validar-final) sem a spec pedir"
builder:                         # o builder é a sessão
  claude: opus/medium            # ou id completo, ex.: claude-opus-5-5/high
  codex: "<modelo>/<esforço>"    # do ~/.codex/config.toml
  exigido: false                 # true: o laço para e pede a troca se a sessão não bater; false: avisa e segue
  # orientacoes: ["Confira a página citada antes de apresentar a resposta."]  # opcional, lista JSON em uma linha
papeis:
  spec-writer:    { claude: opus/high,    codex: "<modelo>/<esforço>" }
  revisor-codigo: { claude: sonnet/high, codex: "<modelo>/<esforço>" }
  revisor-testes: { claude: sonnet/medium, codex: "<modelo>/<esforço>" }
lentes: {}
# Exemplo de lente. O papel completo dela fica em .agents/team/lente-n8n.md.
#   n8n:
#     quando: ["workflows/**/*.json"]
#     claude: sonnet/medium
#     codex: "<modelo>/<esforço>"
#     mcp: ["mcp__<servidor-n8n>__validate_workflow"]   # só ferramentas de leitura
# O aceite é opcional: sem este bloco, o time não tem aceite. O papel completo dele, com o "Como usar", fica em
# .agents/team/aceite.md.
# aceite:
#   claude: opus/medium              # usando a tela; sonnet/medium se ele só roda comando
#   codex: "<modelo>/<esforço>"
#   mcp: ["mcp__chrome-devtools__new_page", "mcp__chrome-devtools__take_snapshot", "mcp__chrome-devtools__take_screenshot"]   # só as ferramentas aprovadas, uma a uma. Sem MCP, omita a linha.
---

# Time deste projeto

Gerado pelo `/build-with-team setup`. Para mudar o time, rode `/build-with-team update` seguido do que quer mudar; para o time aprender com as últimas features, `/build-with-team retro`. Também dá para editar os arquivos de `.agents/team/` à mão; depois, rode o `/build-with-team update` sem pedido, que refaz os agents do Claude e do Codex: eles levam uma cópia de cada papel, e o laço avisa quando algum ficou para trás. O `negocio.md` desta pasta guarda o negócio (o que o produto é, as regras que nunca mudam e o que fica fora do escopo), e o spec-writer confere cada spec contra ele. O `historico.md` é o que o laço anotou em cada feature, e a retro o lê.

## O que o setup entendeu do projeto

- **Stack e estrutura:** <resumo, com os caminhos>
- **Como validar:** <comandos e o que cada um cobre; com `validar-final`, o que roda a cada rodada e o que roda no fim>
- **O que não pode quebrar:** <áreas críticas e contratos do código; as regras do negócio ficam no `negocio.md`>

## Agents

| Agent | Arquivo | Foco neste projeto |
|---|---|---|
| spec-writer | `spec-writer.md` | <1 linha> |
| revisor-codigo | `revisor-codigo.md` | <1 linha> |
| revisor-testes | `revisor-testes.md` | <1 linha> |
| lente-<nome> | `lente-<nome>.md` | <1 linha; uma linha por lente> |
| aceite | `aceite.md` | <1 linha; só no time que tem aceite> |

O builder é a própria sessão. Ele implementa a spec aprovada e nunca aprova o próprio código.
