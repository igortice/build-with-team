const FORMATO_RECONHECIVEL = /(?<![\w-])(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{20,}|sk_(?:live|test)_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{24,}|AIza[A-Za-z0-9_-]{35}|(?:AKIA|ASIA)[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{12,})(?![\w-])/;
const CHAVE_PRIVADA = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[ \t]*\r?\n[ \t]*[A-Za-z0-9+/]{20,}/;

const CAMPOS = /(?:^|_)(?:password|passwd|pwd|passphrase|senha(?:_de_teste)?|api_?key|private_?key|secret_?key|access_?key_?id|secret_?access_?key|client_?secret|chave_(?:de_api|privada)|(?:access|refresh|auth|session|bearer|id|api|oauth)_?token|token_d[ea]_(?:acesso|api)|oauth2_bearer)$/;
const CAMPOS_CURTOS = /^(?:tokens?|secrets?|segredos?|credentials?|credencia(?:l|is)|jwt)$/;
const VARIAVEL_CREDENCIAL = /^(?:[A-Z][A-Z0-9]*_)+(?:TOKEN|SECRET|SEGREDO|PASS|SENHA)$/;

const REFERENCIA_VARIAVEL = /^(?:\$(?:[\w]+|\{[\w]+\}|env:[\w]+)|%[\w]+%|\$\{\{[^{}]+\}\}|\{\{[^{}]+\}\}|(?:process\.env|import\.meta\.env|os\.environ|var|secrets|env)(?:\.[\w]+|\[['"][\w]+['"]\])|(?:env|secret|vault|file):\S+|(?:os\.getenv|System\.getenv|Deno\.env\.get|env)\(['"][\w]+['"]\)|\$\((?:cat|printenv|op read|vault kv get)\s+[^)]+\))$/u;
const REFERENCIA_ARQUIVO = /^(?:\.env(?:\.[\w.-]+)?|(?:\.{1,2}\/|\/run\/secrets\/|(?:db\/seeds|seeds|config|secrets|credentials)\/)[\w./-]+|db\/seeds|(?:[\w.-]+\/)*[\w.-]+\.(?:env|json|ya?ml|toml|md))$/i;
const MARCADOR = /^(?:<[^<>]+>|\[(?:redacted|masked|oculto|omitido)\]|[*•.…]+|\?+|x{3,}|null|undefined|true|false|none|nenhum[ao]?|obrigat[óo]ri[ao]|required|redacted|masked|ocult[ao]|omitid[ao]|changeme|placeholder|exemplo|example|dummy|change[-_]me|replace[-_]me|(?:your|seu|sua)[-_](?:password|senha|token|api[-_]?key|secret|segredo|chave)(?:[-_](?:here|aqui))?|(?:test|fake|example|mock|demo|sample)[-_](?:password|token|api[-_]key|secret))$/i;
const ORIENTACAO = /^(?:use|leia|veja|consulte|obtenha|guarde|armazene|set|read|see|load|fetch|store|provided|definid[ao]|carregad[ao])\b.*\b(?:env|variable|vari[áa]vel|file|arquivo|vault|cofre|seeds|environment|ambiente)\b/i;

const REFERENCIA_MARKDOWN = /^\[[^\]\r\n]+\]\([^\r\n)]+\)$/;
const URLS = /(?<![\w+.-])[a-z][a-z\d+.-]*:\/\/(?:\{\{[^{}\r\n]*\}\}|(?:process\.env|import\.meta\.env|os\.environ)\[['"][\w]+['"]\]|[^\s<>"'\x60])+/gi;
const ATRIBUICAO = /(?<![\p{L}\p{N}_/-])["'\x60*]{0,3}(?<campo>chave[ \t]+(?:de[ \t]+api|privada)|(?:token[ \t]+(?:de[ \t]+acesso|da[ \t]+api)|senha[ \t]+de[ \t]+teste|design[ \t]+token)|(?:api|access|auth|refresh|session|client|private|proxy)[ \t]+(?:key|token|secret|authorization)|[\p{L}_][\p{L}\p{N}_-]*)["'\x60*]{0,3}[ \t]*(?<separador>[:=|–—]|(?<=[ \t])(?:é|is)(?=[ \t]))(?:\*{1,2}(?=[ \t]))?[ \t]*/giu;
const OPCAO = /(?<![\w-])--([\w-]+)(?:=|[ \t]+)(?=\S)/g;
const CURL_CREDENCIAL = /(?<!\S)(?<opcao>-[ub]|--(?:proxy-)?user)(?:=|[ \t]+|(?<=-[ub]))(?=\S)/gi;
const VALOR_NO_TEXTO = /^(?:"(?:\\[^\r\n]|[^"\\\r\n])*"|'[^'\r\n]*'|\x60[^\x60\r\n]*\x60|\$\{\{[^{}\r\n]*\}\}|\{\{[^{}\r\n]*\}\}|\$\([^\r\n)]*\)|\[[^\]\r\n]+\]\([^\r\n)]+\)|<[^<>\r\n]+>|(?:process\.env|import\.meta\.env|os\.environ)\[['"][\w]+['"]\]|(?:os\.getenv|System\.getenv|Deno\.env\.get|env)\(['"][\w]+['"]\)|[^\s"'\x60,;&|)]+)/u;
const ESQUEMA_AUTH = /^(?:basic|bearer|token)[ \t]+/i;
const SINAL_NO_VALOR = /[\p{L}\p{N}][\d_@=+!]|[\d_@=+!][\p{L}\p{N}]/u;
const COOKIE_DE_SESSAO = /(?:^|[._-])(?:sess(?:ion|ao)(?:[._-]?id)?|sid|auth|jwt|token)(?:$|[._-])/i;
const ATRIBUTO_COOKIE = /^(?:domain|expires|max-age|path|priority|samesite)$/i;

function tipoDoCampo(nome) {
  const normal = nome.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s-]+/g, '_');
  if (/^(?:proxy_)?authorization$|^autorizacao$/.test(normal)) return 'autorizacao';
  if (/^(?:set_)?cookies?$/.test(normal)) return 'cookie';
  if (CAMPOS.test(normal) || CAMPOS_CURTOS.test(normal) || VARIAVEL_CREDENCIAL.test(nome) || nome === 'PGPASSWORD') return 'credencial';
  return null;
}

function semFormato(valor) {
  const texto = valor.trim();
  const par = /^(["'\x60]|\*{1,2})(.*)\1$/su.exec(texto);
  return par ? par[2].trim() : texto;
}

function literal(valor) {
  const texto = semFormato(valor);
  return /[\p{L}\p{N}]/u.test(texto) && !MARCADOR.test(texto)
    && !REFERENCIA_VARIAVEL.test(texto) && !REFERENCIA_ARQUIVO.test(texto)
    && !REFERENCIA_MARKDOWN.test(texto) && !ORIENTACAO.test(texto);
}

function segredoNoCookie(texto) {
  for (const parte of semFormato(texto).split(';')) {
    const par = /^[ \t]*([\w.-]+)[ \t]*=[ \t]*(.*)$/.exec(parte);
    if (!par || ATRIBUTO_COOKIE.test(par[1])) continue;
    const valor = VALOR_NO_TEXTO.exec(par[2])?.[0] ?? '';
    const opaco = valor.length >= 12 && /[A-Za-z]/.test(valor) && /\d/.test(valor);
    if ((COOKIE_DE_SESSAO.test(par[1]) || opaco) && literal(valor)) return true;
  }
  return false;
}

function segredoNoCampo(tipo, valor) {
  if (tipo === 'credencial') return literal(valor);
  if (tipo === 'cookie') return segredoNoCookie(valor);
  const texto = semFormato(valor);
  const esquema = ESQUEMA_AUTH.exec(texto);
  return Boolean(esquema && literal(texto.slice(esquema[0].length)));
}

function valorNoTexto(tipo, trecho, separador, parametro = false) {
  if (tipo === 'cookie') {
    const valor = /^["'\x60]/.test(trecho) ? VALOR_NO_TEXTO.exec(trecho)?.[0] : /^[^\r\n]*/.exec(trecho)[0];
    return Boolean(valor && segredoNoCookie(valor));
  }
  const esquema = tipo === 'autorizacao' ? ESQUEMA_AUTH.exec(trecho)?.[0] ?? '' : '';
  const inicio = trecho.slice(esquema.length);
  const valor = VALOR_NO_TEXTO.exec(inicio)?.[0];
  if (!valor) return false;
  const delimitado = /^["'\x60]/.test(valor);
  if (separador !== '=' && !delimitado && !SINAL_NO_VALOR.test(valor)) {
    if (/^(?:\||é|is)$/i.test(separador)) return false;
    const resto = inicio.slice(valor.length).replace(/^[ \t]+/, '');
    if (!/^(?:$|[\r\n#'"\x60),;|&\]}])/.test(resto)) return false;
  }
  return segredoNoCampo(tipo, esquema + (parametro ? decodificar(valor.replace(/\+/g, ' ')) : valor));
}

function decodificar(texto) {
  try { return decodeURIComponent(texto); }
  catch { return texto; }
}

const ASSINATURA_URL = /^(?:sig|signature|x-(?:amz|goog)-signature)$/i;

function segredoNaUrl(texto) {
  for (const [trecho] of texto.matchAll(URLS)) {
    let url;
    try { url = new URL(trecho.replace(/[),.;]+$/, '')); }
    catch { continue; }
    if (url.password && literal(decodificar(url.password))) return true;
    for (const [nome, valor] of url.searchParams) {
      if (ASSINATURA_URL.test(nome) && literal(valor)) return true;
      const tipo = tipoDoCampo(nome);
      if (tipo && segredoNoCampo(tipo, valor)) return true;
    }
  }
  return false;
}

function segredoNoTexto(texto) {
  if (FORMATO_RECONHECIVEL.test(texto) || CHAVE_PRIVADA.test(texto) || segredoNaUrl(texto)) return true;
  for (const achado of texto.matchAll(ATRIBUICAO)) {
    const { campo, separador } = achado.groups;
    const tipo = /[?&#]/.test(texto[achado.index - 1] ?? '') && ASSINATURA_URL.test(campo) ? 'credencial' : tipoDoCampo(campo);
    if (!tipo) continue;
    const trecho = texto.slice(achado.index + achado[0].length);
    const parametro = /[?&#]/.test(texto[achado.index - 1] ?? '');
    if (valorNoTexto(tipo, trecho, separador, parametro)) return true;
  }
  for (const achado of texto.matchAll(OPCAO)) {
    const tipo = tipoDoCampo(achado[1]);
    if (tipo && valorNoTexto(tipo, texto.slice(achado.index + achado[0].length), '=')) return true;
  }
  return segredoNoCurl(texto);
}

function segredoNoCurl(texto) {
  if (!/\bcurl\b/i.test(texto)) return false;
  for (const linha of texto.replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
    if (!/\bcurl\b/i.test(linha)) continue;
    for (const achado of linha.matchAll(CURL_CREDENCIAL)) {
      const trecho = linha.slice(achado.index + achado[0].length);
      if (achado.groups.opcao === '-b') {
        if (valorNoTexto('cookie', trecho, '=')) return true;
        continue;
      }
      const usuarioSenha = semFormato(VALOR_NO_TEXTO.exec(trecho)?.[0] ?? '');
      const doisPontos = usuarioSenha.indexOf(':');
      if (doisPontos >= 0 && literal(usuarioSenha.slice(doisPontos + 1))) return true;
    }
  }
  return false;
}

export function temSegredo(valor) {
  const pendentes = [[valor, null]];
  const vistos = new WeakMap();
  while (pendentes.length > 0) {
    const [atual, tipo] = pendentes.pop();
    if (typeof atual === 'string') {
      if ((tipo && segredoNoCampo(tipo, atual)) || segredoNoTexto(atual)) return true;
    } else if (typeof atual === 'number' && tipo === 'credencial') {
      return true;
    } else if (atual && typeof atual === 'object') {
      const contextos = vistos.get(atual) ?? new Set();
      if (contextos.has(tipo)) continue;
      contextos.add(tipo);
      vistos.set(atual, contextos);
      const campos = Object.getOwnPropertyDescriptors(atual);
      // Cookies exportados podem vir numa lista ou como um único registro.
      const cookie = tipo === 'cookie' || (typeof campos.name?.value === 'string' &&
        (COOKIE_DE_SESSAO.test(campos.name.value) || (campos.domain && campos.path)));
      for (const [chave, descritor] of Object.entries(campos)) {
        if (cookie && chave === 'value' && typeof descritor.value === 'string' && literal(descritor.value)) return true;
        if (!descritor.enumerable || !Object.hasOwn(descritor, 'value')) continue;
        if (segredoNoTexto(chave)) return true;
        pendentes.push([descritor.value, Array.isArray(atual) ? tipo : tipoDoCampo(chave)]);
      }
    }
  }
  return false;
}

export function exigirSemSegredos(valor) {
  if (temSegredo(valor)) {
    throw new Error('Possível credencial explícita nos dados. / Possible explicit credential in the data.');
  }
}
