import { looksLikeCredentialName } from '@routejay/common';

/**
 * «This is right»: turns a good answer into a test. What two answers do not share, and what by its form is
 * different every time (dates, identifiers, tokens), is only checked by its type. The test is plain code that
 * goes in the request's Tests, so the app and the CLI run it as any other.
 */

export const CHECK_START = '// Routejay «This is right»: start';
export const CHECK_END = '// Routejay «This is right»: end';
export const BODY_PATH = '(body)';

const MAX_FIELDS = 400;
const MAX_VALUE_LENGTH = 200;
const INLINE_LENGTH = 90;

const DATE_TIME = /^\d{4}-\d\d-\d\d[Tt ]\d\d:\d\d(:\d\d(\.\d+)?)?/;
const RFC3339 = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;
const DATE = /^\d{4}-\d\d-\d\d$/;
const HTTP_DATE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d\d \w{3} \d{4} /;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_NAME = /(^|_|-)(at|on|time|date|timestamp|ts|iat|exp|nbf|expires|created|updated|modified)$|(At|On|Time|Date|Timestamp|Expires)$/;
const ID_NAME = /^_?id$|[a-z]Id$|ID$|[_-]id$/;

// Letters and digits mixed in one long word: a token, a hash or a generated identifier.
const looksRandom = (text) => /^[\w+/=.~-]{16,}$/.test(text) && /\d/.test(text) && /[a-z]/i.test(text);

const looksLikeEpoch = (name, value) => Number.isInteger(value)
  && ((value >= 1e12 && value < 4.2e12) || (value >= 1e9 && value < 4.2e9 && TIME_NAME.test(name)));

const kindOf = (value) => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
};

const childPath = (path, name) => {
  const step = /^[\w$-]+$/.test(name) ? name : JSON.stringify(name);
  return path ? `${path}.${step}` : step;
};

/** Why the value of a field cannot be expected again, or null when it can. */
const looseReason = ({ name, values, repeated, secretValues }) => {
  const [value] = values;
  if (values.some((other) => other !== value)) return 'changes';
  if (looksLikeCredentialName(name) || secretValues.has(String(value))) return 'secret';
  if (typeof value === 'string') {
    if (DATE_TIME.test(value) || DATE.test(value) || HTTP_DATE.test(value)) return 'date';
    if (UUID.test(value) || looksRandom(value)) return 'identifier';
    if (value.length > MAX_VALUE_LENGTH) return 'long';
    // Routejay would ask for it, or replace it, as a variable of the request.
    if (value.includes('{{')) return 'long';
  }
  if (looksLikeEpoch(name, value)) return 'date';
  // A POST that creates something answers with a new identifier each time, and it is not sent twice to find out.
  if (!repeated && ID_NAME.test(name)) return 'identifier';
  return null;
};

const formatOf = (values) => {
  if (values.every((value) => RFC3339.test(value))) return { format: 'date-time' };
  if (values.every((value) => UUID.test(value))) return { format: 'uuid' };
  return {};
};

const schemaOf = (values, { path, name, depth, insideList }, context) => {
  const kinds = [...new Set(values.map(kindOf))];
  if (kinds.length > 1) {
    if (!insideList) context.loose.push({ path, reason: 'changes' });
    return { anyOf: kinds.map((kind) => schemaOf(values.filter((value) => kindOf(value) === kind), { path, name, depth, insideList: true }, context)) };
  }

  context.fields += 1;
  const [kind] = kinds;
  if (kind === 'object') {
    if (depth >= context.maxDepth) return { type: 'object' };
    // As the name of a field in code, `__proto__` would set the prototype instead.
    const names = [...new Set(values.flatMap(Object.keys))].filter((key) => key !== '__proto__');
    if (!names.length) return { type: 'object' };
    const required = names.filter((key) => values.every((value) => Object.hasOwn(value, key)));
    if (!insideList) names.filter((key) => !required.includes(key)).forEach((key) => context.loose.push({ path: childPath(path, key), reason: 'optional' }));
    return {
      type: 'object',
      ...(required.length && { required }),
      properties: Object.fromEntries(names.map((key) => [
        key,
        schemaOf(values.filter((value) => Object.hasOwn(value, key)).map((value) => value[key]), {
          path: childPath(path, key),
          name: key,
          depth: depth + 1,
          insideList: insideList || !required.includes(key)
        }, context)
      ]))
    };
  }
  if (kind === 'array') {
    const items = values.flat(1);
    if (!insideList) context.loose.push({ path, reason: 'list' });
    if (!items.length || depth >= context.maxDepth) return { type: 'array' };
    return { type: 'array', items: schemaOf(items, { path: `${path}[]`, name, depth: depth + 1, insideList: true }, context) };
  }

  // Nothing says what a null will be when it stops being one.
  const type = kind === 'null' ? {} : { type: kind, ...(kind === 'string' && formatOf(values)) };
  if (insideList) return type;
  const reason = looseReason({ name, values, repeated: context.repeated, secretValues: context.secretValues });
  if (reason) {
    context.loose.push({ path, reason });
    return type;
  }
  return context.isChosen(path, values[0]) ? { const: values[0] } : type;
};

const mediaTypeOf = (response) => {
  const entry = Object.entries(response.headers || {}).find(([name]) => name.toLowerCase() === 'content-type');
  return entry ? String(entry[1]).split(';')[0].trim().toLowerCase() : '';
};

/**
 * What a test of these answers would check. `choices` says, by path, which values the user wants or does not
 * want written; without a choice every one is, except e-mail addresses. Returns the fields of which only the
 * type is checked and why, and the values that go in the test.
 */
export const describeCheck = ({ answers, choices = {}, withValues = true, secretValues = new Set() }) => {
  const [first] = answers;
  const values = [];
  const isChosen = (path, value) => {
    const chosen = choices[path] ?? !(typeof value === 'string' && EMAIL.test(value));
    values.push({ path, value, chosen });
    return withValues && chosen;
  };
  const mediaTypes = new Set(answers.map(mediaTypeOf));
  const check = { status: first.status, mediaType: mediaTypes.size === 1 ? [...mediaTypes][0] : '', loose: [], values, isCut: false };

  const bodies = answers.map((answer) => answer.data);
  if (bodies.some((body) => body === undefined || body === '')) return check;

  if (bodies.every((body) => typeof body === 'string')) {
    const reason = looseReason({ name: '', values: bodies, repeated: answers.length > 1, secretValues });
    if (reason) check.loose.push({ path: BODY_PATH, reason });
    else if (isChosen(BODY_PATH, bodies[0])) check.text = bodies[0];
    return check;
  }

  // A very large answer is described to the depth that fits, so the test stays readable.
  for (const maxDepth of [Infinity, 6, 5, 4, 3, 2, 1]) {
    values.length = 0;
    const context = { fields: 0, loose: [], maxDepth, repeated: answers.length > 1, secretValues, isChosen };
    const schema = schemaOf(bodies, { path: '', name: '', depth: 0, insideList: false }, context);
    Object.assign(check, { schema, loose: context.loose, isCut: maxDepth !== Infinity });
    if (context.fields <= MAX_FIELDS) break;
  }
  check.loose = check.loose.map(({ path, reason }) => ({ path: path || BODY_PATH, reason }));
  return check;
};

const literal = (value) => JSON.stringify(value).replace(/[\u2028\u2029]/g, (character) => `\\u${character.charCodeAt(0).toString(16)}`);
const key = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : literal(name));

const toCode = (value, indent) => {
  if (value === null || typeof value !== 'object') return literal(value);
  const isList = Array.isArray(value);
  const parts = isList
    ? value.map((child) => (deeper) => toCode(child, deeper))
    : Object.entries(value).map(([name, child]) => (deeper) => `${key(name)}: ${toCode(child, deeper)}`);
  if (!parts.length) return isList ? '[]' : '{}';
  const inline = parts.map((part) => part(indent)).join(', ');
  if (!inline.includes('\n') && inline.length + indent.length <= INLINE_LENGTH) return isList ? `[${inline}]` : `{ ${inline} }`;
  const deeper = `${indent}  `;
  const lines = parts.map((part) => `${deeper}${part(deeper)}`).join(',\n');
  return isList ? `[\n${lines}\n${indent}]` : `{\n${lines}\n${indent}}`;
};

/** The code of a check, between two marks that let Routejay replace it later. */
export const checkCode = (check, testName) => [
  CHECK_START,
  `test(${literal(testName)}, function () {`,
  `  expect(res.getStatus()).to.equal(${literal(check.status)});`,
  ...(check.mediaType ? [`  expect(res.getHeader("content-type")).to.include(${literal(check.mediaType)});`] : []),
  ...(check.text !== undefined ? [`  expect(res.getBody()).to.equal(${literal(check.text)});`] : []),
  ...(check.schema ? [`  expect(res.getBody()).to.have.jsonSchema(${toCode(check.schema, '  ')});`] : []),
  '});',
  CHECK_END
].join('\n');

const checkRange = (tests) => {
  const start = tests.indexOf(CHECK_START);
  const end = start < 0 ? -1 : tests.indexOf(CHECK_END, start);
  return end < 0 ? null : [start, end + CHECK_END.length];
};

export const hasCheck = (tests) => checkRange(tests || '') !== null;

/** The request's tests with the check in them: in the place of the earlier one, or after the user's own. */
export const withCheck = (tests, code) => {
  const current = tests || '';
  const range = checkRange(current);
  if (range) return `${current.slice(0, range[0])}${code}${current.slice(range[1])}`;
  return current.trim() ? `${current.trimEnd()}\n\n${code}` : code;
};
