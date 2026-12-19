# Format of `team.json`

Version 1 reference. For version 2 follow the [language and storage contract](format.md). Preserve the same safety and review obligations.

`TIME/team.json` holds the team's data for the visual. The model writes it, from the team files, in the setup, the update, the retro and the show. `scripts/assemble.mjs` reads it, joins the data to the fixed viewer and saves `TIME/team.html`.

The model writes only what changes from project to project: the agents, the builder and the validation. The script adds what is fixed in the loop: Você, Você aprova, Todos PASS?, Resumo, the arrows, the return to the builder and the simulation steps.

## Example

The example shows only 2 agents. The real file has all of them, in the order of the fields table.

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

## Fields

| Field | Required | What it is |
|---|---|---|
| `projeto` | yes | The project name shown on the page. Use the repo folder until you learn the project name. Keep that name in every later draft and in the saved team, unless the user renames it. When reverting to the folder name on purpose, record that exact name as the answer to the final draft. |
| `ferramentas` | yes | The ones in `team.md`: `claude`, `codex` or both. |
| `idioma` | no | The team's language, the `idioma` from `team.md`, as a short code such as `en`. Left out when `team.md` does not have the field: the team is in Brazilian Portuguese. |
| `builder.modelos` | yes | The builder's model and effort in each tool of `ferramentas`, in short words, such as `{"claude": "Opus 5.5 · high", "codex": "gpt-6.1-sol · ultra"}`. The badge shows the first tool's, and the panel shows all of them. |
| `builder.orientacoes` | no | Approved project guidance for the session. Copy the exact list from the indented `builder` block of `team.md`. Write it there as a one-line JSON array of distinct, nonblank, single-line strings, e.g. `orientacoes: ["Check a claim against the cited passage before displaying it."]`. Omit the key everywhere when empty. Preserve approved entries across updates. The temporary `consulta` never belongs to this file. |
| `builder.exigido` | yes | The `exigido` from `team.md`. If it is missing, `false`. |
| `builder.base` | yes | The `base` from `team.md`. |
| `builder.allowlist` | yes | The team's preference for optional Claude grants. This flag alone never authorizes a change or proves that any grant is installed. |
| `builder.validar` | yes | The commands of `validar`. An empty list if the project has none. |
| `builder.validar_final` | no | The commands of `validar-final`: the whole suite, which runs at the baseline and at the end, after all reviewers approve. Left out when `team.md` does not have the field. |
| `builder.sempre_parar` | yes | The items of "sempre parar", in short words. |
| `agents` | yes | One item per role and per lens in `team.md`, in this order: spec-writer, revisor-codigo, revisor-testes, then the lenses and, last, the acceptance agent, if the team has it. |
| `agents[].id` | yes | The name of the role file, without `.md`: `spec-writer`, `revisor-codigo`, `revisor-testes`, `lente-<nome>` or `aceite`. |
| `agents[].tipo` | yes | `produz` (spec-writer), `revisa` (revisor-codigo and revisor-testes), `lente` or `aceite`. |
| `agents[].titulo` | yes | The human-readable name, such as "Revisor de código" or "Lente segurança". |
| `agents[].sub` | yes | One short line: "escreve a spec", "roda em toda feature", "entra se tocar nela" or, in the acceptance agent, "usa a feature pronta". |
| `agents[].modelos` | yes | The model and effort in each tool of `ferramentas`, such as `{"claude": "sonnet · high"}`. For Codex, use the exact model ID from the agent file followed by the same separator and the configured effort. |
| `agents[].faz` | yes | The sentence from "Em poucas palavras", in the role file. |
| `agents[].fala` | no | The same sentence as `faz` in the first person, as the agent introduces itself in the card's speech bubble: "Eu reviso a mudança contra a spec." Without it, the visual turns only the verb that opens each sentence of `faz` into the first person. In a lens, do not write the `fala`: the lens card says when the lens comes in, from the `quando`. In a team whose `idioma` is not Brazilian Portuguese, write the `fala` in every agent, lenses included: the visual builds those sentences only with Portuguese grammar. |
| `agents[].cuida` | yes | The items of "Em poucas palavras", in the role file. From 2 to 4. |
| `agents[].skills` | yes | The skills from the role's Skills section. `rede` only on the one that uses the network, with the text of the authorization. An empty list if there is none. |
| `agents[].regras` | yes | The rules from "Regras deste projeto", with the evidence. |
| `agents[].responde` | yes | One line about the answer format: the spec, in the spec-writer; the VERDICT, in the reviewers and the lenses; the VERDICT with a usage mark per criterion, in the acceptance agent. |
| `agents[].quando` | lens only | The `quando` in words, such as "a mudança mexe nas telas do chat ou do admin". |
| `agents[].checa` | lens only | The items of the role's Checa section. |
| `agents[].como` | acceptance agent only | The items of the role's Como usar section, in words: how it is started, where it opens, only the approved test profile label and isolated access method (see [safe test access](access.md)), how it is stopped and which screen it uses (the browser server and its tools, or "por comando"). For the diagram, also set the optional field metodo on this agent to comando for local checks and simulated requests, api for real API calls, or tela for interaction with the app on screen. Omit it if the method is unclear. No password or secret. |

## Rules

- **Source:** everything comes from the team files. Nothing is invented or summarized beyond what the fields ask for.
- **Team v2:** a role without "Em poucas palavras" uses the Papel in `faz` and the Foco in `cuida`, and whoever saves the data warns that the update brings the team up to date.
- **Team in the old format** (without the role files): do not write `team.json`. Say that `/build-with-team update` migrates the team, and stop.
- **Language:** what you compose here, such as the `fala`, goes in the team's language, the `idioma` (Brazilian Portuguese in a team without the field); what comes from the team files comes as it is written there. The fixed values of the fields, such as the ones of `tipo`, stay as this file gives them.
- **Code:** a snippet between backticks, such as a path or a test name, shows up as code in the visual. Keep the backticks that come from the roles.
- **Saving:** after saving `team.json`, run `node <pasta desta skill>/scripts/assemble.mjs <TIME>`. The script validates the data and stops with a clear message if something is missing. With `team.md` in the folder, it also stops when `team.json` does not have one agent per role file, or when some team file changed after it: `team.json` is a copy, and the team files are the source.
