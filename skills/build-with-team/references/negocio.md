# Business template (v1)

The setup writes `.agents/team/negocio.md` from this template, with the user's answers. The retro and the update maintain that file, always with the user's ok. The spec-writer checks each spec against this file and warns, before the approval, when a request breaks a rule or falls out of scope. The file is not an agent: it has no adapter.

## File format

```markdown
<!-- build-with-team · negocio · molde v1 -->
# O negócio do <projeto, o mesmo do team.json>

## O que é e para quem
<o que o produto faz e quem usa, em 1 a 3 frases, em palavras do negócio>

## Regras que nunca mudam
1. <a regra, curta: o que ela proíbe ou exige, e por quê, se o usuário disse> (<fonte>)

## Fora do escopo
- <o que o produto não faz e não deve passar a fazer sem uma decisão>

```

## File rules
- **Only what the user confirmed.** A rule comes in when the user chooses it or writes it on a card, or when the user accepts a proposal from the retro. The exploration only suggests, with the evidence.
- **The source of each rule:** the path of the doc the rule came from (`README.md`, `docs/…`), "dito pelo usuário em <data>" or, for a rule that came from the retro, "retro de <data>: <evidência>".
- **Business rules, not code rules.** "Estorno é sempre manual" belongs to the business; "dinheiro em centavos" is a code convention, which stays in `AGENTS.md` and in the reviewers' rules. When in doubt, the rule stays where the user recognizes it.
- **Empty is valid.** With no rules or with nothing out of scope, write "Nenhuma ainda." and say that the retro may propose.

## In the page's draft
The `negocio` field of the draft is `{"produto", "regras": [], "fora_do_escopo": []}`, with the same content: each item of `regras` is the whole line of the rule, without the number, with the source in parentheses. `negocio.md` is written again from that field. The page's `negocio` step shows these three blocks.
