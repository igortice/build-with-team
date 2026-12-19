const KNOWN_FORMAT = /(?<![\w-])(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{20,}|sk_(?:live|test)_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{24,}|AIza[A-Za-z0-9_-]{35}|(?:AKIA|ASIA)[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{12,})(?![\w-])/;
const PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[ \t]*\r?\n[ \t]*[A-Za-z0-9+/]{20,}/;

const FIELDS = /(?:^|_)(?:password|passwd|pwd|passphrase|senha(?:_de_teste)?|api_?key|private_?key|secret_?key|access_?key_?id|secret_?access_?key|client_?secret|chave_(?:de_api|privada)|(?:access|refresh|auth|session|bearer|id|api|oauth)_?token|token_d[ea]_(?:acesso|api)|oauth2_bearer)$/;
const SHORT_FIELDS = /^(?:tokens?|secrets?|segredos?|credentials?|credencia(?:l|is)|jwt)$/;
const CREDENTIAL_VARIABLE = /^(?:[A-Z][A-Z0-9]*_)+(?:TOKEN|SECRET|SEGREDO|PASS|SENHA)$/;

const VARIABLE_REFERENCE = /^(?:\$(?:[\w]+|\{[\w]+\}|env:[\w]+)|%[\w]+%|\$\{\{[^{}]+\}\}|\{\{[^{}]+\}\}|(?:process\.env|import\.meta\.env|os\.environ|var|secrets|env)(?:\.[\w]+|\[['"][\w]+['"]\])|(?:env|secret|vault|file):\S+|(?:os\.getenv|System\.getenv|Deno\.env\.get|env)\(['"][\w]+['"]\)|\$\((?:cat|printenv|op read|vault kv get)\s+[^)]+\))$/u;
const FILE_REFERENCE = /^(?:\.env(?:\.[\w.-]+)?|(?:\.{1,2}\/|\/run\/secrets\/|(?:db\/seeds|seeds|config|secrets|credentials)\/)[\w./-]+|db\/seeds|(?:[\w.-]+\/)*[\w.-]+\.(?:env|json|ya?ml|toml|md))$/i;
const MARKER = /^(?:<[^<>]+>|\[(?:redacted|masked|oculto|omitido)\]|[*•.…]+|\?+|x{3,}|null|undefined|true|false|none|nenhum[ao]?|obrigat[óo]ri[ao]|required|redacted|masked|ocult[ao]|omitid[ao]|changeme|placeholder|exemplo|example|dummy|change[-_]me|replace[-_]me|(?:your|seu|sua)[-_](?:password|senha|token|api[-_]?key|secret|segredo|chave)(?:[-_](?:here|aqui))?|(?:test|fake|example|mock|demo|sample)[-_](?:password|token|api[-_]key|secret))$/i;
const GUIDANCE = /^(?:use|leia|veja|consulte|obtenha|guarde|armazene|set|read|see|load|fetch|store|provided|definid[ao]|carregad[ao])\b.*\b(?:env|variable|vari[áa]vel|file|arquivo|vault|cofre|seeds|environment|ambiente)\b/i;

const MARKDOWN_REFERENCE = /^\[[^\]\r\n]+\]\([^\r\n)]+\)$/;
const URLS = /(?<![\w+.-])[a-z][a-z\d+.-]*:\/\/(?:\{\{[^{}\r\n]*\}\}|(?:process\.env|import\.meta\.env|os\.environ)\[['"][\w]+['"]\]|[^\s<>"'\x60])+/gi;
const ASSIGNMENT = /(?<![\p{L}\p{N}_/-])["'\x60*]{0,3}(?<campo>chave[ \t]+(?:de[ \t]+api|privada)|(?:token[ \t]+(?:de[ \t]+acesso|da[ \t]+api)|senha[ \t]+de[ \t]+teste|design[ \t]+token)|(?:api|access|auth|refresh|session|client|private|proxy)[ \t]+(?:key|token|secret|authorization)|[\p{L}_][\p{L}\p{N}_-]*)["'\x60*]{0,3}[ \t]*(?<separador>[:=|–—]|(?<=[ \t])(?:é|is)(?=[ \t]))(?:\*{1,2}(?=[ \t]))?[ \t]*/giu;
const OPTION = /(?<![\w-])--([\w-]+)(?:=|[ \t]+)(?=\S)/g;
const CURL_CREDENTIAL = /(?<!\S)(?<opcao>-[ub]|--(?:proxy-)?user)(?:=|[ \t]+|(?<=-[ub]))(?=\S)/gi;
const TEXT_VALUE = /^(?:"(?:\\[^\r\n]|[^"\\\r\n])*"|'[^'\r\n]*'|\x60[^\x60\r\n]*\x60|\$\{\{[^{}\r\n]*\}\}|\{\{[^{}\r\n]*\}\}|\$\([^\r\n)]*\)|\[[^\]\r\n]+\]\([^\r\n)]+\)|<[^<>\r\n]+>|(?:process\.env|import\.meta\.env|os\.environ)\[['"][\w]+['"]\]|(?:os\.getenv|System\.getenv|Deno\.env\.get|env)\(['"][\w]+['"]\)|[^\s"'\x60,;&|)]+)/u;
const AUTH_SCHEME = /^(?:basic|bearer|token)[ \t]+/i;
const VALUE_PATTERN = /[\p{L}\p{N}][\d_@=+!]|[\d_@=+!][\p{L}\p{N}]/u;
const SESSION_COOKIE = /(?:^|[._-])(?:sess(?:ion|ao)(?:[._-]?id)?|sid|auth|jwt|token)(?:$|[._-])/i;
const COOKIE_ATTRIBUTE = /^(?:domain|expires|max-age|path|priority|samesite)$/i;

function fieldType(displayName) {
  const normal = displayName.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s-]+/g, '_');
  if (/^(?:proxy_)?authorization$|^autorizacao$/.test(normal)) return 'autorizacao';
  if (/^(?:set_)?cookies?$/.test(normal)) return 'cookie';
  if (FIELDS.test(normal) || SHORT_FIELDS.test(normal) || CREDENTIAL_VARIABLE.test(displayName) || displayName === 'PGPASSWORD') return 'credencial';
  return null;
}

function missingFormat(fieldValue) {
  const isText = fieldValue.trim();
  const pair = /^(["'\x60]|\*{1,2})(.*)\1$/su.exec(isText);
  return pair ? pair[2].trim() : isText;
}

function literal(fieldValue) {
  const isText = missingFormat(fieldValue);
  return /[\p{L}\p{N}]/u.test(isText) && !MARKER.test(isText)
    && !VARIABLE_REFERENCE.test(isText) && !FILE_REFERENCE.test(isText)
    && !MARKDOWN_REFERENCE.test(isText) && !GUIDANCE.test(isText);
}

function cookieHasSecret(isText) {
  for (const part of missingFormat(isText).split(';')) {
    const pair = /^[ \t]*([\w.-]+)[ \t]*=[ \t]*(.*)$/.exec(part);
    if (!pair || COOKIE_ATTRIBUTE.test(pair[1])) continue;
    const fieldValue = TEXT_VALUE.exec(pair[2])?.[0] ?? '';
    const opaque = fieldValue.length >= 12 && /[A-Za-z]/.test(fieldValue) && /\d/.test(fieldValue);
    if ((SESSION_COOKIE.test(pair[1]) || opaque) && literal(fieldValue)) return true;
  }
  return false;
}

function fieldHasSecret(kind, fieldValue) {
  if (kind === 'credencial') return literal(fieldValue);
  if (kind === 'cookie') return cookieHasSecret(fieldValue);
  const isText = missingFormat(fieldValue);
  const scheme = AUTH_SCHEME.exec(isText);
  return Boolean(scheme && literal(isText.slice(scheme[0].length)));
}

function valueInText(kind, excerpt, separator, parameter = false) {
  if (kind === 'cookie') {
    const fieldValue = /^["'\x60]/.test(excerpt) ? TEXT_VALUE.exec(excerpt)?.[0] : /^[^\r\n]*/.exec(excerpt)[0];
    return Boolean(fieldValue && cookieHasSecret(fieldValue));
  }
  const scheme = kind === 'autorizacao' ? AUTH_SCHEME.exec(excerpt)?.[0] ?? '' : '';
  const start = excerpt.slice(scheme.length);
  const fieldValue = TEXT_VALUE.exec(start)?.[0];
  if (!fieldValue) return false;
  const delimited = /^["'\x60]/.test(fieldValue);
  if (separator !== '=' && !delimited && !VALUE_PATTERN.test(fieldValue)) {
    if (/^(?:\||é|is)$/i.test(separator)) return false;
    const rest = start.slice(fieldValue.length).replace(/^[ \t]+/, '');
    if (!/^(?:$|[\r\n#'"\x60),;|&\]}])/.test(rest)) return false;
  }
  return fieldHasSecret(kind, scheme + (parameter ? decode(fieldValue.replace(/\+/g, ' ')) : fieldValue));
}

function decode(isText) {
  try { return decodeURIComponent(isText); }
  catch { return isText; }
}

const URL_SIGNATURE = /^(?:sig|signature|x-(?:amz|goog)-signature)$/i;

function urlHasSecret(isText) {
  for (const [excerpt] of isText.matchAll(URLS)) {
    let url;
    try { url = new URL(excerpt.replace(/[),.;]+$/, '')); }
    catch { continue; }
    if (url.password && literal(decode(url.password))) return true;
    for (const [displayName, fieldValue] of url.searchParams) {
      if (URL_SIGNATURE.test(displayName) && literal(fieldValue)) return true;
      const kind = fieldType(displayName);
      if (kind && fieldHasSecret(kind, fieldValue)) return true;
    }
  }
  return false;
}

function textHasSecret(isText) {
  if (KNOWN_FORMAT.test(isText) || PRIVATE_KEY.test(isText) || urlHasSecret(isText)) return true;
  for (const finding of isText.matchAll(ASSIGNMENT)) {
    const { campo: field, separador: separator } = finding.groups;
    const kind = /[?&#]/.test(isText[finding.index - 1] ?? '') && URL_SIGNATURE.test(field) ? 'credencial' : fieldType(field);
    if (!kind) continue;
    const excerpt = isText.slice(finding.index + finding[0].length);
    const parameter = /[?&#]/.test(isText[finding.index - 1] ?? '');
    if (valueInText(kind, excerpt, separator, parameter)) return true;
  }
  for (const finding of isText.matchAll(OPTION)) {
    const kind = fieldType(finding[1]);
    if (kind && valueInText(kind, isText.slice(finding.index + finding[0].length), '=')) return true;
  }
  return curlHasSecret(isText);
}

function curlHasSecret(isText) {
  if (!/\bcurl\b/i.test(isText)) return false;
  for (const line of isText.replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
    if (!/\bcurl\b/i.test(line)) continue;
    for (const finding of line.matchAll(CURL_CREDENTIAL)) {
      const excerpt = line.slice(finding.index + finding[0].length);
      if (finding.groups.opcao === '-b') {
        if (valueInText('cookie', excerpt, '=')) return true;
        continue;
      }
      const userPassword = missingFormat(TEXT_VALUE.exec(excerpt)?.[0] ?? '');
      const colon = userPassword.indexOf(':');
      if (colon >= 0 && literal(userPassword.slice(colon + 1))) return true;
    }
  }
  return false;
}

export function containsSecret(fieldValue) {
  const pending = [[fieldValue, null]];
  const seen = new WeakMap();
  while (pending.length > 0) {
    const [currentValue, kind] = pending.pop();
    if (typeof currentValue === 'string') {
      if ((kind && fieldHasSecret(kind, currentValue)) || textHasSecret(currentValue)) return true;
    } else if (typeof currentValue === 'number' && kind === 'credencial') {
      return true;
    } else if (currentValue && typeof currentValue === 'object') {
      const contexts = seen.get(currentValue) ?? new Set();
      if (contexts.has(kind)) continue;
      contexts.add(kind);
      seen.set(currentValue, contexts);
      const fields = Object.getOwnPropertyDescriptors(currentValue);
      // Exported cookies can be a list or a single record.
      const cookie = kind === 'cookie' || (typeof fields.name?.value === 'string' &&
        (SESSION_COOKIE.test(fields.name.value) || (fields.domain && fields.path)));
      for (const [keyName, descriptor] of Object.entries(fields)) {
        if (cookie && keyName === 'value' && typeof descriptor.value === 'string' && literal(descriptor.value)) return true;
        if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) continue;
        if (textHasSecret(keyName)) return true;
        pending.push([descriptor.value, Array.isArray(currentValue) ? kind : fieldType(keyName)]);
      }
    }
  }
  return false;
}

export function assertNoSecrets(fieldValue) {
  if (containsSecret(fieldValue)) {
    throw new Error('Possível credencial explícita nos dados. / Possible explicit credential in the data.');
  }
}

// Keep existing imports working for callers of the original API.
export { containsSecret as temSegredo, assertNoSecrets as exigirSemSegredos };
