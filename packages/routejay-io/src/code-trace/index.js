import { parse } from '@babel/parser';
import { TraceMap, originalPositionFor, sourceContentFor } from '@jridgewell/trace-mapping';
import { isCall, isFunction, isMember, keyOf, memberNameOf, nameOf, unwrap } from './syntax';

/**
 * What a request ran of a server's code. `readTracePoints` gives the places of a script where to note that the code got
 * there, one for each statement inside a function, and `explainRun` turns the ones it reached into functions and lines.
 */

const PLUGINS = ['decorators-legacy', 'explicitResourceManagement', 'jsx'];
const ROUTE_WORDS = /^(get|post|put|patch|delete|all|use|head|options|route)$/;
// Statements the engine does not stop at by themselves: what is inside them has its own.
const NOT_STATEMENTS = new Set(['BlockStatement', 'EmptyStatement', 'TryStatement', 'LabeledStatement']);
const SKIPPED_KEYS = new Set(['loc', 'start', 'end', 'extra', 'errors', 'comments', 'leadingComments', 'trailingComments', 'innerComments']);

const isStatement = (node) => (node.type.endsWith('Statement') && !NOT_STATEMENTS.has(node.type)) || (node.type === 'VariableDeclaration' && node.declarations.some((one) => one.init));
// If it was reached and what follows was not, it threw: nothing else leaves from the middle of one of these.
const isPlain = (node) => node.type === 'ExpressionStatement' || node.type === 'VariableDeclaration';

const ANSWER_OWNERS = /^(res|response|reply|ctx|context|c)$/;
const ANSWER_WORDS = /^(json|jsonp|send|end|sendStatus|sendFile|render|redirect|html|text|body)$/;

/** The words of `ctx.response.body` or `res.status(200).json(…)`, from the owner on. */
const wordsOf = (node) => {
  const current = unwrap(node);
  if (current?.type === 'Identifier') return [current.name];
  if (isCall(current)) return wordsOf(current.callee);
  return isMember(current) ? [...wordsOf(current.object), memberNameOf(current) || ''] : [''];
};

/** What a statement does with the request: `pass` it on, hand on an `error`, `throw`, `answer`, or null. */
const roleOf = (node) => {
  if (node.type === 'ThrowStatement') return 'throw';
  const done = unwrap(node.type === 'ExpressionStatement' ? node.expression : node.type === 'ReturnStatement' ? node.argument : node);
  if (isCall(done)) {
    const words = wordsOf(done);
    if (words.length === 1 && words[0] === 'next') return done.arguments.length ? 'error' : 'pass';
    if (/^(Promise\.)?reject$/.test(words.join('.'))) return 'throw';
    if (!ANSWER_OWNERS.test(words[0]) || words.length < 2) return null;
    return words.at(-1) === 'throw' ? 'throw' : ANSWER_WORDS.test(words.at(-1)) ? 'answer' : null;
  }
  if (done?.type !== 'AssignmentExpression') return null;
  const words = wordsOf(done.left);
  return ANSWER_OWNERS.test(words[0]) && words.length > 1 && words.at(-1) === 'body' ? 'answer' : null;
};

/** Code that is only for when something went wrong: a `catch`, or a handler of errors. */
const isForErrors = (node, parent) => {
  if (node.type === 'CatchClause') return true;
  if (!isFunction(node)) return false;
  if (node.params.length === 4 && /^_?(e|err|error)$/i.test(nameOf(node.params[0]))) return true;
  return (/Method$/.test(node.type) && String(keyOf(node)) === 'catch') || (isCall(parent) && parent.callee !== node && isMember(parent.callee) && memberNameOf(parent.callee) === 'catch');
};

/** `GET /orders/:id` for what is given to a route, the name of the function for the rest, and '' for a callback. */
const nameOfFunction = (node, parent, holder, above, isOutermost) => {
  if (node.id?.name) return node.id.name;
  // What esbuild and tsx write to keep the name.
  if (isCall(parent) && nameOf(parent.callee) === '__name' && parent.arguments[1]?.type === 'StringLiteral') return parent.arguments[1].value;
  if (/Method$/.test(node.type)) {
    const owner = holder?.id?.name;
    const name = String(keyOf(node) ?? '');
    return owner ? `${owner}.${name}` : name;
  }
  if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
  if (parent?.type === 'ObjectProperty' || parent?.type === 'ClassProperty') return String(keyOf(parent) ?? '');
  if (parent?.type === 'AssignmentExpression') return nameOf(parent.left);
  if (isCall(parent)) {
    const word = nameOf(parent.callee);
    const path = unwrap(parent.arguments[0]);
    if (ROUTE_WORDS.test(word) && path?.type === 'StringLiteral') return word === 'use' ? path.value : `${word.toUpperCase()} ${path.value}`;
    // `router.get('/orders', asyncHandler(async (req, res) => …))` and `const list = asyncHandler(…)`.
    const isGivenOn = above.length > 0 && !isMember(unwrap(parent.callee)) && unwrap(parent.callee)?.type === 'Identifier';
    if (isGivenOn && (isCall(above[0]) || isOutermost)) return nameOfFunction({ type: 'Wrapped' }, above[0], holder, above.slice(1), isOutermost);
  }
  return '';
};

/**
 * `{ points, functions, sources }` of a script. Lines are those of the files it was made from when there is a source map,
 * and `at` is always the place in the script. Null when it cannot be read.
 */
const readTracePoints = ({ source, sourceMap = null }) => {
  let tree;
  let map = null;
  try {
    tree = parse(source, { sourceType: 'unambiguous', allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, plugins: PLUGINS }).program;
    map = sourceMap && new TraceMap(sourceMap);
  } catch (error) {
    return null;
  }
  const place = ({ line, column }) => {
    if (!map) return { source: 0, line };
    const found = originalPositionFor(map, { line, column });
    return found.source === null ? null : { source: map.sources.indexOf(found.source), line: found.line };
  };

  const functions = [];
  const points = [];
  const add = (node, fn, handles) => {
    const from = place(node.loc.start);
    if (!from) return null;
    const to = place({ line: node.loc.end.line, column: Math.max(0, node.loc.end.column - 1) });
    points.push({
      fn,
      source: from.source,
      line: from.line,
      endLine: to?.source === from.source ? Math.max(to.line, from.line) : from.line,
      at: { line: node.loc.start.line, column: node.loc.start.column },
      until: { line: node.loc.end.line, column: node.loc.end.column },
      role: roleOf(node),
      handles,
      next: null
    });
    return points.length - 1;
  };

  const walk = (node, above, holder, fn, isInError) => {
    const [parent] = above;
    let own = fn;
    const handles = isInError || isForErrors(node, parent);
    const before = points.length;
    if (isFunction(node)) {
      const name = nameOfFunction(node, parent, holder, above.slice(1), fn === null);
      // A callback without a name is told as part of the function it is written in.
      if (name || fn === null) {
        const from = place(node.loc.start);
        const to = place({ line: node.loc.end.line, column: Math.max(0, node.loc.end.column - 1) });
        functions.push({ name, source: from?.source ?? null, line: from?.line ?? null, endLine: to?.line ?? from?.line ?? null });
        own = functions.length - 1;
      }
      if (node.body.type !== 'BlockStatement') add(node.body, own, handles);
    } else if (own !== null && isStatement(node)) {
      node.point = add(node, own, handles);
    }
    const inside = node.type === 'ClassDeclaration' || node.type === 'ClassExpression' ? node : holder;
    const around = [node, ...above].slice(0, 5);
    Object.entries(node).forEach(([key, value]) => {
      if (SKIPPED_KEYS.has(key) || !value || typeof value !== 'object') return;
      if (!Array.isArray(value)) {
        if (value.type) walk(value, around, inside, own, handles);
        return;
      }
      value.forEach((one) => one?.type && walk(one, around, inside, own, handles));
      if (key !== 'body') return;
      value.forEach((one, index) => {
        const next = value[index + 1];
        if (typeof one.point === 'number' && isPlain(one) && typeof next?.point === 'number') points[one.point].next = next.point;
      });
    });
    // A source map does not always say where a statement ends: it is never before what is inside it.
    const point = typeof node.point === 'number' ? points[node.point] : null;
    if (point) point.endLine = points.slice(before).reduce((end, one) => (one.source === point.source && one.fn === point.fn ? Math.max(end, one.endLine) : end), point.endLine);
  };
  try {
    walk(tree, [], null, null, false);
  } catch (error) {
    // Generated code can be too nested to go through: the other files of the server can still be watched.
    return null;
  }

  return {
    points,
    functions,
    sources: map ? map.sources.map((name) => ({ name, content: name ? sourceContentFor(map, name) : null })) : [{ name: null, content: source }]
  };
};

const MAX_FUNCTIONS = 40;
const MAX_LINES = 200;

/** The lines of a function, each with `state`: `run`, `skipped`, or null for the ones where nothing is run. */
const linesOf = (fn, points, reached, content) => {
  const state = new Map();
  // An inner statement comes after the one it is in, and says it better.
  points.forEach((point) => {
    for (let line = point.line; line <= point.endLine; line++) {
      const isRun = reached.has(point.id);
      // Of two statements on a line, one that was run is enough.
      if (state.get(line)?.at === point.line && state.get(line).isRun) continue;
      state.set(line, { at: point.line, isRun });
    }
  });
  return content.split('\n').slice(fn.line - 1, Math.min(fn.endLine, fn.line - 1 + MAX_LINES)).map((text, index) => {
    const known = state.get(fn.line + index);
    return { number: fn.line + index, text: text.slice(0, 300), state: known ? (known.isRun ? 'run' : 'skipped') : null };
  });
};

const isBefore = (one, other) => one.line < other.line || (one.line === other.line && one.column <= other.column);

/** The number of the innermost place of a script that `at` is in, or null. */
const pointAround = (scripts, at) => {
  const script = scripts.findLast(({ path }) => path === at.path);
  if (!script) return null;
  let found = null;
  script.trace.points.forEach((point, index) => {
    if (!script.files[point.source] || !isBefore(point.at, at) || !isBefore(at, point.until)) return;
    if (found === null || isBefore(script.trace.points[found].at, point.at)) found = index;
  });
  return found === null ? null : script.first + found;
};

/**
 * What a request ran, in the order it got there. `scripts` are `{ first, path, trace, files }`: the number of its first
 * point, where it was loaded from, what `readTracePoints` gave, and the file of the project of each of its sources, or null.
 * `hits` are the numbers of the points reached, `answeredAt` how many when the answer left, and `stack` the places that were
 * running then, the innermost first. `{ functions, end }`, where `end` is the line that decided the answer, and `why`:
 * `threw`, `sent`, `passed` when it only let the request go on and a library answered, or `last` when what answered was a
 * library and all that is known is the last function it got to.
 */
const explainRun = ({ scripts, hits, answeredAt = hits.length, stack = [], status = 200 }) => {
  const reached = new Set(hits);
  const order = new Map(hits.map((id, index) => [id, index]));
  const locate = (id) => {
    const script = scripts.find(({ first, trace }) => id >= first && id < first + trace.points.length);
    const point = script?.trace.points[id - script.first];
    const file = point && script.files[point.source];
    return file ? { script, point, file, fn: script.trace.functions[point.fn] } : null;
  };
  const textAt = ({ script, point }) => (script.trace.sources[point.source].content || '').split('\n')[point.line - 1]?.trim().slice(0, 160) || '';
  const placeOf = (found) => ({ file: found.file, line: found.point.line, code: textAt(found) });

  const groups = new Map();
  hits.forEach((id) => {
    const found = locate(id);
    if (!found) return;
    const key = `${found.script.first} ${found.point.fn}`;
    if (!groups.has(key)) groups.set(key, { ...found, last: found });
    if (order.get(id) >= (groups.get(key).lastOrder ?? -1)) Object.assign(groups.get(key), { last: found, lastOrder: order.get(id) });
  });

  // One without a name, such as what is given to `createServer`, says nothing beside the ones that have it.
  const named = [...groups.values()].filter(({ fn }) => fn.name);
  const functions = (named.length ? named : [...groups.values()]).map(({ script, point, file, fn, last }) => {
    const all = script.trace.points.map((one, index) => ({ ...one, id: script.first + index }));
    const own = all.filter((one) => one.source === point.source && one.line >= fn.line && one.endLine <= fn.endLine);
    const content = script.trace.sources[point.source].content;
    return { name: fn.name, file, line: fn.line ?? point.line, last: placeOf(last), lines: content && fn.line && fn.source === point.source ? linesOf(fn, own, reached, content) : [] };
  });

  const before = hits.slice(0, answeredAt).filter((id) => locate(id));
  const roleAt = (id) => locate(id).point.role;
  const handlesAt = (id) => locate(id).point.handles || roleAt(id) === 'error';
  const running = stack.map((at) => pointAround(scripts, at)).filter((id) => id !== null);
  const innermost = running.find((id) => roleAt(id) !== 'pass');
  const isPassedOn = running.length > 0 && innermost === undefined;
  // The one that sends may only be a stand-in for `res.end`: the answer was given before.
  const answer = before.findLast((id) => roleAt(id) === 'answer');
  const sender = innermost !== undefined && roleAt(innermost) === null ? answer ?? innermost : innermost;

  /** Where it stopped short, when that is what the answer tells of and not something that was dealt with on the way. */
  const findStop = () => {
    if (status < 400) return undefined;
    const stop = before.findLast((id) => {
      const { script, point } = locate(id);
      return !running.includes(id) && (point.role === 'throw' || (point.next !== null && !reached.has(script.first + point.next)));
    });
    if (stop === undefined || status >= 500 || (sender !== undefined && handlesAt(sender))) return stop;
    if (sender !== undefined || (isPassedOn && roleAt(stop) !== 'throw')) return undefined;
    return before.slice(before.indexOf(stop) + 1).every(handlesAt) ? stop : undefined;
  };
  const findEnd = () => {
    const passed = { id: before.at(-1), why: 'passed' };
    const stop = findStop();
    if (stop !== undefined) return roleAt(stop) === 'pass' ? { id: stop, why: 'passed' } : { id: stop, why: 'threw' };
    if (sender !== undefined) return roleAt(sender) === 'error' ? { id: sender, why: 'passed' } : { id: sender, why: 'sent' };
    if (isPassedOn || !before.length) return passed;
    if (answer !== undefined) return { id: answer, why: 'sent' };
    const groupOf = (id) => `${locate(id).script.first} ${locate(id).point.fn}`;
    const entered = [...new Set(before.map(groupOf))].at(-1);
    const last = before.findLast((id) => groupOf(id) === entered);
    return status === 404 || roleAt(last) === 'pass' ? passed : { id: last, why: 'last' };
  };
  const { id: endId, why } = findEnd();
  const end = endId === undefined ? null : { ...placeOf(locate(endId)), why };
  return { functions: functions.slice(0, MAX_FUNCTIONS), hiddenCount: Math.max(0, functions.length - MAX_FUNCTIONS), end };
};

export { readTracePoints, explainRun };
