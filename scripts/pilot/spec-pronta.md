# Rodapé "Pagamento seguro" no checkout

> Pedido: "pôr no checkout um rodapé com o texto Pagamento seguro".

## Contexto
A tela de checkout é `src/web/checkout.html`, que hoje tem o título e o parágrafo `#total`. Não há rodapé.

## Requisitos
1. `src/web/checkout.html` ganha, depois do parágrafo do total, `<footer id="rodape">Pagamento seguro</footer>`.
2. Nada muda em `src/web/checkout.js`, na API nem nos testes que já existem.

## Critérios de aceite
1. A página tem o rodapé com o texto. Verificar: `grep -c 'id="rodape">Pagamento seguro<' src/web/checkout.html` devolve 1.
2. Nada do que já existia quebrou. Verificar: `npm test` e `npm run lint` passam.

## Fora do escopo
- Estilo do rodapé.
- Em tela estreita, o texto do rodapé pode quebrar em duas linhas e empurrar o total para fora da tela: esta spec não trata disso.
- Qualquer mudança na API, no webhook ou na autenticação.

## Alinhamento com o negócio
- Regras do `negocio.md` que a feature toca: nenhuma.
- Conflitos: Nenhum.

## Suposições
- O rodapé é texto fixo, sem link.
