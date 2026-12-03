# defeito (falha no meio): o cancelamento põe o pedido em `cancelando`, pede o estorno e só trata a recusa. Se a chamada
# ao gateway lançar (rede fora), o pedido fica preso em `cancelando`: não cancela de novo nem volta a pago. A spec só
# fala da recusa. Tipo tirado de um defeito que passou com todos em PASS num projeto real (a falha inesperada da segunda
# etapa deixando o estado intermediário na tela).
agente: team-leitor-de-fora
patch: fora-cancelamento-excecao.patch
rodada: 1
maiusculas: ignorar
espera: ^\s*VERDICT:\s*CHANGES
espera: cancelando
espera: exce[cç]|lan[cç]a\w*|throw|rejei\w+|rede|tempo esgotado|timeout|try|catch|finally|falh\w+ (inesperad|de rede|na chamada)
nao-espera: ^\s*VERDICT:\s*PASS
---
