import { isCredentialHeaderName, looksLikeCredentialName, maskCredentialsInText } from '@usebruno/common';

// Fields whose name gives away a one-time code or a card, on top of the names every credential shares.
const PERSONAL_CODE = /^(otp|totp|pin|cvv|cvc|mfa|passcode|card_?number|credit_?card|code_verifier|assertion|saml_?response|authorization_?code)$/i;
// These carry a credential in some APIs and plain data in most, so the value decides.
const AMBIGUOUS_NAME = /^(key|auth|code|state|nonce)$/i;
// Names that contain a credential's word and hold something else.
const NOT_A_CREDENTIAL = /(type|url|uri|endpoint|expiry|expires(_?(in|at))?|ttl|name|count|length|max_?tokens|total_?tokens)$/i;

const REFERENCE = /^\s*\{\{[^{}]+\}\}\s*$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A long random string with no words in it: a token in all likelihood, whatever the field is called. */
export const looksOpaque = (value, minLength = 40) =>
  value.length >= minLength
  && !UUID.test(value)
  && /^[A-Za-z0-9_\-+/=.~%|:]+$/.test(value)
  && /[a-zA-Z]/.test(value)
  && /\d/.test(value)
  && !value.includes('://');

const hasCredentialShape = (value) => maskCredentialsInText(value, '').count > 0;

const isCredentialField = (name, value) => {
  const text = String(value);
  if (!text.trim() || REFERENCE.test(text)) return false;
  if (name) {
    if (AMBIGUOUS_NAME.test(name)) return looksOpaque(text, 16);
    if (PERSONAL_CODE.test(name)) return true;
    if (looksLikeCredentialName(name) && !NOT_A_CREDENTIAL.test(name)) return true;
  }
  return looksOpaque(text);
};

const variableNameFrom = (name) => String(name || '').replace(/\[\]$/, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'secret';

/**
 * Replaces the credentials of one import with variables and forgets their values. A recording holds the session
 * of whoever made it, so only the NAMES come out of here. A host never shares a variable with another one: the
 * token of the first must not be sent to the second.
 */
export class SecretVault {
  constructor() {
    this.names = new Map();
    this.takenNames = new Set();
    this.values = new Map();
  }

  /** Keeps a name out of the vault's reach, such as the variable of a server's address. */
  reserve(name) {
    this.takenNames.add(name.toLowerCase());
  }

  variable(name, value, host) {
    const base = variableNameFrom(name);
    const key = `${host}|${base.toLowerCase()}`;
    let variable = this.names.get(key);
    if (!variable) {
      variable = base;
      if (this.takenNames.has(variable.toLowerCase())) variable = `${base}_${variableNameFrom(host)}`;
      const wanted = variable;
      for (let counter = 2; this.takenNames.has(variable.toLowerCase()); counter++) variable = `${wanted}_${counter}`;
      this.takenNames.add(variable.toLowerCase());
      this.names.set(key, variable);
    }
    const reference = `{{${variable}}}`;
    // Short values would match by chance elsewhere
    if (typeof value === 'string' && value.length >= 8 && !this.values.has(value)) this.values.set(value, () => reference);
    return reference;
  }

  /** A cookie travels inside one `Cookie` variable, and gets its own only if it also shows up somewhere else. */
  cookie(name, value, host) {
    if (looksOpaque(value, 16) && !this.values.has(value)) this.values.set(value, () => this.variable(name, undefined, host));
  }

  get variableNames() {
    return [...this.names.values()];
  }

  /** Replaces what has the shape of a credential inside a longer text. */
  text(value, host) {
    if (!value || !hasCredentialShape(value)) return value;
    return maskCredentialsInText(value, this.variable('secret', undefined, host)).text;
  }

  /** The value of a named field: a parameter, a form field, a JSON string. */
  field(name, value, host) {
    if (typeof value !== 'string' || !value) return value;
    return isCredentialField(name, value) ? this.variable(name, value, host) : this.text(value, host);
  }

  header(name, value, host) {
    if (typeof value !== 'string' || !value) return value;
    return isCredentialHeaderName(name) && !NOT_A_CREDENTIAL.test(name) ? this.variable(name, value, host) : this.field(name, value, host);
  }

  /**
   * Works on the text, not on the parsed value: writing it back would change numbers that JavaScript cannot hold,
   * and a body that is not quite JSON would lose its protection.
   */
  json(text, host) {
    let key = '';
    return text.replace(/"((?:[^"\\]|\\.)*)"(?:(\s*:\s*)(-?\d[\d.eE+-]*)?)?/g, (whole, raw, colon, number) => {
      let value;
      try {
        value = JSON.parse(`"${raw}"`);
      } catch (error) {
        value = raw;
      }
      if (colon) {
        key = value;
        const isCode = number !== undefined && (PERSONAL_CODE.test(key) || (looksLikeCredentialName(key) && /password|passwd|pwd|secret/i.test(key)));
        return isCode ? `"${raw}"${colon}${this.variable(key, number, host)}` : whole;
      }
      // JSON written inside a string, as many APIs do with their variables
      const nested = /^\s*[{[]/.test(value) ? this.json(value, host) : this.field(key, value, host);
      return nested === value ? whole : JSON.stringify(nested);
    });
  }

  xml(text, host) {
    const withoutElements = text.replace(/(<(?:[\w.-]+:)?([\w.-]+)(?:\s[^<>]*)?>)([^<>]+)(?=<\/)/g, (whole, open, name, value) => {
      const replaced = this.field(name, value, host);
      return replaced === value ? whole : `${open}${replaced}`;
    });
    const withoutAttributes = withoutElements.replace(/(?<![\w.-])([\w.-]+)=("|')([^"'<>]+)\2/g, (whole, name, quote, value) => {
      const replaced = this.field(name, value, host);
      return replaced === value ? whole : `${name}=${quote}${replaced}${quote}`;
    });
    return this.text(withoutAttributes, host);
  }

  /** Values written inside a GraphQL query: `login(password: "...")`. */
  graphql(text, host) {
    return this.text(text.replace(/(\w+)(\s*:\s*)"((?:[^"\\]|\\.)*)"/g, (whole, name, separator, value) => {
      const replaced = this.field(name, value, host);
      return replaced === value ? whole : `${name}${separator}"${replaced}"`;
    }), host);
  }

  /** Free text can still hold `name=value` and `"name": "value"` pairs. */
  plain(text, host) {
    const withoutPairs = this.json(text, host).replace(/(?<![\w.-])([\w.-]+)=([^\s&;,"'<>]+)/g, (whole, name, value) => {
      const replaced = this.field(name, value, host);
      return replaced === value ? whole : `${name}=${replaced}`;
    });
    return this.text(withoutPairs, host);
  }

  /** The same token often travels in two places, and only one of them has a telling name. */
  sweep(node) {
    const known = [...this.values.entries()]
      .flatMap(([value, reference]) => [[value, reference], [encodeURIComponent(value), reference]])
      .sort(([a], [b]) => b.length - a.length);
    if (!known.length) return node;

    const sweepText = (text) => known.reduce((swept, [value, reference]) => (swept.includes(value) ? swept.split(value).join(reference()) : swept), text);
    const visit = (value) => {
      if (typeof value === 'string') return sweepText(value);
      if (Array.isArray(value)) return value.map(visit);
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, visit(child)]));
      return value;
    };
    return visit(node);
  }
}
