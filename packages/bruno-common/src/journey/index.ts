/**
 * The journey of the data through a collection: a request uses `{{orderId}}`, and the answer of another one gives it.
 * It is worked out from what the collection already says (variables, variables of the answer and scripts), so it needs
 * no format of its own. Pure logic, shared by the app (which draws it) and the terminal (which orders a run with it).
 */

export interface JourneyNode {
  uid: string;
  item: any;
  folder: any;
  uses: string[];
  credentials: string[];
  gives: string[];
  url: string;
  method: string;
}

export interface JourneyIndex {
  nodes: Map<string, JourneyNode>;
  /** By variable, the requests whose answer gives it, in the order of the collection. */
  givers: Map<string, string[]>;
}

export interface JourneyLink {
  from: string;
  to: string;
  names: string[];
}

export interface OutOfOrder {
  uid: string;
  giver: string;
  name: string;
}

const REQUEST_TYPES = ['http-request', 'graphql-request', 'grpc-request', 'ws-request'];
// Told by its type: requests read from a .yml file also have `items`, always empty.
const isItemARequest = (item: any) => Boolean(item?.request) && REQUEST_TYPES.includes(item.type);

const USE = /\{\{\s*([^{}\s]+)\s*\}\}/g;
const SCRIPT_USE = /\b(?:bru|rl)\.(?:getVar|getEnvVar|getGlobalEnvVar|getCollectionVar|getFolderVar|getRequestVar)\(\s*(['"`])([^'"`$]+)\1/g;
const SCRIPT_GIFT = /\b(?:bru|rl)\.(?:setVar|setEnvVar|setGlobalEnvVar)\(\s*(['"`])([^'"`$]+)\1/g;
// `{{process.env.X}}`, `{{$randomInt}}` and `{{?ask me}}` never come from an answer.
const NOT_FROM_ANSWERS = /^(process\.env\.|\$|\?)/;

const sourceOf = (item: any) => item.draft || item;
const rootOf = (holder: any) => (holder.draft?.root || (holder.type === 'folder' && holder.draft) || holder.root || {}).request || {};

const collectUses = (value: any, names: Set<string>): void => {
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
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

const collectFromScripts = (scripts: any[], pattern: RegExp, names: Set<string>) =>
  scripts.filter((code) => typeof code === 'string' && code).forEach((code) => {
    for (const match of withoutComments(code).matchAll(pattern)) names.add(match[2]);
  });

// Only the body that is sent: another mode keeps its text, but it goes nowhere.
const activeBody = (body: any) => {
  const names: Record<string, string> = { formUrlEncoded: 'formUrlEncoded', multipartForm: 'multipartForm' };
  return body?.mode && body.mode !== 'none' ? body[names[body.mode] || body.mode] : null;
};

const CREDENTIAL_HEADER = /^(authorization|cookie)$|token|api-?key|session/i;
const credentialHeaders = (headers: any[]) => (headers || []).filter(({ name }) => CREDENTIAL_HEADER.test(name));

interface OwnVariables {
  uses: string[];
  gives: string[];
  credentials: string[];
  inheritsAuth: boolean;
  url: string;
  method: string;
}

const ownVariablesByRequest = new WeakMap<object, OwnVariables>();

/** What a request says by itself, cached while the request does not change. */
const readRequest = (item: any): OwnVariables => {
  const request = sourceOf(item).request || {};
  const known = ownVariablesByRequest.get(request);
  if (known) return known;

  const uses = new Set<string>();
  const gives = new Set<string>();
  const credentials = new Set<string>();
  collectUses([request.url, request.headers || [], request.params || [], activeBody(request.body), request.vars?.req || [], request.metadata || []], uses);
  if (request.auth?.mode && !['inherit', 'none'].includes(request.auth.mode)) collectUses(request.auth[request.auth.mode], credentials);
  collectUses(credentialHeaders(request.headers), credentials);
  credentials.forEach((name) => uses.add(name));
  collectFromScripts([request.script?.req], SCRIPT_USE, uses);

  (request.vars?.res || []).forEach((variable: any) => variable.enabled !== false && variable.name && gives.add(variable.name));
  collectFromScripts([request.script?.res, request.tests], SCRIPT_GIFT, gives);

  // A variable of the request itself has its value here, whatever its name says elsewhere.
  (request.vars?.req || []).forEach((variable: any) => {
    if (variable.enabled === false) return;
    uses.delete(variable.name);
    credentials.delete(variable.name);
  });

  const read = { uses: [...uses], gives: [...gives], credentials: [...credentials], inheritsAuth: request.auth?.mode === 'inherit', url: request.url || '', method: request.method || '' };
  ownVariablesByRequest.set(request, read);
  return read;
};

interface Inherited {
  headers: Set<string>;
  inCredentialHeaders: Set<string>;
  auth: Set<string>;
}

const inheritedFrom = (holder: any, inherited: Inherited): Inherited => {
  const request = rootOf(holder);
  const headers = new Set(inherited.headers);
  collectUses(request.headers || [], headers);
  const inCredentialHeaders = new Set(inherited.inCredentialHeaders);
  collectUses(credentialHeaders(request.headers), inCredentialHeaders);
  let { auth } = inherited;
  if (request.auth?.mode && !['inherit', 'none'].includes(request.auth.mode)) {
    auth = new Set<string>();
    collectUses(request.auth[request.auth.mode], auth);
  }
  return { headers, inCredentialHeaders, auth };
};

const buildIndex = (collection: any): JourneyIndex => {
  const nodes = new Map<string, JourneyNode>();
  const givers = new Map<string, string[]>();

  const visit = (items: any[], inherited: Inherited, folder: any) => {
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

const indexByItems = new WeakMap<object, { root: any; draft: any; index: JourneyIndex }>();

/** Every request of a collection with what it uses and gives. Kept until the collection's files or edits change. */
export const readJourney = (collection: any): JourneyIndex => {
  if (!collection?.items) return { nodes: new Map(), givers: new Map() };
  const cached = indexByItems.get(collection.items);
  if (cached && cached.root === collection.root && cached.draft === collection.draft) return cached.index;
  const index = buildIndex(collection);
  indexByItems.set(collection.items, { root: collection.root, draft: collection.draft, index });
  return index;
};

const giversOf = (index: JourneyIndex, name: string, uid: string) => (index.givers.get(name) || []).filter((giver) => giver !== uid);

const preferredGiver = (index: JourneyIndex, uid: string, candidates: string[]): string | null => {
  const folder = index.nodes.get(uid)?.folder;
  return candidates.find((giver) => index.nodes.get(giver)?.folder === folder) || candidates[0] || null;
};

/** The request a variable comes from, for one that uses it: in its own folder first, then in the order of the collection. */
export const giverOf = (index: JourneyIndex, name: string, uid: string) => preferredGiver(index, uid, giversOf(index, name, uid));

/** What a request takes from the answers of others, by the request that gives it. */
export const linksInto = (index: JourneyIndex, uid: string): JourneyLink[] => {
  const names = new Map<string, string[]>();
  (index.nodes.get(uid)?.uses || []).forEach((name) => {
    const giver = giverOf(index, name, uid);
    if (giver) names.set(giver, [...(names.get(giver) || []), name]);
  });
  return [...names].map(([from, given]) => ({ from, to: uid, names: given }));
};

/** The requests to send before this one, in order, without this one. A circle is cut where it closes. */
export const stepsBefore = (index: JourneyIndex, uid: string): string[] => {
  const steps: string[] = [];
  const seen = new Set([uid]);
  const visit = (current: string): void => linksInto(index, current).forEach(({ from }) => {
    if (seen.has(from)) return;
    seen.add(from);
    visit(from);
    steps.push(from);
  });
  visit(uid);
  return steps;
};

/** The requests of a run that go before every one that gives them a value: `{ uid, giver, name }`. */
const readsTooSoon = (index: JourneyIndex, uids: string[]): OutOfOrder[] => {
  const positions = new Map(uids.map((uid, position) => [uid, position]));
  return uids.flatMap((uid) => (index.nodes.get(uid)?.uses || []).flatMap((name) => {
    const givers = giversOf(index, name, uid).filter((giver) => positions.has(giver));
    if (!givers.length || givers.some((giver) => positions.get(giver)! < positions.get(uid)!)) return [];
    return [{ uid, giver: preferredGiver(index, uid, givers) as string, name }];
  }));
};

/** Whether a request needs, itself or through others of the run, something that another one gives. */
const needs = (index: JourneyIndex, chosen: Set<string>, from: string, target: string) => {
  const visited = new Set<string>();
  const pending = [from];
  while (pending.length) {
    const uid = pending.pop()!;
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
export const runOrderOf = (index: JourneyIndex, uids: string[]): { order: string[]; fixed: OutOfOrder[] } => {
  const chosen = new Set(uids);
  const placed = new Set<string>();
  const seen = new Set<string>();
  const place = (uid: string) => {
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
export const stepsAfter = (index: JourneyIndex, uid: string) => {
  const gives = new Set(index.nodes.get(uid)?.gives || []);
  if (!gives.size) return [];
  return [...index.nodes.values()]
    .filter((node) => node.uid !== uid)
    .map((node) => ({ to: node.uid, names: node.uses.filter((name) => gives.has(name) && giverOf(index, name, node.uid) === uid) }))
    .filter(({ names }) => names.length);
};
