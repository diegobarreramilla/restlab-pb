import { isCredentialHeaderName } from '../security-probes';
import { isSensitiveName, looksLikeLiteralSecret, maskCredentialsInText } from '../secrets';

/**
 * What a documentation page may carry. It is made to be shared, so it leaves out what only the author's
 * machine needs (proxy, certificates, settings), and scripts unless asked for. A credential written by hand
 * becomes a variable, `{{token}}`: the reader sees what goes there and can fill it in, never the value.
 */

type Loose = any;

const HIDDEN = '<hidden>';
const CREDENTIAL_AUTH_FIELDS = new Set([
  'token', 'password', 'secretAccessKey', 'sessionToken', 'consumerSecret', 'accessTokenSecret',
  'accessToken', 'refreshToken', 'clientSecret', 'privateKey'
]);
const AUTH_SCHEME = /^(Bearer|Basic|Token|ApiKey|Digest)\s+(.+)$/i;

export const variableNameFor = (field: string): string =>
  field.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'secret';

// The page may show what goes through a proxy too, which the security probes leave aside
const isSensitiveHeader = (name: string): boolean => isCredentialHeaderName(name) || /^proxy-authorization$/i.test(name);

const reference = (field: string): string => `{{${variableNameFor(field)}}}`;

class Cleaner {
  hidden = 0;

  text(value: string, mask = HIDDEN): string {
    const { text, count } = maskCredentialsInText(value, mask);
    this.hidden += count;
    return text;
  }

  credential(name: string, value: Loose): Loose {
    if (typeof value !== 'string') return value;
    const [, scheme, rest] = AUTH_SCHEME.exec(value) ?? [];
    if (!looksLikeLiteralSecret(rest ?? value)) return value;
    this.hidden += 1;
    return scheme ? `${scheme} ${reference(/^authorization$/i.test(name) ? 'token' : name)}` : reference(name);
  }

  namedValue(entry: Loose, sensitive: boolean): Loose {
    if (!entry || typeof entry !== 'object') return entry;
    const clean = this.descriptions(entry);
    if (typeof entry.value !== 'string') return clean;
    return { ...clean, value: sensitive ? this.credential(String(entry.name ?? ''), entry.value) : this.text(entry.value, reference(String(entry.name ?? ''))) };
  }

  descriptions(entry: Loose): Loose {
    return typeof entry.description === 'string' ? { ...entry, description: this.text(entry.description) } : entry;
  }

  list(entries: Loose, isSensitive: (name: string) => boolean): Loose {
    return Array.isArray(entries) ? entries.map((entry) => this.namedValue(entry, isSensitive(String(entry?.name ?? '')))) : entries;
  }

  answerHeaders(entries: Loose): Loose {
    if (!Array.isArray(entries)) return entries;
    return entries.map((entry) => {
      if (!isSensitiveHeader(String(entry?.name ?? '')) || !looksLikeLiteralSecret(entry.value)) return this.namedValue(entry, false);
      this.hidden += 1;
      return { ...this.descriptions(entry), value: HIDDEN };
    });
  }

  /** `?api_key=abc` in an address, and `"password": "abc"` in a JSON text, keep their name and lose the value */
  url(value: Loose): Loose {
    if (typeof value !== 'string') return value;
    const withoutParams = value.replace(/([?&])([^=&#]+)=([^&#]*)/g, (all, separator, name, content) =>
      isSensitiveName(name) ? `${separator}${name}=${this.credential(name, content)}` : all
    );
    return this.text(withoutParams);
  }

  json(value: Loose, isAnswer = false): Loose {
    if (typeof value !== 'string') return value;
    const withoutFields = value.replace(/"([^"\\\n]{1,80})"(\s*:\s*)"((?:[^"\\]|\\.)*)"/g, (all, name, colon, content) => {
      if (!isSensitiveName(name) || !looksLikeLiteralSecret(content)) return all;
      this.hidden += 1;
      return `"${name}"${colon}"${isAnswer ? HIDDEN : reference(name)}"`;
    });
    return this.text(withoutFields);
  }

  body(body: Loose, isAnswer = false): Loose {
    if (!body || typeof body !== 'object') return body;
    if (typeof body.query === 'string' || typeof body.variables === 'string') {
      return { ...body, query: this.text(body.query ?? ''), variables: this.json(body.variables ?? '') };
    }
    if (Array.isArray(body.data)) return { ...body, data: this.list(body.data, isSensitiveName) };
    if (typeof body.data === 'string') return { ...body, data: this.json(body.data, isAnswer) };
    return body;
  }

  auth(auth: Loose, parentKey = ''): Loose {
    if (!auth || typeof auth !== 'object') return auth;
    if (Array.isArray(auth)) return auth.map((entry) => this.auth(entry));
    return Object.fromEntries(Object.entries(auth).map(([key, value]) => {
      if (typeof value !== 'string') return [key, this.auth(value, key)];
      const isCredential = CREDENTIAL_AUTH_FIELDS.has(key)
        || (auth.type === 'apikey' && key === 'value')
        || (parentKey === 'privateKey' && key === 'value');
      const field = auth.type === 'apikey' && key === 'value' ? 'api_key' : parentKey === 'privateKey' ? parentKey : key;
      if (!isCredential) return [key, this.text(value)];
      const cleaned = this.credential(field, value);
      return [key, cleaned === value ? this.text(value) : cleaned];
    }));
  }

  variables(entries: Loose): Loose {
    if (!Array.isArray(entries)) return entries;
    return entries.map((entry) => {
      const raw = entry?.value && typeof entry.value === 'object' ? entry.value.data : entry?.value;
      if (typeof raw !== 'string' || !raw || entry.secret) return entry;
      const isCredential = (isSensitiveName(String(entry.name ?? '')) && looksLikeLiteralSecret(raw))
        || maskCredentialsInText(raw, '').count > 0;
      if (!isCredential) return this.descriptions(entry);
      this.hidden += 1;
      const { value, ...rest } = this.descriptions(entry);
      return { ...rest, secret: true };
    });
  }
}

const docsText = (docs: Loose): string | undefined => (typeof docs === 'string' ? docs : docs?.content) || undefined;

const withDocs = (cleaner: Cleaner, docs: Loose): Loose => {
  const text = docsText(docs);
  return text ? { docs: cleaner.text(text) } : {};
};

const cleanDefaults = (cleaner: Cleaner, request: Loose, includeScripts: boolean): Loose => {
  if (!request) return {};
  const kept = {
    ...(request.headers ? { headers: cleaner.list(request.headers, isSensitiveHeader) } : {}),
    ...(request.auth ? { auth: cleaner.auth(request.auth) } : {}),
    ...(request.variables ? { variables: cleaner.variables(request.variables) } : {}),
    ...(includeScripts && request.scripts ? { scripts: cleanScripts(cleaner, request.scripts) } : {})
  };
  return Object.keys(kept).length ? { request: kept } : {};
};

const cleanScripts = (cleaner: Cleaner, scripts: Loose): Loose =>
  Array.isArray(scripts) ? scripts.map((script) => (typeof script?.code === 'string' ? { ...script, code: cleaner.text(script.code) } : script)) : scripts;

const cleanDetails = (cleaner: Cleaner, details: Loose): Loose => ({
  ...details,
  url: cleaner.url(details.url),
  ...(details.headers ? { headers: cleaner.list(details.headers, isSensitiveHeader) } : {}),
  ...(details.metadata ? { metadata: cleaner.list(details.metadata, isSensitiveHeader) } : {}),
  ...(details.params ? { params: cleaner.list(details.params, isSensitiveName) } : {}),
  ...(details.body ? { body: cleaner.body(details.body) } : {}),
  ...(details.auth ? { auth: cleaner.auth(details.auth) } : {}),
  ...(details.message ? { message: cleanMessage(cleaner, details.message) } : {})
});

const cleanMessage = (cleaner: Cleaner, message: Loose): Loose => {
  if (typeof message === 'string') return cleaner.json(message);
  if (Array.isArray(message)) return message.map((entry) => ({ ...entry, message: cleanMessage(cleaner, entry.message) }));
  return typeof message?.data === 'string' ? { ...message, data: cleaner.json(message.data) } : message;
};

const cleanExample = (cleaner: Cleaner, example: Loose): Loose => ({
  ...cleaner.descriptions(example),
  ...(example.request ? { request: cleanDetails(cleaner, example.request) } : {}),
  ...(example.response
    ? {
        response: {
          ...example.response,
          ...(example.response.headers ? { headers: cleaner.answerHeaders(example.response.headers) } : {}),
          ...(example.response.body ? { body: cleaner.body(example.response.body, true) } : {})
        }
      }
    : {})
});

const PROTOCOLS = ['http', 'graphql', 'grpc', 'websocket'] as const;

const cleanItem = (cleaner: Cleaner, item: Loose, includeScripts: boolean): Loose => {
  if (Array.isArray(item.items) || item.info?.type === 'folder') {
    return {
      info: item.info,
      ...cleanDefaults(cleaner, item.request, includeScripts),
      ...withDocs(cleaner, item.docs),
      items: cleanItems(cleaner, item.items, includeScripts)
    };
  }
  const protocol = PROTOCOLS.find((name) => item[name]);
  if (!protocol) return null;
  const runtime = {
    ...(item.runtime?.variables ? { variables: cleaner.variables(item.runtime.variables) } : {}),
    ...(includeScripts && item.runtime?.scripts ? { scripts: cleanScripts(cleaner, item.runtime.scripts) } : {})
  };
  return {
    info: item.info,
    [protocol]: cleanDetails(cleaner, item[protocol]),
    ...(Object.keys(runtime).length ? { runtime } : {}),
    ...withDocs(cleaner, item.docs),
    ...(item.examples?.length ? { examples: item.examples.map((example: Loose) => cleanExample(cleaner, example)) } : {})
  };
};

const cleanItems = (cleaner: Cleaner, items: Loose, includeScripts: boolean): Loose[] =>
  (items ?? []).map((item: Loose) => cleanItem(cleaner, item, includeScripts)).filter(Boolean);

export interface PrepareOptions {
  includeScripts?: boolean;
  /** Variables of the workspace's environment, below the ones of the collection */
  globalVariables?: Loose[];
}

export const prepareForSharing = (openCollection: Loose, options: PrepareOptions = {}): { openCollection: Loose; hiddenSecrets: number } => {
  const cleaner = new Cleaner();
  const includeScripts = Boolean(options.includeScripts);
  const environments = openCollection.config?.environments?.map((environment: Loose) => ({
    ...environment,
    variables: cleaner.variables(environment.variables)
  }));
  const globalVariables = options.globalVariables?.length ? cleaner.variables(options.globalVariables) : undefined;

  const prepared = {
    opencollection: openCollection.opencollection,
    info: openCollection.info,
    ...(environments?.length ? { config: { environments } } : {}),
    ...cleanDefaults(cleaner, openCollection.request, includeScripts),
    ...withDocs(cleaner, openCollection.docs),
    items: cleanItems(cleaner, openCollection.items, includeScripts),
    bundled: true,
    ...(globalVariables ? { extensions: { routejay: { globalVariables } } } : {})
  };
  return { openCollection: prepared, hiddenSecrets: cleaner.hidden };
};
