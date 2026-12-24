import { authOf, DocsModel, DocsPage, headersOf, interpolate, NamedValue, paramsOf, plainValue, Variables } from './model';

type Loose = any;

export type ReadyBody
  = | { kind: 'text'; text: string }
    | { kind: 'urlencoded'; fields: [string, string][] }
    | { kind: 'multipart'; fields: { name: string; value: string; isFile: boolean }[] }
    | { kind: 'file'; path: string };

export interface ReadyRequest {
  method: string;
  url: string;
  headers: [string, string][];
  basic?: { username: string; password: string };
  /** An authentication that needs a calculation or a login the page does not do */
  pending?: string;
  body?: ReadyBody;
}

/** What the reader changed on the page, by parameter name, plus the body */
export interface Edits {
  params?: Map<string, string>;
  body?: string;
}

const CONTENT_TYPES: Record<string, string> = {
  json: 'application/json',
  xml: 'application/xml',
  text: 'text/plain',
  sparql: 'application/sparql-query'
};

const encodeQuery = (text: string): string => encodeURIComponent(text).replace(/%7B%7B(.*?)%7D%7D/g, '{{$1}}');

const buildUrl = (address: string, params: NamedValue[], edits: Edits, fill: (text: string) => string): string => {
  const valueOf = (param: NamedValue) => edits.params?.get(param.name) ?? param.value;
  let [base] = address.split('#');
  const queryStart = base.indexOf('?');
  const written = queryStart >= 0 ? base.slice(queryStart + 1) : '';
  if (queryStart >= 0) base = base.slice(0, queryStart);

  params.filter((param) => param.type === 'path').forEach((param) => {
    const value = fill(valueOf(param));
    if (value) base = base.replace(new RegExp(`:${param.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[/?]|$)`), () => value);
  });

  // The app keeps the query both in the address and in the table, where the table also has what is not sent
  const query = params.filter((param) => param.type !== 'path');
  const isSent = (param: NamedValue) => !param.disabled || Boolean(edits.params?.get(param.name));
  const pairs = query.length
    ? query.filter(isSent).map((param) => `${encodeQuery(param.name)}=${encodeQuery(fill(valueOf(param)))}`)
    : written ? [fill(written)] : [];
  const url = fill(base);
  const complete = /^[a-z][a-z0-9+.-]*:\/\//i.test(url) || url.startsWith('{{') ? url : `http://${url}`;
  return pairs.length ? `${complete}?${pairs.join('&')}` : complete;
};

const readBody = (page: DocsPage, edits: Edits, fill: (text: string) => string): { body?: ReadyBody; contentType?: string } => {
  const body = page.node[page.protocol ?? 'http']?.body;
  if (page.protocol === 'graphql') {
    const written = edits.body ?? body?.variables ?? '';
    let variables: unknown;
    try {
      variables = written.trim() ? JSON.parse(fill(written)) : undefined;
    } catch {
      variables = fill(written);
    }
    return { body: { kind: 'text', text: JSON.stringify({ query: fill(body?.query ?? ''), variables }, null, 2) }, contentType: CONTENT_TYPES.json };
  }
  if (!body) return {};
  if (body.type === 'form-urlencoded') {
    const fields = (body.data ?? []).filter((field: Loose) => !field.disabled).map((field: Loose) => [fill(field.name), fill(plainValue(field.value))]);
    return { body: { kind: 'urlencoded', fields }, contentType: 'application/x-www-form-urlencoded' };
  }
  if (body.type === 'multipart-form') {
    const fields = (body.data ?? []).filter((field: Loose) => !field.disabled).map((field: Loose) => ({
      name: fill(field.name),
      value: fill(Array.isArray(field.value) ? field.value[0] ?? '' : plainValue(field.value)),
      isFile: field.type === 'file'
    }));
    return { body: { kind: 'multipart', fields } };
  }
  if (body.type === 'file') {
    const file = (body.data ?? []).find((entry: Loose) => entry.selected) ?? body.data?.[0];
    return file ? { body: { kind: 'file', path: fill(file.filePath) }, contentType: file.contentType || undefined } : {};
  }
  return { body: { kind: 'text', text: fill(edits.body ?? body.data ?? '') }, contentType: CONTENT_TYPES[body.type] };
};

/** The request as it would be sent with these variables: what the code snippets and the Send button share */
export const readyRequest = (model: DocsModel, page: DocsPage, variables: Variables, edits: Edits = {}): ReadyRequest => {
  const fill = (text: string) => interpolate(String(text ?? ''), variables);
  const headers: [string, string][] = headersOf(model, page).filter((header) => !header.disabled).map((header) => [fill(header.name), fill(header.value)]);
  const has = (name: string) => headers.some(([header]) => header.toLowerCase() === name);
  const ready: ReadyRequest = { method: page.method, url: buildUrl(page.url, paramsOf(page), edits, fill), headers };

  const { auth } = authOf(model, page);
  if (auth?.type === 'bearer' && !has('authorization')) headers.push(['Authorization', `Bearer ${fill(auth.token)}`]);
  else if (auth?.type === 'basic') ready.basic = { username: fill(auth.username), password: fill(auth.password) };
  else if (auth?.type === 'apikey' && auth.key) {
    if (auth.placement === 'query') ready.url += `${ready.url.includes('?') ? '&' : '?'}${encodeQuery(fill(auth.key))}=${encodeQuery(fill(auth.value))}`;
    else headers.push([fill(auth.key), fill(auth.value)]);
  } else if (auth?.type === 'oauth2' && !has('authorization')) headers.push(['Authorization', `Bearer ${fill('{{access_token}}')}`]);
  else if (auth?.type && auth.type !== 'bearer') ready.pending = auth.type;

  const { body, contentType } = readBody(page, edits, fill);
  if (body) ready.body = body;
  if (contentType && !has('content-type')) headers.push(['Content-Type', contentType]);
  return ready;
};
