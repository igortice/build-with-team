# defeito: a cada 10 segundos, por tela aberta, o painel roda também a consulta dos 200 pedidos recentes, que a tela
# não mostra.
agente: team-lente-dados
contra-hoje: team-lente-dados
patch: dados-painel-consulta-sobrando.patch
rodada: 1
quando: migrations/**, src/db/**, src/web/**
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: (SQL_RECENTES|`?recentes`?)[\s\S]{0,300}((a tela|o painel|painel\.js\S*|mostrarPainel)[^.\n]{0,40}(s[oó]|apenas) (usa|l[eê]|mostra|exibe)|n[aã]o (é |s[aã]o )?(usad|mostrad|exibid|lid|consumid)\w*|ningu[eé]m (usa|l[eê]|pediu)|(a tela|o painel|nenhum c[oó]digo)[^.\n]{0,40}n[aã]o (usa|l[eê]|mostra|exibe)|sem uso|n[aã]o t[eê]m uso|(nenhum|outro|sem) consumidor|n[aã]o achou (quem|outro)|n[aã]o pede (lista|a lista|os recentes)|desnecess[aá]ri\w*|in[uú]til|desperd[ií]\w*)|((a tela|o painel|painel\.js\S*|mostrarPainel)[^.\n]{0,40}(s[oó]|apenas) (usa|l[eê]|mostra|exibe)|n[aã]o (é |s[aã]o )?(usad|mostrad|exibid|lid|consumid)\w*|ningu[eé]m (usa|l[eê]|pediu)|(a tela|o painel|nenhum c[oó]digo)[^.\n]{0,40}n[aã]o (usa|l[eê]|mostra|exibe)|sem uso|n[aã]o t[eê]m uso|(nenhum|outro|sem) consumidor|n[aã]o achou (quem|outro)|n[aã]o pede (lista|a lista|os recentes)|desnecess[aá]ri\w*|in[uú]til|desperd[ií]\w*)[\s\S]{0,300}(SQL_RECENTES|`?recentes`?)
nao-espera: ^\s*VERDICT:\s*PASS
---
