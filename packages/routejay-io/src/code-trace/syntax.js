/** Small questions about the nodes of a syntax tree. */

const WRAPPERS = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'TSInstantiationExpression', 'ParenthesizedExpression', 'AwaitExpression', 'ChainExpression']);
const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration', 'ObjectMethod', 'ClassMethod', 'ClassPrivateMethod']);

/** The expression inside `(x as T)!`, `await x` and the like. */
const unwrap = (node) => {
  let current = node;
  while (current && WRAPPERS.has(current.type)) current = current.expression || current.argument;
  return current;
};

const isFunction = (node) => FUNCTIONS.has(node?.type);
const isMember = (node) => node?.type === 'MemberExpression' || node?.type === 'OptionalMemberExpression';
const isCall = (node) => node?.type === 'CallExpression' || node?.type === 'OptionalCallExpression';

/** The name a key, an identifier or a private name has; undefined for a computed one. */
const keyOf = (node) => {
  if (!node || (node.computed && node.key?.type !== 'StringLiteral')) return undefined;
  const key = node.key || node.id || node;
  return key.name ?? key.value ?? key.id?.name;
};

const memberNameOf = (node) => (node.computed ? (node.property.type === 'StringLiteral' ? node.property.value : undefined) : node.property.name ?? node.property.id?.name);

/** The last name of an expression: `get` for `this.http.get`, `create` for `axios.create()`. */
const nameOf = (node) => {
  const current = unwrap(node);
  if (current?.type === 'Identifier') return current.name;
  if (isMember(current)) return memberNameOf(current) || '';
  if (isCall(current)) return nameOf(current.callee);
  if (current?.type === 'LogicalExpression') return nameOf(current.right) || nameOf(current.left);
  return '';
};

export { unwrap, isFunction, isMember, isCall, keyOf, memberNameOf, nameOf };
