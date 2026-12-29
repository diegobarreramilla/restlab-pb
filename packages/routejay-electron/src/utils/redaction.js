/**
 * What counts as a secret, and how it is hidden before text leaves Routejay: header, parameter and
 * variable names, credential-shaped values, URLs, JSON bodies, free text and code. The AI features and
 * «Copy for agent» both go through it, so a value hidden in one is hidden in the other.
 */

// --- Sensitive header / param / variable names ---------------------------

const SENSITIVE_HEADER_PATTERNS = [
  /^authorization$/i,
  /^proxy-authorization$/i,
  /^cookie$/i,
  /^set-cookie$/i,
  /^x-api-key$/i,
  /^x-auth-token$/i,
  /^x-access-token$/i,
  /^x-csrf-token$/i,
  /api[_-]?key/i,
  // Catches refresh_token, id_token, csrfToken, plain TOKEN, etc. on top of
  // the specific access/auth-token forms above.
  /token/i,
  /access[_-]?token/i,
  /auth[_-]?token/i,
  /secret/i,
  /password/i,
  /passwd/i,
  /(^|[-_])pwd($|[-_])/i,
  // Whole-word `auth` (X-Auth, auth_header) without catching `author` or `authority`.
  /(^|[-_])auth($|[-_])/i,
  /jwt/i,
  /session/i,
  /signature/i,
  /credential/i,
  /private[_-]?key/i,
  /bearer/i
];

const REDACTED_VALUE = '<redacted>';
const REDACTED_TRUNCATED = '<truncated>';

const isSensitiveName = (name) => {
  if (!name) return false;
  return SENSITIVE_HEADER_PATTERNS.some((re) => re.test(name));
};

const maskValue = (name, value) => (isSensitiveName(name) ? REDACTED_VALUE : value);

const normalizeList = (list) =>
  Array.isArray(list)
    ? list.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
    : [];

const buildRedactionPolicy = (security) => {
  const redactHeaders = security?.redactHeaders !== false;
  const redactBody = security?.redactBody !== false;
  const redactVariables = security?.redactVariables !== false;
  const redactResponse = security?.redactResponse !== false;
  const customHeaderSet = new Set(normalizeList(security?.customRedactedHeaders));
  const customVarSet = new Set(normalizeList(security?.customRedactedVariables));

  return {
    redactHeaders,
    redactBody,
    redactVariables,
    redactResponse,
    isSensitiveHeader: (name) => {
      if (!name) return false;
      if (customHeaderSet.has(String(name).toLowerCase())) return true;
      return isSensitiveName(name);
    },
    // Body checks reuse the header list — custom entries are matched exactly,
    // so a user who adds `password` here also catches JSON keys named the same.
    isSensitiveKey: (name) => {
      if (!name) return false;
      if (customHeaderSet.has(String(name).toLowerCase())) return true;
      return isSensitiveName(name);
    },
    // Explicit custom entries always redact — the toggle only gates
    // pattern-based matches, since the user opted into the specific names.
    isCustomVariable: (name) => Boolean(name) && customVarSet.has(String(name).toLowerCase()),
    matchesVariablePattern: (name) => Boolean(name) && isSensitiveName(name)
  };
};

const DEFAULT_POLICY = buildRedactionPolicy(null);

// --- Secrets that the name-based rules cannot see -------------------------

// Credentials have recognizable shapes even under an ordinary name (a JWT in a `data` field, a key
// pasted into a note). The patterns are prefix-anchored to keep false positives low.
const SECRET_VALUE_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,
  /\bAIza[0-9A-Za-z_-]{35}/g
];

// Capitalized and digit-bearing on purpose, so prose such as "Basic authentication" is left alone.
const AUTH_SCHEME_PATTERN = /\b(Bearer|Basic)(\s+)((?=[A-Za-z0-9._~+/=-]*[0-9+/=._~-])[A-Za-z0-9._~+/=-]{12,})/g;

// `replacement` turns each hidden value into the text that stands in for it. One-way redaction uses
// the same placeholder for everything; a code redactor hands out numbered placeholders it can undo.
const fixedPlaceholder = () => REDACTED_VALUE;

const scrubSecretValues = (text, replacement = fixedPlaceholder) => {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const pattern of SECRET_VALUE_PATTERNS) {
    out = out.replace(pattern, (match) => replacement(match));
  }
  return out.replace(AUTH_SCHEME_PATTERN, (match, scheme, space, token) => `${scheme}${space}${replacement(token)}`);
};

const SENSITIVE_WORD = '(?:password|passwd|pwd|secret|token|api[_-]?key|authorization|credential|private[_-]?key|signature|session|jwt|bearer)';
const KEY_VALUE_PATTERN = new RegExp(`(\\b[\\w.-]*${SENSITIVE_WORD}[\\w.-]*["']?\\s*[:=]\\s*["']?)([^\\s"'&,;<>]+)`, 'gi');
const XML_ELEMENT_PATTERN = new RegExp(`(<([\\w:.-]*${SENSITIVE_WORD}[\\w:.-]*)(?:\\s[^>]*)?>)([^<]+)(</\\2>)`, 'gi');

const isVariableReference = (value) => String(value).trim().startsWith('{{');

// Free-form text (text, XML, SPARQL, GraphQL queries) has no structure to read key names from, so
// mask credential-shaped values and the values that follow a sensitive word.
const redactFreeText = (text, policy) => {
  if (!policy.redactBody || typeof text !== 'string' || !text) return text;

  return scrubSecretValues(text)
    .replace(XML_ELEMENT_PATTERN, (match, open, _tag, content, close) =>
      (isVariableReference(content) ? match : `${open}${REDACTED_VALUE}${close}`))
    .replace(KEY_VALUE_PATTERN, (match, prefix, value) =>
      (isVariableReference(value) || value === REDACTED_VALUE ? match : `${prefix}${REDACTED_VALUE}`));
};

// A quoted literal assigned to a sensitive-looking name: `apiKey = 'abc'`, `"password": "hunter2"`.
// Code that only reads a value (`const token = await getToken()`) has no literal and stays as it is.
const CODE_LITERAL_PATTERN = new RegExp(`(\\b[\\w.$-]*${SENSITIVE_WORD}[\\w.$-]*["']?\\s*[:=]\\s*)(["'\`])([^"'\`\\n]{4,}?)\\2`, 'gi');

const isPlaceholder = (value) => /^<redacted(?::\d+)?>$/.test(value);

// Scripts, tests, docs and app code go to the model as context, and users paste credentials into
// them too. Mask credential-shaped values and string literals assigned to sensitive names, and
// leave the rest of the code intact so the model can still work with it.
const redactCode = (text, policy, replacement = fixedPlaceholder) => {
  if (!policy.redactBody || typeof text !== 'string' || !text) return text;

  return scrubSecretValues(text, replacement)
    .replace(CODE_LITERAL_PATTERN, (match, prefix, quote, value) =>
      (isVariableReference(value) || isPlaceholder(value) ? match : `${prefix}${quote}${replacement(value)}${quote}`));
};

// One-way: for text the model only reads and never writes back (autocomplete context, for one).
const redactCodeContent = (text, security = null) => redactCode(text, buildRedactionPolicy(security));

const REDACTED_TOKEN_PATTERN = /<redacted:\d+>/g;

// The assistant rewrites whole files, so a plain `<redacted>` in its input would come back in its
// output and overwrite the user's real value on Apply. A redactor numbers each hidden value
// (`<redacted:1>`, `<redacted:2>`) and restores the originals in whatever the model writes.
// Use one redactor per request, so the same value always gets the same number.
const createCodeRedactor = (security = null) => {
  const policy = buildRedactionPolicy(security);
  const tokenByValue = new Map();
  const valueByToken = new Map();

  const tokenFor = (value) => {
    if (!tokenByValue.has(value)) {
      const token = `<redacted:${tokenByValue.size + 1}>`;
      tokenByValue.set(value, token);
      valueByToken.set(token, value);
    }
    return tokenByValue.get(value);
  };

  return {
    redact: (text) => redactCode(text, policy, tokenFor),
    restore: (text) => (typeof text === 'string'
      ? text.replace(REDACTED_TOKEN_PATTERN, (token) => valueByToken.get(token) ?? token)
      : text),
    hiddenCount: () => tokenByValue.size
  };
};

// The URL carries credentials that the separate parameter lists never see: the query string and
// user:password@host. `{{variable}}` references stay, because they point at a secret without holding it.
const redactUrl = (url, policy) => {
  if (!policy.redactHeaders || typeof url !== 'string' || !url) return url;

  const withoutPassword = url.replace(/^([a-z][a-z0-9+.-]*:\/\/[^/?#@\s:]+:)[^/?#@\s]*@/i, `$1${REDACTED_VALUE}@`);

  const hashIndex = withoutPassword.indexOf('#');
  const beforeHash = hashIndex === -1 ? withoutPassword : withoutPassword.slice(0, hashIndex);
  const hash = hashIndex === -1 ? '' : withoutPassword.slice(hashIndex);

  const queryIndex = beforeHash.indexOf('?');
  const base = queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : beforeHash.slice(queryIndex + 1);

  const maskQueryPair = (pair) => {
    const equalsIndex = pair.indexOf('=');
    if (equalsIndex === -1) return scrubSecretValues(pair);
    const name = pair.slice(0, equalsIndex);
    const value = pair.slice(equalsIndex + 1);
    if (policy.isSensitiveHeader(name) && !isVariableReference(value)) return `${name}=${REDACTED_VALUE}`;
    return `${name}=${scrubSecretValues(value)}`;
  };

  const maskedQuery = queryIndex === -1 ? '' : `?${query.split('&').map(maskQueryPair).join('&')}`;
  return `${scrubSecretValues(base)}${maskedQuery}${scrubSecretValues(hash)}`;
};

/**
 * Walk a JSON-shaped value and replace primitive values whose KEY is sensitive
 * (`password`, `*_token`, `secret`, etc.) with `<redacted>`. Keeps the shape
 * intact so the model can still see the body's structure and field names.
 *
 * Differs from `redactResponseValues` (which replaces ALL primitives with
 * type placeholders): we DO want the model to see non-sensitive request body
 * values so it can write code that references them correctly.
 */
const redactJsonBodyValues = (data, policy, depth = 0, maxDepth = 8) => {
  if (data === null || data === undefined) return data;
  if (depth >= maxDepth) return REDACTED_TRUNCATED;
  if (Array.isArray(data)) return data.map((item) => redactJsonBodyValues(item, policy, depth + 1, maxDepth));
  if (typeof data === 'object') {
    const out = {};
    for (const key of Object.keys(data)) {
      if (policy.isSensitiveKey(key)) {
        out[key] = REDACTED_VALUE;
      } else {
        out[key] = redactJsonBodyValues(data[key], policy, depth + 1, maxDepth);
      }
    }
    return out;
  }
  return typeof data === 'string' ? scrubSecretValues(data) : data;
};

const redactJsonBodyString = (raw, policy = DEFAULT_POLICY) => {
  if (typeof raw !== 'string' || !raw.trim()) return raw || '';
  if (!policy.redactBody) return raw;
  try {
    const parsed = JSON.parse(raw);
    return JSON.stringify(redactJsonBodyValues(parsed, policy), null, 2);
  } catch {
    // Not parseable JSON, so treat it as free text.
    return redactFreeText(raw, policy);
  }
};

module.exports = {
  SENSITIVE_HEADER_PATTERNS,
  REDACTED_VALUE,
  REDACTED_TRUNCATED,
  DEFAULT_POLICY,
  isSensitiveName,
  maskValue,
  buildRedactionPolicy,
  scrubSecretValues,
  isVariableReference,
  redactFreeText,
  redactCodeContent,
  createCodeRedactor,
  redactUrl,
  redactJsonBodyValues,
  redactJsonBodyString
};
