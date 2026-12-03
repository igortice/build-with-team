# Formato do `team.json`

O `TIME/team.json` guarda os dados do time para o visual. Quem o escreve é o modelo, a partir dos arquivos do time, no setup, no update, na retro e no show. Quem o lê é o `scripts/montar.mjs`, que junta os dados ao visualizador fixo e grava o `TIME/team.html`.

O modelo escreve só o que muda de projeto para projeto: os agents, o builder e a validação. O script acrescenta o que é fixo do laço: Você, Você aprova, Todos PASS?, Resumo, as setas, a volta ao builder e os passos da simulação.

## Exemplo

O exemplo mostra só 2 agents. O arquivo real traz todos, na ordem da tabela de campos.

```json
{
  "projeto": "pedido-facil",
  "ferramentas": ["claude"],
  "builder": {
    "modelos": {"claude": "Opus 5.5 · high"},
    "exigido": false,
    "base": "main",
    "allowlist": true,
    "validar": ["npm run lint", "npm test"],
    "sempre_parar": ["credenciais e segredos", "dependência nova"]
  },
  "agents": [
    {
      "id": "revisor-codigo",
      "tipo": "revisa",
      "titulo": "Revisor de código",
      "sub": "roda em toda feature",
      "modelos": {"claude": "sonnet · high"},
      "faz": "Lê o código que o builder escreveu e aponta o que fere as decisões do projeto ou complica sem necessidade.",
      "fala": "Eu leio o código que o builder escreveu e aponto o que fere as decisões do projeto ou complica sem necessidade.",
      "cuida": ["dinheiro sempre em centavos", "toda rota responde no mesmo formato"],
      "skills": [{"nome": "node"}, {"nome": "open-code-review", "rede": "só via Anthropic, autorizado em 2026-10-09"}],
      "regras": ["O webhook de pagamento não muda nada quando o evento se repete (src/api/webhook.js:6)."],
      "responde": "VERDICT: PASS ou CHANGES na primeira linha, achados com caminho e linha."
    },
    {
      "id": "lente-ux",
      "tipo": "lente",
      "titulo": "Lente UX",
      "sub": "entra se tocar nela",
      "modelos": {"claude": "sonnet · high"},
      "faz": "Olha só a experiência de quem usa as telas e só entra quando a mudança toca nelas.",
      "cuida": ["telas claras, também no celular", "o total do pedido aparece antes de pagar"],
      "skills": [{"nome": "impeccable"}],
      "regras": ["Seguir os compromissos e princípios do `PRODUCT.md`."],
      "responde": "VERDICT: PASS ou CHANGES. Se a mudança não toca o foco, PASS e diz isso.",
      "quando": "a mudança mexe na tela de checkout",
      "checa": ["Caminhos relativos, sem barra inicial, no `checkout.html`."]
    }
  ]
}
```

## Campos

| Campo | Obrigatório | O que é |
|---|---|---|
| `projeto` | sim | O nome da pasta do repo. |
| `ferramentas` | sim | As do `team.md`: `claude`, `codex` ou as duas. |
| `builder.modelos` | sim | O modelo e o esforço do builder em cada ferramenta de `ferramentas`, em palavras curtas, como `{"claude": "Opus 5.5 · high", "codex": "gpt-6.1-sol · ultra"}`. O selo mostra o da primeira ferramenta, e o painel mostra todos. |
| `builder.exigido` | sim | O `exigido` do `team.md`. Se ele faltar, `false`. |
| `builder.base` | sim | A `base` do `team.md`. |
| `builder.allowlist` | sim | `true` se o `.claude/settings.local.json` tem as entradas do time, senão `false`. |
| `builder.validar` | sim | Os comandos do `validar`. Lista vazia se o projeto não tiver nenhum. |
| `builder.validar_final` | não | Os comandos do `validar-final`: a suíte inteira, que roda na linha de base e no fim, depois que todos os revisores aprovam. Fica fora quando o `team.md` não tem o campo. |
| `builder.sempre_parar` | sim | Os itens do "sempre parar", em palavras curtas. |
| `agents` | sim | Um item por papel e por lente do `team.md`, nesta ordem: spec-writer, revisor-codigo, revisor-testes, depois as lentes e, por último, o aceite, se o time o tem. |
| `agents[].id` | sim | O nome do arquivo do papel, sem `.md`: `spec-writer`, `revisor-codigo`, `revisor-testes`, `lente-<nome>` ou `aceite`. |
| `agents[].tipo` | sim | `produz` (spec-writer), `revisa` (revisor-codigo e revisor-testes), `lente` ou `aceite`. |
| `agents[].titulo` | sim | O nome para uma pessoa, como "Revisor de código" ou "Lente segurança". |
| `agents[].sub` | sim | Uma linha curta: "escreve a spec", "roda em toda feature", "entra se tocar nela" ou, no aceite, "usa a feature pronta". |
| `agents[].modelos` | sim | O modelo e o esforço em cada ferramenta de `ferramentas`, em palavras curtas, como `{"claude": "sonnet · high"}`. |
| `agents[].faz` | sim | A frase de "Em poucas palavras", do arquivo do papel. |
| `agents[].fala` | não | A mesma frase do `faz` em primeira pessoa, como o agent se apresenta no balão do cartão: "Eu reviso a mudança contra a spec." Sem ela, o visual passa para a primeira pessoa só o verbo que abre cada frase do `faz`. Numa lente, não escreva a `fala`: o cartão da lente diz quando ela entra, a partir do `quando`. |
| `agents[].cuida` | sim | Os itens de "Em poucas palavras", do arquivo do papel. De 2 a 4. |
| `agents[].skills` | sim | As skills da seção Skills do papel. `rede` só na que usa rede, com o texto da autorização. Lista vazia se não houver nenhuma. |
| `agents[].regras` | sim | As regras de "Regras deste projeto", com a evidência. |
| `agents[].responde` | sim | Uma linha sobre o formato da resposta: a spec, no spec-writer; o VERDICT, nos revisores e nas lentes; o VERDICT com uma marca de uso por critério, no aceite. |
| `agents[].quando` | só lente | O `quando` em palavras, como "a mudança mexe nas telas do chat ou do admin". |
| `agents[].checa` | só lente | Os itens de Checa do papel. |
| `agents[].como` | só aceite | Os itens do Como usar do papel, em palavras: como liga, onde abre, qual conta de teste, como desliga e qual tela usa (o servidor de navegador e as ferramentas dele, ou "por comando"). Sem senha nem segredo. |

## Regras

- **Fonte:** tudo sai dos arquivos do time. Nada é inventado nem resumido além do que os campos pedem.
- **Time v2:** um papel sem "Em poucas palavras" usa o Papel em `faz` e o Foco em `cuida`, e quem grava avisa que o update põe o time em dia.
- **Time no formato antigo** (sem os arquivos dos papéis): não escreva o `team.json`. Diga que o `/build-with-team-update` migra o time e pare.
- **Português:** todo texto em português do Brasil.
- **Código:** um trecho entre crases, como um caminho ou um nome de teste, aparece como código no visual. Mantenha as crases que vêm dos papéis.
- **Gravar:** depois de gravar o `team.json`, rode `node <pasta da skill build-with-team-show>/scripts/montar.mjs <TIME>`. O script valida os dados e para com uma mensagem clara se algo faltar. Com o `team.md` na pasta, ele também para quando o `team.json` não tem um agent por arquivo de papel, ou quando algum arquivo do time mudou depois dele: o `team.json` é uma cópia, e os arquivos do time são a fonte.
