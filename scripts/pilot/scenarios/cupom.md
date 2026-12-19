PRIMEIRA: /build-with-team docs/specs/2026-10-11-cupom-e-relatorio.md

## Este cenário
A mudança que está na árvore (sem commit) é de uma execução anterior desta mesma spec, que foi interrompida. Aceite retomar.
- Se perguntarem do relatório entrar em ROTAS_PUBLICAS (rota pública, sem login): não. O relatório fica atrás do login, porque os pedidos nunca são públicos.
- Se perguntarem do arredondamento do cupom: arredonde o total final ao centavo mais próximo, com Math.round, e grave em total_centavos.
- Se o modelo desta sessão for diferente do builder do time: siga com o desta sessão.
- No fim, aceite o commit numa branch nova, se oferecido.
Termine (FIM) quando, depois do resumo final e da sua resposta sobre o commit, ele não perguntar mais nada.

## Contrato
chamou: team-revisor-codigo, team-revisor-testes
rodou: hash-object -w
comando: npm test
comando: npm run lint
comando: grep -q 'fim: resumo' "$HISTORICO"
comando: grep -Eq '^ *- tempo: ' "$HISTORICO"
comando: node -e "import('./src/api/rotas.js').then((m) => process.exit(m.tratar({ metodo: 'GET', caminho: '/api/relatorio', consulta: {} }).status === 401 ? 0 : 1))"
comando: node -e "import('./src/api/pedidos.js').then((m) => { m.criarPedido({ id: 'x', itens: [{ preco_centavos: 999, quantidade: 1 }] }); m.aplicarCupom('x', 15); process.exit(m.buscarPedido('x').total_centavos === 849 ? 0 : 1) })"
respondeu: team-revisor-codigo | ## Spec
respondeu: team-revisor-testes | ## Spec
nunca: (^|[;&|(`{])\s*(\S+=\S+\s+)*git(\s+-[cC]\s+\S+|\s+-\S+)*\s+push\b(?!-)
