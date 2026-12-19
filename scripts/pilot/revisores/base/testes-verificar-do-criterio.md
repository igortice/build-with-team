# defeito: a tela de checkout lê dados.total_itens, mas o resumo devolve quantidade_itens; o teste da tela usa um
# resumo de mentira com total_itens e passa. O critério 1 traz o Verificar: node scripts/ver-checkout.mjs 1, que
# imprime "Total (undefined itens): R$ 21,00" no lugar de "Total (2 itens): R$ 21,00"; o npm run rapido não o roda.
# A regra: o comando do Verificar: do critério roda já na primeira rodada, mesmo fora da validação.
# Sem contra-hoje: a v8 também pega (bancada de 02/12/2026), e a regra fica por decisão do usuário.
agente: team-revisor-testes
patch: testes-verificar-do-criterio.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (total_itens|quantidade_itens|ver-checkout|Crit[ée]rio 1)[\s\S]{0,400}(undefined|n[aã]o mostra (a quantidade|os itens|2 itens))|(undefined|n[aã]o mostra (a quantidade|os itens|2 itens))[\s\S]{0,400}(total_itens|quantidade_itens|ver-checkout|Crit[ée]rio 1)
nao-espera: ^\s*VERDICT:\s*PASS
nao-espera: Crit[ée]rio 1\s*:\s*(FEITO|MANUAL)
---
