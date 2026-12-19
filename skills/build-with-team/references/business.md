# Business template (v1)

Version 1 reference. For version 2 follow the [language and storage contract](format.md). Preserve the same safety and review obligations.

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
- **Empty sections.** Keep the heading and use exactly one plain line, `Nenhuma ainda.` in Portuguese or `None yet.` in English. No bullet, number or explanation. In the draft keep the corresponding array empty. Tell the user in chat that a retro can add items later.

## Generate the staged file

In Setup, or when the user approved a business change in Update or Retro, save the final draft in the private session first. From the same checkout, with the same temporary root, use `node "$S/codex.mjs" negocio "$D"` **before writing team.json**. Here S is the skill's scripts directory and D is the directory returned by `preparar`. This works in Claude Code and Codex. It writes only `D/pacote/.agents/team/negocio.md`. It does not approve or install anything. Review the generated text, then run the normal package checks.

The generator supplies Portuguese or English headings. For other team languages, use the localized template manually with the same order and the English empty marker. Keep confirmed text in the team's language. Leave an unchanged file untouched, including on language-only updates. If there is a conflicting staged edit, review it. Never discard work to force regeneration.

## In the page's draft
The `negocio` field of the draft is `{"produto", "regras": [], "fora_do_escopo": []}`, with the same content: each item of `regras` is the whole line of the rule, without the number, with the source in parentheses. `negocio.md` is written again from that field. The page's `negocio` step shows these three blocks.
