/**
 * Compares what a saved request sends (its query, headers and body) with what the operation it calls asks for
 * in an OpenAPI or Swagger description: something required that is missing, a value of another type, a field
 * the description no longer has. Only what can be told for certain is reported: a value that comes from a
 * `{{variable}}`, a schema that allows several shapes or a body a script writes says nothing. Names and types
 * are reported, never values.
 */

type Loose = any;

export type ContractPlace = 'query' | 'header' | 'body';

export interface ContractChange {
  /** `missing`: required and not sent. `unknown`: sent and not described. `type`: sent with another type.
   * `body-type`: the body is in a format the operation does not take. */
  change: 'missing' | 'unknown' | 'type' | 'body-type';
  in: ContractPlace;
  /** `email`, `address.city`, `items[].price`; empty for the body as a whole. */
  name: string;
  expected?: string;
  actual?: string;
}

const MAX_DEPTH = 12;
const MAX_ARRAY_ITEMS = 20;
const MAX_BODY_LENGTH = 500000;

const isObject = (value: Loose): boolean => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const listOf = (value: Loose): Loose[] => (Array.isArray(value) ? value : []);
const enabled = (entries: Loose): Loose[] => listOf(entries).filter((entry) => entry && entry.enabled !== false && entry.name);
const hasVariable = (text: Loose) => typeof text === 'string' && text.includes('{{');

/** Follows `#/a/b` references inside the description. Null when one leads nowhere, out of the file or in circles. */
const resolve = (spec: Loose, node: Loose): Loose => {
  let current = node;
  for (let hops = 0; isObject(current) && typeof current.$ref === 'string'; hops++) {
    if (hops > 20 || !current.$ref.startsWith('#/')) return null;
    current = current.$ref.slice(2).split('/').reduce((at: Loose, key: string) => {
      const name = decodeURIComponent(key).replace(/~1/g, '/').replace(/~0/g, '~');
      return isObject(at) || Array.isArray(at) ? at[name] : undefined;
    }, spec);
  }
  return isObject(current) ? current : null;
};

interface Shape {
  types: Set<string> | null;
  properties: Record<string, Loose>;
  required: Set<string>;
  items: Loose;
  /** Fields outside `properties` are allowed on purpose, or cannot be told. */
  open: boolean;
}

const isNullSchema = (schema: Loose) => schema?.type === 'null' || (Array.isArray(schema?.enum) && schema.enum.length === 1 && schema.enum[0] === null);

/** One schema with its references and `allOf` put together, or null when it allows several shapes. */
const shapeOf = (spec: Loose, node: Loose, depth = 0): Shape | null => {
  const schema = depth > MAX_DEPTH ? null : resolve(spec, node);
  if (!schema || schema.not || schema.if) return null;

  let nullable = schema.nullable === true || schema['x-nullable'] === true;
  const parts: Loose[] = [...listOf(schema.allOf)];
  for (const choices of [schema.oneOf, schema.anyOf]) {
    if (!Array.isArray(choices)) continue;
    const real = choices.filter((choice) => !isNullSchema(resolve(spec, choice)));
    if (real.length !== 1) return null;
    if (real.length < choices.length) nullable = true;
    parts.push(real[0]);
  }

  const declared = listOf(typeof schema.type === 'string' ? [schema.type] : schema.type).map(String);
  const shape: Shape = {
    types: declared.length ? new Set(declared) : isObject(schema.properties) ? new Set(['object']) : null,
    properties: isObject(schema.properties) ? { ...schema.properties } : {},
    required: new Set(listOf(schema.required).map(String)),
    items: schema.items ?? null,
    open: Boolean(schema.additionalProperties) || isObject(schema.patternProperties) || Boolean(schema.discriminator)
  };
  for (const part of parts) {
    const other = shapeOf(spec, part, depth + 1);
    if (!other) return null;
    shape.types = shape.types || other.types;
    if (other.types?.has('null')) nullable = true;
    shape.properties = { ...other.properties, ...shape.properties };
    other.required.forEach((name) => shape.required.add(name));
    shape.items = shape.items ?? other.items;
    shape.open = shape.open || other.open;
  }
  if (nullable && shape.types) shape.types.add('null');
  // An object that names no field says nothing about which ones it takes.
  if (!Object.keys(shape.properties).length) shape.open = true;
  return shape;
};

const VARIABLE = '\u0000variable';

/** A JSON body as written in a request: with comments, and with `{{variables}}` where a value goes. */
const parseBody = (text: string): { value: Loose } | null => {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index, index + 2);
    if (text[index] === '"') {
      let end = index + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      out += text.slice(index, end + 1);
      index = end + 1;
    } else if (rest === '{{') {
      const end = text.indexOf('}}', index);
      if (end === -1) return null;
      out += JSON.stringify(VARIABLE);
      index = end + 2;
    } else if (rest === '//') {
      const end = text.indexOf('\n', index);
      index = end === -1 ? text.length : end;
    } else if (rest === '/*') {
      const end = text.indexOf('*/', index);
      index = end === -1 ? text.length : end + 2;
    } else {
      out += text[index];
      index += 1;
    }
  }
  try {
    return { value: JSON.parse(out) };
  } catch (error) {
    return null;
  }
};

const typeOf = (value: Loose): string => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
};

const accepts = (types: Set<string>, actual: string) => types.has(actual) || (actual === 'integer' && types.has('number'));

const describeTypes = (types: Set<string>) => [...types].filter((type) => type !== 'null' || types.size === 1).join(' | ');

const compareValue = (spec: Loose, node: Loose, value: Loose, name: string, add: (change: ContractChange) => void, depth = 0): void => {
  if (value === VARIABLE || depth > MAX_DEPTH) return;
  const shape = shapeOf(spec, node);
  if (!shape) return;

  const actual = typeOf(value);
  if (shape.types && !accepts(shape.types, actual)) {
    add({ change: 'type', in: 'body', name, expected: describeTypes(shape.types), actual });
    return;
  }

  if (actual === 'array') {
    if (shape.items) value.slice(0, MAX_ARRAY_ITEMS).forEach((entry: Loose) => compareValue(spec, shape.items, entry, `${name}[]`, add, depth + 1));
    return;
  }
  if (actual !== 'object') return;

  const nameOf = (field: string) => (name ? `${name}.${field}` : field);
  const fields = Object.keys(value);
  // A field whose name is a variable may be any of them.
  const hasOpenName = fields.some(hasVariable);
  for (const field of shape.required) {
    if (field in value || hasOpenName) continue;
    // The server fills these in; a request does not send them.
    if (resolve(spec, shape.properties[field])?.readOnly === true) continue;
    add({ change: 'missing', in: 'body', name: nameOf(field) });
  }
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(shape.properties, field)) {
      compareValue(spec, shape.properties[field], value[field], nameOf(field), add, depth + 1);
    } else if (!shape.open && !hasVariable(field)) {
      add({ change: 'unknown', in: 'body', name: nameOf(field) });
    }
  }
};

const BODY_FORMATS: Record<string, { format: string; matches: RegExp }> = {
  json: { format: 'application/json', matches: /[/+]json\b/i },
  xml: { format: 'application/xml', matches: /[/+]xml\b/i },
  formUrlEncoded: { format: 'application/x-www-form-urlencoded', matches: /x-www-form-urlencoded/i },
  multipartForm: { format: 'multipart/form-data', matches: /^multipart\//i }
};

interface Operation {
  parameters: Loose[];
  /** The formats of the body with the schema of each; null when the description says nothing of a body. */
  body: { required: boolean; content: Record<string, Loose> } | null;
  securityNames: Set<string>;
}

const readOperation = (spec: Loose, pathItem: Loose, operation: Loose): Operation => {
  const own = listOf(operation.parameters).map((parameter) => resolve(spec, parameter)).filter(Boolean);
  const shared = listOf(pathItem.parameters)
    .map((parameter) => resolve(spec, parameter))
    .filter((parameter) => parameter && !own.some((other) => other.name === parameter.name && other.in === parameter.in));
  const all = [...own, ...shared];

  const schemes = Object.values(spec.components?.securitySchemes || spec.securityDefinitions || {}).map((scheme) => resolve(spec, scheme));
  const securityNames = new Set(schemes.filter((scheme) => scheme?.type === 'apiKey').map((scheme) => String(scheme.name).toLowerCase()));

  let body: Operation['body'] = null;
  if (spec.swagger) {
    const consumes: string[] = listOf(operation.consumes ?? spec.consumes).map(String);
    const inBody = all.find((parameter) => parameter.in === 'body');
    const form = all.filter((parameter) => parameter.in === 'formData');
    if (inBody) {
      const formats = consumes.length ? consumes : ['application/json'];
      body = { required: inBody.required === true, content: Object.fromEntries(formats.map((format) => [format, inBody.schema])) };
    } else if (form.length) {
      const schema = { type: 'object', properties: Object.fromEntries(form.map((field) => [field.name, field])), required: form.filter((field) => field.required === true).map((field) => field.name) };
      const formats = consumes.length ? consumes : ['application/x-www-form-urlencoded', 'multipart/form-data'];
      body = { required: form.some((field) => field.required === true), content: Object.fromEntries(formats.map((format) => [format, schema])) };
    }
  } else {
    const declared = resolve(spec, operation.requestBody);
    if (isObject(declared?.content)) {
      const content = Object.entries(declared.content).map(([format, media]: [string, Loose]) => [format, media?.schema]);
      body = { required: declared.required === true, content: Object.fromEntries(content) };
    }
  }
  return { parameters: all.filter((parameter) => ['query', 'header'].includes(parameter.in)), body, securityNames };
};

const queryNamesOf = (request: Loose): string[] => {
  const query = String(request.url || '').split('#')[0].split('?').slice(1).join('?');
  const inUrl = query.split('&').filter(Boolean).map((pair) => {
    const name = pair.split('=')[0];
    try {
      return decodeURIComponent(name.replace(/\+/g, ' '));
    } catch (error) {
      return name;
    }
  });
  const inTable = enabled(request.params).filter((param) => param.type === 'query').map((param) => String(param.name));
  return [...new Set([...inUrl, ...inTable])];
};

const scriptOf = (request: Loose) => (typeof request?.script?.req === 'string' ? request.script.req : '');

const apiKeyNamesOf = (request: Loose): string[] => (request?.auth?.apikey?.key ? [String(request.auth.apikey.key).toLowerCase()] : []);

// These have their own place in a description, which leaves them out of the parameters.
const RESERVED_HEADERS = new Set(['accept', 'content-type', 'authorization']);

/**
 * The differences between a request and its operation. `ancestors` are the settings (`request` of the root) of
 * the collection and of each folder the request sits in: their headers, authentication and scripts are sent too.
 */
export const compareWithOperation = (spec: Loose, pathItem: Loose, rawOperation: Loose, request: Loose, ancestors: Loose[]): ContractChange[] => {
  const operation = readOperation(spec, pathItem, rawOperation);
  const changes: ContractChange[] = [];
  const add = (change: ContractChange) => {
    if (!changes.some((other) => other.change === change.change && other.in === change.in && other.name === change.name)) changes.push(change);
  };

  const levels = [...ancestors, request].filter(isObject);
  const scripts = levels.map(scriptOf).join('\n');
  const keyNames = new Set(levels.flatMap(apiKeyNamesOf));

  const queryNames = queryNamesOf(request);
  const declaredQuery = operation.parameters.filter((parameter) => parameter.in === 'query');
  const hasOpenQuery = queryNames.some(hasVariable) || /\bsetUrl\s*\(/.test(scripts);
  // `filter[name]=x` and `ids[]=1` belong to the parameters `filter` and `ids`.
  const rootOf = (name: string) => name.split('[')[0];
  for (const parameter of declaredQuery) {
    const name = String(parameter.name);
    const isSent = queryNames.some((sent) => sent === name || rootOf(sent) === rootOf(name)) || keyNames.has(name.toLowerCase());
    // An object is spread over the query under the names of its fields.
    const isSpread = shapeOf(spec, parameter.schema ?? parameter)?.types?.has('object');
    if (parameter.required === true && !isSent && !hasOpenQuery && !isSpread) add({ change: 'missing', in: 'query', name });
  }
  const takesAnyQuery = declaredQuery.some((parameter) => {
    const shape = shapeOf(spec, parameter.schema ?? parameter);
    return !shape || shape.types?.has('object');
  });
  if (!takesAnyQuery) {
    for (const name of queryNames) {
      if (hasVariable(name) || operation.securityNames.has(name.toLowerCase()) || keyNames.has(name.toLowerCase())) continue;
      if (!declaredQuery.some((parameter) => parameter.name === name || rootOf(String(parameter.name)) === rootOf(name))) add({ change: 'unknown', in: 'query', name });
    }
  }

  const headers = levels.flatMap((level) => enabled(level.headers));
  const headerNames = new Set(headers.map((header) => String(header.name).toLowerCase()));
  const hasOpenHeader = headers.some((header) => hasVariable(header.name)) || /\bsetHeaders\s*\(/.test(scripts);
  for (const parameter of operation.parameters.filter((candidate) => candidate.in === 'header' && candidate.required === true)) {
    const name = String(parameter.name);
    const lower = name.toLowerCase();
    if (RESERVED_HEADERS.has(lower) || headerNames.has(lower) || keyNames.has(lower) || hasOpenHeader) continue;
    if (scripts.toLowerCase().includes(lower)) continue;
    add({ change: 'missing', in: 'header', name });
  }

  const mode = request.body?.mode || 'none';
  if (!operation.body || /\bsetBody\s*\(/.test(scripts)) return changes;
  if (mode === 'none') {
    if (operation.body.required) add({ change: 'missing', in: 'body', name: '' });
    return changes;
  }
  const sent = BODY_FORMATS[mode];
  const formats = Object.keys(operation.body.content);
  // A request can name its format itself (`text` with `Content-Type: application/json`).
  if (!sent || !formats.length) return changes;
  const format = formats.find((candidate) => sent.matches.test(candidate)) || formats.find((candidate) => /^(\*|application)\/\*/.test(candidate));
  if (!format) {
    if (!headerNames.has('content-type')) add({ change: 'body-type', in: 'body', name: '', expected: formats.join(' | '), actual: sent.format });
    return changes;
  }
  const schema = operation.body.content[format];
  if (!schema) return changes;

  if (mode === 'json') {
    const text = request.body.json;
    const parsed = typeof text === 'string' && text.trim() && text.length <= MAX_BODY_LENGTH ? parseBody(text) : null;
    if (parsed) compareValue(spec, schema, parsed.value, '', add);
  } else if (mode === 'formUrlEncoded' || mode === 'multipartForm') {
    const names = enabled(request.body[mode]).map((field) => String(field.name));
    const shape = shapeOf(spec, schema);
    if (!shape || names.some(hasVariable)) return changes;
    shape.required.forEach((name) => {
      if (!names.some((field) => rootOf(field) === rootOf(name)) && resolve(spec, shape.properties[name])?.readOnly !== true) add({ change: 'missing', in: 'body', name });
    });
    if (!shape.open) {
      names.forEach((name) => {
        if (!Object.keys(shape.properties).some((field) => rootOf(field) === rootOf(name))) add({ change: 'unknown', in: 'body', name });
      });
    }
  }
  return changes;
};
