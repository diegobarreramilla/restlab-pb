import { parse } from '@babel/parser';

const DYNAMIC = Symbol('dynamic');
// `const response = await fetch(`, `return window.fetch(`...
const STARTS_WITH_FETCH = /^\s*(?:\/\/[^\n]*\n\s*)*(?:(?:export\s+)?(?:const|let|var)\s+[^=;]+=\s*)?(?:return\s+)?(?:\(\s*)?(?:await\s+)?(?:(?:window|globalThis|self)\.)?fetch\s*\(/;

/** `userId` and `process.env.API_URL` are values the reader does not have: they become variables of the request. */
const variableFor = (node) => {
  if (node.type === 'Identifier') return `{{${node.name}}}`;
  if (['MemberExpression', 'OptionalMemberExpression'].includes(node.type) && !node.computed) return `{{${node.property.name}}}`;
  if (['TSAsExpression', 'TSNonNullExpression', 'AwaitExpression'].includes(node.type)) return variableFor(node.expression || node.argument);
  return DYNAMIC;
};

const isCallTo = (node, name) => node.callee.type === 'Identifier' && node.callee.name === name;

const toQueryString = (value) => {
  if (typeof value === 'string') return value;
  const pairs = Array.isArray(value) ? value : Object.entries(value || {});
  // A variable must stay readable as one
  return pairs.map((pair) => pair.map((part) => (/\{\{.+\}\}/.test(part) ? part : encodeURIComponent(part))).join('=')).join('&');
};

/** The value of an expression made of literals. Nothing of what was pasted is ever run. */
const valueOf = (node) => {
  if (!node) return undefined;
  switch (node.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return node.value;
    case 'NullLiteral':
      return null;
    case 'TemplateLiteral':
      return node.quasis.map((quasi, index) => {
        const expression = node.expressions[index];
        const value = expression ? valueOf(expression) : '';
        return quasi.value.cooked + (value === DYNAMIC ? '{{value}}' : String(value));
      }).join('');
    case 'BinaryExpression': {
      if (node.operator !== '+') return DYNAMIC;
      const [left, right] = [valueOf(node.left), valueOf(node.right)];
      return left === DYNAMIC || right === DYNAMIC ? DYNAMIC : left + right;
    }
    case 'UnaryExpression': {
      const value = valueOf(node.argument);
      return node.operator === '-' && typeof value === 'number' ? -value : DYNAMIC;
    }
    case 'ArrayExpression':
      return node.elements.map(valueOf).filter((value) => value !== DYNAMIC);
    case 'ObjectExpression': {
      const entries = node.properties
        .filter((property) => property.type === 'ObjectProperty' && !property.computed)
        .map((property) => [property.key.name ?? String(property.key.value), valueOf(property.value)])
        .filter(([, value]) => value !== DYNAMIC && value !== undefined);
      return Object.fromEntries(entries);
    }
    case 'NewExpression': {
      const [argument] = node.arguments;
      if (isCallTo(node, 'Headers')) return argument ? valueOf(argument) : {};
      if (isCallTo(node, 'URLSearchParams')) {
        const value = argument ? valueOf(argument) : '';
        return value === DYNAMIC ? DYNAMIC : toQueryString(value);
      }
      if (isCallTo(node, 'URL') && argument) return valueOf(argument);
      return DYNAMIC;
    }
    case 'CallExpression': {
      const { callee, arguments: args } = node;
      if (callee.type === 'MemberExpression' && callee.object.name === 'JSON' && callee.property.name === 'stringify') {
        const value = valueOf(args[0]);
        return value === DYNAMIC ? DYNAMIC : typeof value === 'string' && /^\{\{.+\}\}$/.test(value) ? value : JSON.stringify(value);
      }
      if (callee.type === 'MemberExpression' && callee.property.name === 'toString') return valueOf(callee.object);
      if (['encodeURIComponent', 'String'].includes(callee.name)) return valueOf(args[0]);
      return DYNAMIC;
    }
    default:
      return variableFor(node);
  }
};

const findFetchCall = (node) => {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findFetchCall(child);
      if (found) return found;
    }
    return null;
  }
  if (node.type === 'CallExpression') {
    const { callee } = node;
    if (callee.name === 'fetch' || (callee.type === 'MemberExpression' && callee.property.name === 'fetch')) return node;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key === 'loc' || !child || typeof child !== 'object') continue;
    const found = findFetchCall(child);
    if (found) return found;
  }
  return null;
};

export const readFetch = (text) => {
  if (!STARTS_WITH_FETCH.test(text)) return null;
  let tree;
  try {
    tree = parse(text, { sourceType: 'module', allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true, plugins: ['typescript'] });
  } catch (error) {
    return null;
  }
  const call = findFetchCall(tree.program);
  const url = valueOf(call?.arguments[0]);
  if (typeof url !== 'string' || !url) return null;

  const options = valueOf(call.arguments[1]);
  const { method, headers, body, referrer } = options && typeof options === 'object' ? options : {};
  const pairs = Array.isArray(headers) ? headers : typeof headers === 'object' && headers ? Object.entries(headers) : [];
  const headerList = pairs.filter((pair) => Array.isArray(pair)).map(([name, value]) => ({ name: String(name), value: String(value ?? '') }));
  if (typeof referrer === 'string' && /^https?:/.test(referrer) && !headerList.some(({ name }) => name.toLowerCase() === 'referer')) {
    headerList.push({ name: 'Referer', value: referrer });
  }
  return { url, method: typeof method === 'string' ? method : 'GET', headers: headerList, data: typeof body === 'string' ? body : '' };
};
