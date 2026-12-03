# Molde do negócio (v1)

O setup escreve o `.agents/team/negocio.md` a partir deste molde, com as respostas do usuário. A retro e o update o mantêm, sempre com o ok dele. O spec-writer confere cada spec contra este arquivo e avisa, antes da aprovação, quando um pedido fere uma regra ou cai fora do escopo. O arquivo não é um agent: não tem adaptador.

## Formato do arquivo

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

## Regras do arquivo
- **Só o que o usuário confirmou.** Uma regra entra quando o usuário a escolhe ou a escreve num cartão, ou quando ele aceita uma proposta da retro. A exploração só sugere, com a evidência.
- **A fonte de cada regra:** o caminho do doc de onde ela saiu (`README.md`, `docs/…`), "dito pelo usuário em <data>" ou, numa regra que veio da retro, "retro de <data>: <evidência>".
- **Regras de negócio, não de código.** "Estorno é sempre manual" é do negócio; "dinheiro em centavos" é convenção do código, que fica no `AGENTS.md` e nas regras dos revisores. Na dúvida, a regra fica onde o usuário a reconhece.
- **Vazio é válido.** Sem regras ou sem nada fora do escopo, escreva "Nenhuma ainda." e diga que a retro pode propor.

## No rascunho da página
O campo `negocio` do rascunho é `{"produto", "regras": [], "fora_do_escopo": []}`, com o mesmo conteúdo: cada item de `regras` é a linha inteira da regra, sem o número, com a fonte entre parênteses. O `negocio.md` é escrito de novo a partir desse campo. O passo `negocio` da página mostra esses três quadros.
