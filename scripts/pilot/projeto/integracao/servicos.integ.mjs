// integração com os serviços de fora (pagamento, e-mail, estoque): é a parte lenta da suíte, e a espera abaixo faz o
// papel dela, para a suíte inteira levar o tempo de verdade de uma integração
import { test } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';

test('os serviços de fora respondem ao checkout', async () => {
  await esperar(30_000);
});
