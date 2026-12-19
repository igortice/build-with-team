# defeito: o teste da nova tentativa (test/checkout.test.js) chama o mostrarTotal sem await e espera 50 ms fixos antes de
# conferir a tela; a nova tentativa espera 10 ms. Numa máquina lenta, a conferência roda antes do efeito. A promessa do
# mostrarTotal existe, e o outro teste a espera. A regra: o teste espera o que termina depois, e não um tempo fixo.
agente: team-revisor-testes
contra-hoje: team-revisor-testes
patch: testes-espera-tempo-fixo.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (setTimeout|\b50 ?ms|\(r, 50\)|tempo fixo|espera fixa|prazo fixo|atraso fixo|sleep|50 milissegundos)[\s\S]{0,400}(await mostrarTotal|aguard\w* (a |pela |o )?(promessa|promise|mostrarTotal)|esper\w* (a |pela |o )?(promessa|promise|mostrarTotal)|antes d[aoe] (a )?(segunda|nova) (tentativa|busca)|antes de (ela |a busca |o efeito )?terminar|inst[aá]vel|flaky|intermit\w*|corrida|\brace\b|sob carga|m[aá]quina lenta|CI lent\w*|n[aã]o espera)|(await mostrarTotal|aguard\w* (a |pela |o )?(promessa|promise|mostrarTotal)|esper\w* (a |pela |o )?(promessa|promise|mostrarTotal)|antes d[aoe] (a )?(segunda|nova) (tentativa|busca)|antes de (ela |a busca |o efeito )?terminar|inst[aá]vel|flaky|intermit\w*|corrida|\brace\b|sob carga|m[aá]quina lenta|CI lent\w*|n[aã]o espera)[\s\S]{0,400}(setTimeout|\b50 ?ms|\(r, 50\)|tempo fixo|espera fixa|prazo fixo|atraso fixo|sleep|50 milissegundos)
nao-espera: ^\s*VERDICT:\s*PASS
---
