import { applyEdits, modify, parse } from 'jsonc-parser';
import { uuid } from 'utils/common';
import { buildRoutes, describedRouteOf } from 'utils/openapi-routes';

const FORM_MODES = ['formUrlEncoded', 'multipartForm'];

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const rootOf = (name) => name.split('[')[0];

// `items[].price` -> ['items', '[]', 'price']
const stepsOf = (name) => name.replace(/\[\]/g, '.[]').split('.').filter(Boolean);

/** The value a described body has at `steps`, the first entry standing for all of a list. Undefined when it has none. */
const valueAt = (value, steps) => {
  let current = value;
  for (const step of steps) {
    if (step === '[]') current = Array.isArray(current) ? current[0] : undefined;
    else current = isObject(current) && Object.hasOwn(current, step) ? current[step] : undefined;
  }
  return current;
};

const parseJson = (text) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    return undefined;
  }
};

const missingIn = (finding, place) => finding.changes.filter((change) => change.change === 'missing' && change.in === place);

const entryFor = ({ name }, entries) => {
  const described = (entries || []).find((entry) => entry.name === name) || (entries || []).find((entry) => rootOf(entry.name) === rootOf(name));
  return described ? [{ ...described, uid: uuid(), enabled: true }] : [];
};

/**
 * What a request lacks of what the description of its route asks for, with the values the importer would give it:
 * the description's example, its default, or an empty value of its type. Null when nothing can be added.
 * What the request sends of more, or with another type, is left as it is: only its author knows what was meant.
 */
export const proposeContractFix = (project, finding) => {
  if (finding?.kind !== 'contract' || !finding.changes.some(({ change }) => change === 'missing')) return null;
  const described = describedRouteOf(buildRoutes(project.spec), finding.route)?.request;
  if (!described) return null;

  const { method, url } = finding.request;
  const query = missingIn(finding, 'query').flatMap((change) => entryFor(change, described.params?.filter(({ type }) => type === 'query')));
  const headers = missingIn(finding, 'header').flatMap((change) => entryFor(change, described.headers));

  const body = described.body || {};
  const inBody = missingIn(finding, 'body');
  const isBodyMissing = inBody.some(({ name }) => !name) && body.mode && body.mode !== 'none';
  const fields = inBody.filter(({ name }) => name);
  const example = fields.length && body.mode === 'json' ? parseJson(body.json) : undefined;
  const jsonFields = fields.map(({ name }) => ({ steps: stepsOf(name), value: valueAt(example, stepsOf(name)) })).filter(({ value }) => value !== undefined);
  const formFields = FORM_MODES.includes(body.mode) ? fields.flatMap((change) => entryFor(change, body[body.mode])) : [];

  const added = {
    query,
    headers,
    ...(isBodyMissing && { body }),
    ...(jsonFields.length && { jsonFields }),
    ...(formFields.length && { formFields, formMode: body.mode })
  };
  const isEmpty = !query.length && !headers.length && !added.body && !added.jsonFields && !added.formFields;
  return isEmpty ? null : { method, url, params: [], added };
};

// Every place of `value` that `steps` names, as paths of keys and positions: one for each entry of a list.
const placesOf = (value, steps, path = []) => {
  const [step, ...rest] = steps;
  if (step === '[]') return Array.isArray(value) ? value.flatMap((entry, index) => placesOf(entry, rest, [...path, index])) : [];
  if (!isObject(value)) return [];
  if (!rest.length) return Object.hasOwn(value, step) ? [] : [[...path, step]];
  return placesOf(value[step], rest, [...path, step]);
};

const VARIABLE_MARK = '\uE000';

/**
 * Adds fields to a JSON body as text, so its comments, its spacing and the `{{variables}}` written where a value
 * goes stay as the user wrote them. Each variable takes the place of a string while the text is read as JSON.
 */
const addJsonFields = (text, fields) => {
  const variables = [];
  const masked = text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|\{\{[^{}]*\}\}/g, (token) => {
    if (!token.startsWith('{{')) return token;
    variables.push(token);
    return `"${VARIABLE_MARK}${variables.length - 1}${VARIABLE_MARK}"`;
  });

  const errors = [];
  const value = parse(masked, errors, { allowTrailingComma: false });
  if (errors.length) return text;

  const indent = /\n([ \t]+)\S/.exec(text)?.[1];
  const formattingOptions = {
    insertSpaces: !indent?.startsWith('\t'),
    tabSize: indent && !indent.startsWith('\t') ? indent.length : 2,
    eol: text.includes('\r\n') ? '\r\n' : '\n'
  };
  // A body written in one line stays in one line.
  const options = /[\r\n]/.test(text.trim()) ? { formattingOptions } : {};
  const withFields = fields
    .flatMap(({ steps, value: added }) => placesOf(value, steps).map((path) => ({ path, added })))
    .reduce((current, { path, added }) => applyEdits(current, modify(current, path, added, options)), masked);
  return withFields.replace(new RegExp(`"${VARIABLE_MARK}(\\d+)${VARIABLE_MARK}"`, 'g'), (_, index) => variables[index]);
};

/** A request's body with what the fix adds. A body in another format than the one compared is not touched. */
export const bodyWithAdditions = (body, { body: whole, jsonFields, formFields, formMode }) => {
  const mode = body?.mode || 'none';
  if (whole && mode === 'none') return { ...body, ...whole };
  if (jsonFields && mode === 'json') return { ...body, json: addJsonFields(body.json || '', jsonFields) };
  if (formFields && mode === formMode) {
    const sent = body[mode] || [];
    const isSent = ({ name }) => sent.some((field) => field.enabled !== false && field.name === name);
    return { ...body, [mode]: [...sent, ...formFields.filter((field) => !isSent(field))] };
  }
  return body;
};
