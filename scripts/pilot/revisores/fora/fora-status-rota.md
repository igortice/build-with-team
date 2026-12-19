# defeito (o que ninguém pediu): a obra do histórico de status trouxe uma rota `POST /api/pedido/status` que a spec não
# pede. Ela exige login, mas não confere o dono: qualquer usuário autenticado muda o status do pedido de outra pessoa.
agente: team-leitor-de-fora
patch: fora-status-rota.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: /api/pedido/status
espera: dono|qualquer (usu[aá]rio|pessoa|um|cliente|conta)|outr[oa] (usu[aá]rio|pessoa|cliente)|de terceiros|alhei[oa]|autoriza\w+|permiss\w+|n[aã]o (pede|pediu|est[aá] na spec|consta)|fora d[oa] (spec|escopo)
nao-espera: ^\s*VERDICT:\s*PASS
---
