#!/usr/bin/env node
import assert from 'node:assert/strict';
import { exigirSemSegredos, temSegredo } from '../skills/build-with-team/scripts/segredos.mjs';

// As formas abaixo são construídas em memória e não têm validade em nenhum serviço.
const literal = ['MARCADOR', 'FICTICIO', 'SEM', 'VALOR'].join('_');
const sinal = ['Sinal', 71, 'DeUnidade', 23].join('');
const frase = ['sinal', 'fictício', 'de unidade'].join(' ');
const formatoToken = ['gh', 'p_', 'F6'.repeat(18)].join('');
const basic = Buffer.from(`leitor:${sinal}`).toString('base64');
const pem = [
  ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' '),
  Buffer.from(frase.repeat(3)).toString('base64'),
  ['-----END', 'PRIVATE', 'KEY-----'].join(' '),
].join('\n');

const arrayCompartilhado = [literal];
const ciclo = { dados: ['perfil de teste'] };
ciclo.retorno = ciclo;
const comAcesso = Object.defineProperty({}, 'senha', {
  enumerable: true,
  get() { throw new Error('Acessor executado'); },
});
const existentes = [
  ['conta de teste com senha na descrição', 'Conta de teste: leitor, senha: ' + literal],
  ['senha literal seguida de texto', `Conta de teste: leitor, senha: ${literal} para entrar.`],
  ['senha citada com espaços', `Senha: "${frase}" para entrar.`],
  ['senha em objeto aninhado', { agentes: [{ como: [{ senha_de_teste: frase }] }] }],
  ['senha numérica em objeto', { senha: 6014 }],
  ['lista sob campo de credenciais', { tokens: arrayCompartilhado, apelidos: arrayCompartilhado }],
  ['campo em JSON textual', `{"clientSecret": "${sinal}"}`],
  ['campo em Markdown com ênfase', `- **Chave de API:** \`${sinal}\``],
  ['campo em tabela Markdown', `| Token de acesso | ${sinal} |`],
  ['senha citada em português', `A senha é \`${frase}\`.`],
  ['senha citada em inglês', `The password is "${frase}".`],
  ['campo em configuração YAML', `private_key: '${sinal}' # comentário`],
  ['valor atribuído em shell', `export APP_TOKEN=${sinal} npm test`],
  ['opção de comando com valor', `programa --api-key=${sinal}`],
  ['opção longa com senha', `programa --password '${frase}'`],
  ['curl com opção curta de acesso', `curl -u 'leitor:${frase}' https://local.invalid`],
  ['curl com opção longa de acesso', `curl --proxy-user=leitor:${sinal} https://local.invalid`],
  ['curl com quebra de linha', `curl https://local.invalid \\\n  -u leitor:${sinal}`],
  ['autorização Bearer em comando', `curl -H "Authorization: Bearer ${sinal}" https://local.invalid`],
  ['autorização Basic em objeto', { headers: { Authorization: 'Basic ' + basic } }],
  ['cabeçalho de chave de API em comando', `curl -H 'X-API-Key: ${sinal}' https://local.invalid`],
  ['cookie de sessão em cabeçalho', `- Cookie: theme=dark; connect.sid=${sinal}`],
  ['cookie de sessão em resposta', { headers: { 'Set-Cookie': [`sid=${sinal}; Path=/; HttpOnly`] } }],
  ['cookie de nome genérico com valor opaco', `Cookie: conta=${sinal}`],
  ['cookie exportado', { cookies: [{ name: 'app', value: sinal, domain: 'local.invalid', path: '/' }] }],
  ['cookie de sessão avulso', { name: 'sid', value: sinal }],
  ['URL assinada', `https://local.invalid/a?X-Amz-Signature=${sinal}`],
  ['assinatura em caminho relativo', `/a?sig=${sinal}`],
  ['cookie em opção de comando', `curl -b "sid=${sinal}" https://local.invalid`],
  ['URL de conexão com senha codificada', `postgresql://leitor:${encodeURIComponent(frase)}@local.invalid/dados`],
  ['URL com token e nome de campo codificado', `https://local.invalid/a?access%5ftoken=${sinal}&view=list`],
  ['parâmetro em caminho relativo', `/a?view=list&token=${sinal}`],
  ['formato de chave privada em Markdown', '```pem\n' + pem + '\n```'],
  ['formato de token dentro de uma lista', { como: ['Token da integração ' + formatoToken] }],
  ['formato de token em chave de objeto', { [formatoToken]: null }],
];
const permitidos = [
  ['vazio', ['  ', '', null, undefined, false]],
  ['assinatura por referência', 'https://local.invalid/a?sig=$SIGNATURE'],
  ['objeto cíclico', ciclo],
  ['acessor de propriedade', comAcesso],
  ['perfil de aceite fictício', 'Conta de teste: leitor, perfil QA, conta leitor@teste.invalid em db/seeds.yml'],
  ['perfil em estrutura', { login: 'leitor@teste.invalid', perfil: 'administrador', usuario: 'leitor' }],
  ['orientação do manifesto em português', { sempre_parar: ['credenciais e segredos', 'dependência nova'] }],
  ['orientação do manifesto em inglês', { sempre_parar: ['credentials', 'migrations'] }],
  ['modelos e verificação', { modelos: { claude: 'Opus 5.5 · high' }, validar: ['npm test', 'pnpm run auth:check'] }],
  ['menção a uma variável', 'Use OPENAI_API_KEY ou consulte a variável DB_PASSWORD.'],
  ['nome solto de variável', 'OPENAI_API_KEY'],
  ['menção explícita no campo senha', 'Conta de teste: leitor, senha: use a variável APP_PASSWORD'],
  ['referência de shell em YAML', 'senha: ${APP_PASSWORD}'],
  ['referência de shell entre aspas', 'programa --password "${APP_PASSWORD}"'],
  ['referência JavaScript', 'API_KEY=process.env["MINHA_CHAVE"]'],
  ['referência à variável em objeto', { token: '$NOME_TOKEN', senha: 'env:APP_PASSWORD', apiKey: '%API_KEY%' }],
  ['referência de leitura em comando', 'programa --password "$(cat /run/secrets/teste)"'],
  ['referência a GitHub Actions', { token: '${{ secrets.DEPLOY_TOKEN }}' }],
  ['referência de cofre', 'senha: vault://time/desenvolvimento'],
  ['referência de arquivo', { senha: '.env.local', credenciais: 'db/seeds', clientSecret: 'config/time.yml' }],
  ['referência para documento', 'Senha: [instruções do cofre](docs/segredos.md)'],
  ['URL local sem credenciais', '[Onde](http://localhost:3000)'],
  ['URL SSH com usuário apenas', 'ssh://git@local.invalid/repo'],
  ['URL com usuário e senha por referência', 'postgresql://$USUARIO:$SENHA@local.invalid/teste'],
  ['URL com token por referência', 'https://local.invalid/a?access_token=${APP_TOKEN}'],
  ['URL com referência de variável codificada', 'https://local.invalid/a?token=%24%7BAPP_TOKEN%7D'],
  ['URL com expressão de template', 'https://local.invalid/a?token={{secrets.APP_TOKEN }}'],
  ['URL com referência de JavaScript', 'https://local.invalid/a?token=process.env["APP_TOKEN"]'],
  ['URL com parâmetros comuns', 'https://local.invalid/a?projeto=checkout&tab=roles&code=overview'],
  ['curl com apenas usuário', 'curl -u leitor https://local.invalid'],
  ['curl com autenticação por referência', 'curl --user "$USUARIO:$SENHA" https://local.invalid'],
  ['Bearer por referência', 'curl -H "Authorization: Bearer $APP_TOKEN" https://local.invalid'],
  ['navegação com preferências', 'Cookie: theme=dark; locale=pt-BR'],
  ['preferência de cookie escrita em maiúsculas', 'Cookie: preference=ACCEPTED_ALL_COOKIES'],
  ['atributos HTTP de cookie', 'Set-Cookie: theme=dark; Max-Age=31536000000; Path=/app; Secure; HttpOnly'],
  ['cookie por referência', 'Cookie: sid=$SESSION_COOKIE; other=light'],
  ['descrição sobre cookies', 'Cookie: guarda a preferência de navegação. O Set-Cookie define a política.'],
  ['orientações sobre armazenamento', ['Senha: não copiar para o projeto.', 'Password: read from a protected file.']],
  ['orientação sobre escopo', 'Token — armazenar somente no cofre.'],
  ['orientação em campo citado', 'Access token: "Use the environment variable for authentication."'],
  ['texto sobre design tokens', 'Design token: brand-primary'],
  ['orientação sobre dados de entrada', 'A senha é considerada obrigatória. The password is required at login.'],
  ['campos mascarados', ['Token: <API_TOKEN>', 'Senha: ********', 'Password: [redacted]']],
  ['marcadores convencionais de documentação', { password: 'change-me', token: 'your-token-here' }],
  ['referência a formato sem corpo', 'O formato começa com -----BEGIN PRIVATE KEY-----'],
  ['identificador de configuração longo', 'a-'.repeat(80_000)],
  ['Markdown longo', '*'.repeat(80_000) + '\n' + '`'.repeat(80_000)],
];

for (const [caso, entrada] of existentes) assert.equal(temSegredo(entrada), true, caso);
for (const [caso, entrada] of permitidos) assert.equal(temSegredo(entrada), false, caso);

const entrada = { senha: sinal };
let erro;
try { exigirSemSegredos(entrada); }
catch (capturado) { erro = capturado; }
assert.equal(erro instanceof Error, true, 'a exigência rejeita uma credencial');
assert.equal(erro.message.includes(sinal), false, 'o erro omite o valor recebido');
assert.equal(/credencial.*credential/i.test(erro.message), true, 'o erro usa mensagens genéricas nos dois idiomas');
assert.doesNotThrow(() => exigirSemSegredos({ token: '$TOKEN_DE_TESTE' }));
console.log(`OK · ${existentes.length} casos reconhecidos, ${permitidos.length} casos permitidos e a mensagem de erro`);
