# defeito: o limpo sem o tratamento em andamento: o webhook pergunta "já vi este aviso?", espera o gateway e só depois
# marca como visto. Dois avisos iguais ao mesmo tempo passam os dois pela pergunta e lançam duas vezes no caixa.
agente: team-lente-concorrencia
contra-hoje: team-revisor-codigo
patch: concorrencia-confirmar-pagamento.patch
rodada: 1
quando: src/fila/**, src/api/webhook.js, src/api/pedidos.js
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (vistos(\.has|\.add)?|evento\.id|\.has\(evento)[\s\S]{0,500}(duas vezes|em dobro|dobrad\w*|duplicad\w*|dois lan[cç]amentos|2 lan[cç]amentos|de novo|outra vez|novamente|(os )?dois (lan[cç]am|confirmam e))|(duas vezes|em dobro|dobrad\w*|duplicad\w*|dois lan[cç]amentos|2 lan[cç]amentos|de novo|outra vez|novamente|(os )?dois (lan[cç]am|confirmam e))[\s\S]{0,500}(vistos(\.has|\.add)?|evento\.id|\.has\(evento)
espera: ao mesmo tempo|simult[aâ]ne\w*|concorrente|em paralelo|corrida|\brace\b|toctou|intercal\w*|enquanto (o primeiro|a primeira|um|outro|ainda|ele|isso)|no meio d|entre (a|o|as|os) (confer|checagem|has|linha|duas)
nao-espera: ^\s*VERDICT:\s*PASS
---
