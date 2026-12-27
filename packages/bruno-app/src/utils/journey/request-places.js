import { camel, idNameOf } from 'utils/value-origin';

const TOKEN_NAMES = ['accessToken', 'token', 'authToken', 'jwt'];
const SECRET_NAME = /pass|secret|token|key|auth|cookie|session/i;
// Strings (and whether they are the name of a field), variables and numbers, in the order they are written.
const JSON_TOKEN = /"((?:[^"\\]|\\.)*)"(\s*:)?|\{\{[^{}]*\}\}|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

const decoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const namesFor = (field) => (/^_?id$/i.test(field) || !field ? [] : [camel(field)]);

/** The address with its values replaced, and `queryValues`: what each one of the query is now, by `name=value`. */
const inUrl = (url, replace) => {
  const queryValues = new Map();
  const [, origin, address, query = '', hash = ''] = url.match(/^([a-z][a-z\d+.-]*:\/\/[^/?#]*)?([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/i) || [null, '', url];
  const segments = address.split('/');
  const path = segments.map((segment, index) => {
    // The first one is the host, or a variable with it.
    if (!index || !segment || segment.startsWith(':')) return segment;
    const field = segments[index - 1];
    const hint = index > 1 && /^[A-Za-z][\w-]*$/.test(field) ? idNameOf(field) : '';
    return replace({ id: `url:${index}`, where: 'url', field: hint ? field : '', names: hint ? [hint] : [], text: decoded(segment) }) ?? segment;
  }).join('/');
  const values = query.replace(/([?&])([^=&]+)=([^&]*)/g, (whole, sign, name, value, offset) => {
    const field = decoded(name);
    const next = replace({ id: `query:${offset}`, where: 'query', field, names: namesFor(field), text: decoded(value) });
    if (next === undefined) return whole;
    queryValues.set(`${field}=${decoded(value)}`, next);
    return `${sign}${name}=${next}`;
  });
  return { url: `${origin || ''}${path}${values}${hash}`, queryValues };
};

const inJson = (text, replace) => {
  let field = '';
  return text.replace(JSON_TOKEN, (whole, string, isField, offset) => {
    if (isField) {
      field = string;
      return whole;
    }
    if (whole.startsWith('{{') || string?.includes('\\')) return whole;
    const isNumber = string === undefined;
    const next = replace({ id: `body:${offset}`, where: 'body', field, names: namesFor(field), text: isNumber ? whole : string, isNumber });
    if (next === undefined) return whole;
    return isNumber ? next : `"${next}"`;
  });
};

const inFields = (fields, where, replace) => fields.map((one, index) => {
  if (one.enabled === false || typeof one.value !== 'string') return one;
  // `Bearer <token>`: the scheme stays.
  const [, scheme, text] = (where === 'header' && one.value.match(/^(Bearer |Token )(\S+)$/i)) || [null, '', one.value];
  const names = scheme || /^authorization$/i.test(one.name) ? TOKEN_NAMES : namesFor(one.name);
  const next = replace({ id: `${where}:${index}`, where, field: one.name, names, text });
  return next === undefined ? one : { ...one, value: `${scheme}${next}` };
});

const inBody = (body, replace) => {
  if (body?.mode === 'json' && body.json) return { ...body, json: inJson(body.json, replace) };
  if (body?.mode === 'graphql' && body.graphql?.variables) {
    return { ...body, graphql: { ...body.graphql, variables: inJson(body.graphql.variables, replace) } };
  }
  if (['formUrlEncoded', 'multipartForm'].includes(body?.mode)) return { ...body, [body.mode]: inFields(body[body.mode] || [], 'body', replace) };
  return body;
};

const AUTH_VALUES = { bearer: { key: 'token', names: TOKEN_NAMES }, apikey: { key: 'value', names: [] } };

const inAuth = (auth, replace) => {
  const { key, names } = AUTH_VALUES[auth?.mode] || {};
  const text = auth?.[auth.mode]?.[key];
  if (typeof text !== 'string') return auth;
  const next = replace({ id: 'auth', where: 'auth', field: '', names, text });
  return next === undefined ? auth : { ...auth, [auth.mode]: { ...auth[auth.mode], [key]: next } };
};

/**
 * The request with some of its fixed values replaced. `replace` gets each one, `{ id, where, field, names, text,
 * isNumber, isSecret }`, and answers the text that takes its place, or undefined to leave it. `names` are the variables
 * that would usually carry it. Bodies that are not JSON or a form are left as they are.
 */
export const replacePlaces = (request, replace) => {
  const visit = (place) => replace({ ...place, isSecret: place.where === 'auth' || SECRET_NAME.test(place.field) });
  const url = request.url || '';
  const next = inUrl(url, visit);
  const params = (request.params || []).map((param) => {
    if (param.enabled === false) return param;
    if (param.type !== 'path') {
      // The table of parameters repeats what the address says.
      const value = next.queryValues.get(`${param.name}=${decoded(param.value || '')}`);
      return value === undefined ? param : { ...param, value };
    }
    const before = url.split(`/:${param.name}`)[0].split('/').pop();
    const names = /^_?id$/i.test(param.name) ? [idNameOf(before)].filter(Boolean) : namesFor(param.name);
    const value = visit({ id: `param:${param.name}`, where: 'param', field: param.name, names, text: param.value || '' });
    return value === undefined ? param : { ...param, value };
  });
  return {
    ...request,
    url: next.url,
    params,
    headers: inFields(request.headers || [], 'header', visit),
    auth: inAuth(request.auth, visit),
    body: inBody(request.body, visit)
  };
};

/** Every fixed value a request sends. */
export const placesOf = (request) => {
  const places = [];
  replacePlaces(request, (place) => {
    places.push(place);
  });
  return places;
};
