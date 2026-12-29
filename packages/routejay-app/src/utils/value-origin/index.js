/**
 * What an answer has that another request may need: its values, how to read each one after the answer and what to
 * call it. Pure logic, with nothing of the collection.
 */

const MAX_LENGTH = 4096;
const MAX_NODES = 50000;
const DATE = /^\d{4}-\d\d-\d\d([T ][\d:.]+(Z|[+-]\d\d:?\d\d)?)?$/;
const ID_NAME = /^_?id$|[a-z]Id$|ID$|[_-]id$/;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** Whether a text is distinctive enough to say that two places have the same value: never a `1` or a plain word. */
export const isDistinctive = (text) => {
  if (text.length > MAX_LENGTH || /\s|\{\{/.test(text) || DATE.test(text)) return false;
  if (/^-?\d+(\.\d+)?$/.test(text)) return text.replace(/\D/g, '').length >= 4;
  return text.length >= 6 && /\d/.test(text) && /[a-z]/i.test(text);
};

/** Every text and number of an answer with its path, `{ path, value }`. */
export const leavesOf = (data) => {
  const leaves = [];
  let nodes = 0;
  const visit = (value, path) => {
    nodes += 1;
    if (nodes > MAX_NODES || value === null) return;
    if (Array.isArray(value)) {
      // Another position of a list is another thing the next time.
      if (value.length) visit(value[0], [...path, 0]);
    } else if (typeof value === 'object') {
      Object.keys(value).forEach((key) => visit(value[key], [...path, key]));
    } else if (typeof value !== 'boolean' && path.length) {
      leaves.push({ path, value });
    }
  };
  visit(data, []);
  return leaves;
};

export const fieldOf = (path) => [...path].reverse().find((step) => typeof step === 'string') || '';

export const isIdName = (name) => ID_NAME.test(name);

/** An identifier first, out of a list, and near the start of the answer. */
export const comparePlaces = (a, b) =>
  Number(isIdName(fieldOf(b.path))) - Number(isIdName(fieldOf(a.path)))
  || a.path.filter((step) => step === 0).length - b.path.filter((step) => step === 0).length
  || a.path.length - b.path.length;

export const expressionOf = (path) =>
  path.reduce((text, step) => `${text}${typeof step === 'string' && IDENTIFIER.test(step) ? `.${step}` : `[${JSON.stringify(step)}]`}`, 'res.body');

const singular = (word) => word.replace(/ies$/, 'y').replace(/(ss|us|is)$|(?<=(?:x|ch|sh|ss))es$|s$/, '$1');

export const camel = (text) => {
  const words = text.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return words.map((word, index) => (index ? word[0].toUpperCase() + word.slice(1) : word[0].toLowerCase() + word.slice(1))).join('');
};

/** `orderId` for `orders`, or an empty text when there is no word to name it after. */
export const idNameOf = (resource) => {
  const subject = camel(singular(resource));
  return subject ? `${subject}Id` : '';
};

// What a request is about, for an `id` that nothing in the answer names: `/api/orders/{{id}}` is an order.
const resourceOf = (url) => {
  const address = String(url || '').split(/[?#]/)[0].replace(/^[a-z][a-z\d+.-]*:\/\/[^/]*/i, '');
  const words = address.split('/').filter((part) => /^[A-Za-z][\w-]*$/.test(part) && !/^v\d+$/i.test(part));
  return words.pop() || '';
};

const WRAPPERS = new Set(['data', 'result', 'results', 'items', 'response', 'payload', 'body']);

/** `orderId` for the `id` of the answer of `POST /orders`; otherwise, the name of the field. */
export const suggestName = (path, url) => {
  const field = fieldOf(path);
  if (!/^_?id$/i.test(field)) return camel(field) || 'value';
  const owner = path.slice(0, path.lastIndexOf(field)).filter((step) => typeof step === 'string' && !WRAPPERS.has(step)).pop();
  return idNameOf(owner || resourceOf(url)) || 'id';
};
