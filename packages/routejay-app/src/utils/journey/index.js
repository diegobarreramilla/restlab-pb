import { readJourney, giverOf, linksInto, stepsBefore, stepsAfter } from '@routejay/common';
import { getAllVariables, getVariableScope } from 'utils/collections';

/**
 * The part of the journey that needs the open collection: its answers and the values of its variables. What comes from
 * where is worked out in @routejay/common, which the terminal shares.
 */
export { readJourney, giverOf, stepsBefore, stepsAfter, runOrderOf } from '@routejay/common';

/** `ok`, `failed`, `sending` or `idle`: how the last send of a request went, with its status code. */
export const outcomeOf = (item) => {
  if (['queued', 'sending'].includes(item?.requestState)) return { state: 'sending' };
  const { response } = item || {};
  if (!response) return { state: 'idle' };
  const status = Number(response.status) || null;
  if (response.error || response.isError || !status || status >= 400) return { state: 'failed', status };
  return { state: 'ok', status };
};

const MAX_LOOKED_AT = 200;

const hasValue = (value) => value !== undefined && value !== null && value !== '';

/**
 * Where each variable of a request comes from: `answer` with the request that gives it, the scope that holds it
 * (`environment`, `collection`, `folder`, `global`…) or `missing`. `hasValue` says whether there is something to send now.
 */
export const originsOf = (collection, uid) => {
  const index = readJourney(collection);
  const node = index.nodes.get(uid);
  if (!node) return [];
  return node.uses.map((name) => {
    const giver = giverOf(index, name, uid);
    const scope = getVariableScope(name, collection, node.item);
    const runtime = collection.runtimeVariables?.[name];
    const found = Boolean(scope) && scope.type !== 'undefined';
    if (giver) return { name, from: 'answer', giver, hasValue: hasValue(runtime) || (found && hasValue(scope.value)) };
    if (hasValue(runtime)) return { name, from: 'runtime', hasValue: true };
    if (found) return { name, from: scope.type, holder: scope.data?.environment?.name, hasValue: hasValue(scope.value) };
    // Values that no list of variables shows but the request does get when it is sent.
    if (hasValue(getAllVariables(collection, node.item)[name])) return { name, from: 'environment', hasValue: true };
    return { name, from: 'missing', hasValue: false };
  });
};

/** What the thread over a request shows: where it starts, the steps before, what is missing and who goes on. */
export const threadOf = (collection, uid) => {
  const index = readJourney(collection);
  const node = index.nodes.get(uid);
  if (!node) return null;

  const before = stepsBefore(index, uid);
  const chain = [...before, uid];
  const origins = originsOf(collection, uid);
  // From one step to the next the thread names what the next takes from any step before it.
  const steps = chain.map((stepUid) => ({
    uid: stepUid,
    item: index.nodes.get(stepUid).item,
    method: index.nodes.get(stepUid).method,
    takes: linksInto(index, stepUid).filter(({ from }) => chain.includes(from)).flatMap(({ names }) => names)
  }));

  return {
    steps,
    before,
    origins,
    held: origins.filter(({ from }) => !['answer', 'missing'].includes(from)),
    missing: origins.filter(({ from }) => from === 'missing').map(({ name }) => name),
    after: stepsAfter(index, uid),
    gives: node.gives
  };
};

/**
 * The whole collection for the Journey module: the requests that are linked, by columns from the first to be sent, the
 * links between them (`shown` leaves out the ones a longer way implies) and the ones that go on their own.
 */
export const mapOf = (collection) => {
  const index = readJourney(collection);
  const links = [...index.nodes.keys()].flatMap((uid) => linksInto(index, uid));
  const linked = new Set(links.flatMap(({ from, to }) => [from, to]));

  const parentsOf = new Map();
  links.forEach(({ from, to }) => parentsOf.set(to, [...(parentsOf.get(to) || []), from]));

  const depths = new Map();
  const depthOf = (uid, path) => {
    if (depths.has(uid)) return depths.get(uid);
    if (path.has(uid)) return 0;
    const inner = new Set(path).add(uid);
    const parents = (parentsOf.get(uid) || []).filter((from) => !inner.has(from)).map((from) => depthOf(from, inner));
    const depth = parents.length ? Math.max(...parents) + 1 : 0;
    depths.set(uid, depth);
    return depth;
  };

  const columns = [];
  linked.forEach((uid) => {
    const depth = depthOf(uid, new Set());
    (columns[depth] = columns[depth] || []).push(index.nodes.get(uid));
  });
  // A link that a longer way already implies (the session every request needs) says nothing new and hides the rest.
  // Looked for from near to far, and given up on in a tangle: an extra line is better than a frozen screen.
  const comesFrom = (uid, ancestor) => {
    const queue = [uid];
    const seen = new Set(queue);
    for (let next = 0; next < queue.length && next < MAX_LOOKED_AT; next++) {
      for (const parent of parentsOf.get(queue[next]) || []) {
        if (parent === ancestor) return true;
        if (!seen.has(parent)) {
          seen.add(parent);
          queue.push(parent);
        }
      }
    }
    return false;
  };
  const shown = links.filter(({ from, to }) =>
    !parentsOf.get(to).some((parent) => parent !== from && comesFrom(parent, from) && !comesFrom(from, parent)));

  const loose = [...index.nodes.values()].filter(({ uid }) => !linked.has(uid));
  return { columns: columns.filter(Boolean), links, shown, loose, total: index.nodes.size };
};

/**
 * The steps to send so that a request has every value it takes from an answer: only the ones whose value is not there
 * yet, or all of them (`all`) to start again. In order, and always with the request itself at the end.
 */
export const stepsToSend = (collection, uid, { all = false } = {}) => {
  const index = readJourney(collection);
  if (all) return [...stepsBefore(index, uid), uid];
  const steps = [];
  const seen = new Set();
  const visit = (current) => {
    if (seen.has(current)) return;
    seen.add(current);
    originsOf(collection, current)
      .filter((origin) => origin.from === 'answer' && !origin.hasValue)
      .forEach(({ giver }) => visit(giver));
    steps.push(current);
  };
  visit(uid);
  return steps;
};

/**
 * The steps that get new credentials for a request and send it again: the requests whose answers give what its
 * authentication takes, even if there is a value already, since that value is the one the server no longer accepts.
 * Empty when no answer of the collection gives it.
 */
export const stepsToRenew = (collection, uid) => {
  const index = readJourney(collection);
  const steps = new Set();
  const seen = new Set([uid]);
  const visit = (current) => (index.nodes.get(current)?.credentials || []).forEach((name) => {
    const giver = giverOf(index, name, current);
    if (!giver || seen.has(giver)) return;
    seen.add(giver);
    visit(giver);
    stepsToSend(collection, giver).filter((step) => step !== uid).forEach((step) => steps.add(step));
  });
  visit(uid);
  return steps.size ? [...steps, uid] : [];
};
