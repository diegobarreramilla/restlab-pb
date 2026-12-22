/**
 * What the security probes (roadmap 16.2) treat as a credential and as a change of data. The app builds and
 * saves the probes and the main process sends them; both read these, so they cannot disagree.
 */

const CREDENTIAL_HEADERS = new Set(['authorization', 'cookie', 'x-api-key', 'api-key', 'x-auth-token', 'x-access-token', 'x-csrf-token', 'x-xsrf-token']);

// Proxy-Authorization authenticates to the proxy, not to the server.
const NOT_CREDENTIAL_HEADERS = new Set(['proxy-authorization']);

// A word of a name, once camelCase is split: `accessToken`, `X-Session-Token`, `api_key`, `?key=`.
const CREDENTIAL_WORD = /(?:^|[^a-z])(?:token|tokens|auth|authorization|session|sessionid|sid|cookie|apikey|api[-_]key|key|secret|password|passwd|pwd|credential|credentials|signature|sig|jwt|bearer)(?:[^a-z]|$)/;

// Only these read without changing anything; any other method, custom ones included, may change data.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const words = (name: string): string => name.trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

/** A header, query parameter or variable name that looks like it carries a credential. */
export const looksLikeCredentialName = (name: unknown): boolean => typeof name === 'string' && CREDENTIAL_WORD.test(words(name));

export const isCredentialHeaderName = (name: unknown): boolean => {
  if (typeof name !== 'string') return false;
  const lowerCase = name.trim().toLowerCase();
  if (NOT_CREDENTIAL_HEADERS.has(lowerCase)) return false;
  return CREDENTIAL_HEADERS.has(lowerCase) || looksLikeCredentialName(name);
};

export const isDataChangingMethod = (method: unknown): boolean => !SAFE_METHODS.has(String(method || 'GET').trim().toUpperCase());
