import { isItemARequest, getAllVariables, getVariableScope } from 'utils/collections';

/**
 * The journey of the data through a collection: a request uses `{{orderId}}`, and the answer of another one gives it.
 * It is worked out from what the collection already says (variables, variables of the answer and scripts), so it needs
 * no format of its own and nothing to draw. Pure logic: the thread over a request and the Journey module draw it.
 */

const USE = /\{\{\s*([^{}\s]+)\s*\}\}/g;
const SCRIPT_USE = /\b(?:bru|rl)\.(?:getVar|getEnvVar|getGlobalEnvVar|getCollectionVar|getFolderVar|getRequestVar)\(\s*(['"`])([^'"`$]+)\1/g;
const SCRIPT_GIFT = /\b(?:bru|rl)\.(?:setVar|setEnvVar|setGlobalEnvVar)\(\s*(['"`])([^'"`$]+)\1/g;
// `{{process.env.X}}`, `{{$randomInt}}` and `{{?ask me}}` never come from an answer.
const NOT_FROM_ANSWERS = /^(process\.env\.|\$|\?)/;

const sourceOf = (item) => item.draft || item;
const rootOf = (holder) => (holder.draft?.root || (holder.type === 'folder' && holder.draft) || holder.root || {}).request || {};

const collectUses = (value, names) => {
  if (typeof value === 'string') {
    for (const [, name] of value.matchAll(USE)) {
      if (!NOT_FROM_ANSWERS.test(name)) names.add(name);
    }
  } else if (Array.isArray(value)) {
    value.forEach((one) => one?.enabled !== false && collectUses(one, names));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((one) => collectUses(one, names));
  }
};

// Comments are not run: a commented `bru.setVar("token")` gives nothing.
const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

const collectFromScripts = (scripts, pattern, names) =>
  scripts.filter((code) => typeof code === 'string' && code).forEach((code) => {
    for (const match of withoutComments(code).matchAll(pattern)) names.add(match[2]);
  });

// Only the body that is sent: another mode keeps its text, but it goes nowhere.
const activeBody = (body) => {
  const names = { formUrlEncoded: 'formUrlEncoded', multipartForm: 'multipartForm' };
  return body?.mode && body.mode !== 'none' ? body[names[body.mode] || body.mode] : null;
};

const CREDENTIAL_HEADER = /^(authorization|cookie)$|token|api-?key|session/i;
const credentialHeaders = (headers) => (headers || []).filter(({ name }) => CREDENTIAL_HEADER.test(name));

const ownVariablesByRequest = new WeakMap();

/** What a request says by itself, cached while the request does not change. */
const readRequest = (item) => {
  const request = sourceOf(item).request || {};
  if (ownVariablesByRequest.has(request)) return ownVariablesByRequest.get(request);

  const uses = new Set();
  const gives = new Set();
  const credentials = new Set();
  collectUses([request.url, request.headers || [], request.params || [], activeBody(request.body), request.vars?.req || [], request.metadata || []], uses);
  if (request.auth?.mode && !['inherit', 'none'].includes(request.auth.mode)) collectUses(request.auth[request.auth.mode], credentials);
  collectUses(credentialHeaders(request.headers), credentials);
  credentials.forEach((name) => uses.add(name));
  collectFromScripts([request.script?.req], SCRIPT_USE, uses);

  (request.vars?.res || []).forEach((variable) => variable.enabled !== false && variable.name && gives.add(variable.name));
  collectFromScripts([request.script?.res, request.tests], SCRIPT_GIFT, gives);

  // A variable of the request itself has its value here, whatever its name says elsewhere.
  (request.vars?.req || []).forEach((variable) => {
    if (variable.enabled === false) return;
    uses.delete(variable.name);
    credentials.delete(variable.name);
  });

  const read = { uses: [...uses], gives: [...gives], credentials: [...credentials], inheritsAuth: request.auth?.mode === 'inherit', url: request.url || '', method: request.method || '' };
  ownVariablesByRequest.set(request, read);
  return read;
};

const inheritedFrom = (holder, inherited) => {
  const request = rootOf(holder);
  const headers = new Set(inherited.headers);
  collectUses(request.headers || [], headers);
  const inCredentialHeaders = new Set(inherited.inCredentialHeaders);
  collectUses(credentialHeaders(request.headers), inCredentialHeaders);
  let { auth } = inherited;
  if (request.auth?.mode && !['inherit', 'none'].includes(request.auth.mode)) {
    auth = new Set();
    collectUses(request.auth[request.auth.mode], auth);
  }
  return { headers, inCredentialHeaders, auth };
};

const buildIndex = (collection) => {
  const nodes = new Map();
  const givers = new Map();

  const visit = (items, inherited, folder) => {
    (items || []).forEach((item) => {
      if (isItemARequest(item)) {
        const own = readRequest(item);
        const inheritedAuth = own.inheritsAuth ? [...inherited.auth] : [];
        const uses = new Set([...own.uses, ...inherited.headers, ...inheritedAuth]);
        const credentials = new Set([...own.credentials, ...inherited.inCredentialHeaders, ...inheritedAuth]);
        nodes.set(item.uid, { uid: item.uid, item, folder, uses: [...uses], credentials: [...credentials], gives: own.gives, url: own.url, method: own.method });
        own.gives.forEach((name) => givers.set(name, [...(givers.get(name) || []), item.uid]));
      } else if (item.items) {
        visit(item.items, inheritedFrom(item, inherited), item);
      }
    });
  };
  visit(collection.items, inheritedFrom(collection, { headers: new Set(), inCredentialHeaders: new Set(), auth: new Set() }), null);

  return { nodes, givers };
};

const indexByItems = new WeakMap();

/** Every request of a collection with what it uses and gives. Kept until the collection's files or edits change. */
export const readJourney = (collection) => {
  if (!collection?.items) return { nodes: new Map(), givers: new Map() };
  const cached = indexByItems.get(collection.items);
  if (cached && cached.root === collection.root && cached.draft === collection.draft) return cached.index;
  const index = buildIndex(collection);
  indexByItems.set(collection.items, { root: collection.root, draft: collection.draft, index });
  return index;
};

const giversOf = (index, name, uid) => (index.givers.get(name) || []).filter((giver) => giver !== uid);

const preferredGiver = (index, uid, candidates) => {
  const folder = index.nodes.get(uid)?.folder;
  return candidates.find((giver) => index.nodes.get(giver).folder === folder) || candidates[0] || null;
};

/** The request a variable comes from, for one that uses it: in its own folder first, then in the order of the collection. */
export const giverOf = (index, name, uid) => preferredGiver(index, uid, giversOf(index, name, uid));

const linksInto = (index, uid) => {
  const names = new Map();
  (index.nodes.get(uid)?.uses || []).forEach((name) => {
    const giver = giverOf(index, name, uid);
    if (giver) names.set(giver, [...(names.get(giver) || []), name]);
  });
  return [...names].map(([from, given]) => ({ from, to: uid, names: given }));
};

/** The requests to send before this one, in order, without this one. A circle is cut where it closes. */
export const stepsBefore = (index, uid) => {
  const steps = [];
  const seen = new Set([uid]);
  const visit = (current) => linksInto(index, current).forEach(({ from }) => {
    if (seen.has(from)) return;
    seen.add(from);
    visit(from);
    steps.push(from);
  });
  visit(uid);
  return steps;
};

/** The requests of a run that go before every one that gives them a value: `{ uid, giver, name }`. */
const readsTooSoon = (index, uids) => {
  const positions = new Map(uids.map((uid, position) => [uid, position]));
  return uids.flatMap((uid) => (index.nodes.get(uid)?.uses || []).flatMap((name) => {
    const givers = giversOf(index, name, uid).filter((giver) => positions.has(giver));
    if (!givers.length || givers.some((giver) => positions.get(giver) < positions.get(uid))) return [];
    return [{ uid, giver: preferredGiver(index, uid, givers), name }];
  }));
};

/** Whether a request needs, itself or through others of the run, something that another one gives. */
const needs = (index, chosen, from, target) => {
  const visited = new Set();
  const pending = [from];
  while (pending.length) {
    const uid = pending.pop();
    if (uid === target) return true;
    if (visited.has(uid)) continue;
    visited.add(uid);
    (index.nodes.get(uid)?.uses || []).forEach((name) => {
      pending.push(...giversOf(index, name, uid).filter((giver) => chosen.has(giver)));
    });
  }
  return false;
};

/**
 * The order in which each request of a run goes after one that gives it each value, moving the others as little as
 * possible, and what it puts right (`fixed`). A circle has no good order, so requests that need each other stay as they are.
 */
export const runOrderOf = (index, uids) => {
  const chosen = new Set(uids);
  const placed = new Set();
  const seen = new Set();
  const place = (uid) => {
    if (seen.has(uid)) return;
    seen.add(uid);
    (index.nodes.get(uid)?.uses || []).forEach((name) => {
      const givers = giversOf(index, name, uid).filter((giver) => chosen.has(giver));
      if (givers.some((giver) => placed.has(giver))) return;
      const giver = preferredGiver(index, uid, givers.filter((candidate) => !needs(index, chosen, candidate, uid)));
      if (giver) place(giver);
    });
    placed.add(uid);
  };
  uids.forEach(place);

  const order = [...placed];
  const left = new Set(readsTooSoon(index, order).map(({ uid, name }) => `${uid} ${name}`));
  return { order, fixed: readsTooSoon(index, uids).filter(({ uid, name }) => !left.has(`${uid} ${name}`)) };
};

/** The requests that take something from the answer of this one. */
export const stepsAfter = (index, uid) => {
  const gives = new Set(index.nodes.get(uid)?.gives || []);
  if (!gives.size) return [];
  return [...index.nodes.values()]
    .filter((node) => node.uid !== uid)
    .map((node) => ({ to: node.uid, names: node.uses.filter((name) => gives.has(name) && giverOf(index, name, node.uid) === uid) }))
    .filter(({ names }) => names.length);
};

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
