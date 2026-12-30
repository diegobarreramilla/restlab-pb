/** Reads a prepared OpenCollection the way its reader needs it: pages with an address, and inheritance solved. */

type Loose = any;

export type Protocol = 'http' | 'graphql' | 'grpc' | 'websocket';

export interface NamedValue {
  name: string;
  value: string;
  description?: string;
  disabled?: boolean;
  type?: string;
  /** Where the value comes from, when it is not the request itself */
  from?: string;
}

export interface DocsPage {
  id: string;
  kind: 'folder' | 'request';
  name: string;
  node: Loose;
  parent: DocsPage | null;
  children: DocsPage[];
  protocol?: Protocol;
  method: string;
  url: string;
}

export interface DocsModel {
  name: string;
  version?: string;
  docs: string;
  root: Loose;
  children: DocsPage[];
  pages: DocsPage[];
  byId: Map<string, DocsPage>;
  environments: Loose[];
  globalVariables: Loose[];
  counts: { requests: number; folders: number };
}

const PROTOCOLS: Protocol[] = ['http', 'graphql', 'grpc', 'websocket'];
const PROTOCOL_LABELS: Partial<Record<Protocol, string>> = { grpc: 'gRPC', websocket: 'WS' };

export const slug = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'item';

export const docsText = (docs: Loose): string => (typeof docs === 'string' ? docs : docs?.content) || '';

export const plainValue = (value: Loose): string => {
  const raw = value && typeof value === 'object' ? value.data : value;
  return raw == null ? '' : String(raw);
};

export const buildModel = (collection: Loose): DocsModel => {
  const pages: DocsPage[] = [];
  const byId = new Map<string, DocsPage>();
  const counts = { requests: 0, folders: 0 };

  const read = (items: Loose[], parent: DocsPage | null): DocsPage[] =>
    (items ?? []).map((node) => {
      const protocol = PROTOCOLS.find((name) => node[name]);
      const name = node.info?.name || 'Untitled';
      // Two requests with the same name in the same folder still get an address each
      const base = `${parent ? `${parent.id}/` : ''}${slug(name)}`;
      let id = base;
      for (let copy = 2; byId.has(id); copy += 1) id = `${base}-${copy}`;

      const details = protocol ? node[protocol] : {};
      const page: DocsPage = {
        id,
        kind: protocol ? 'request' : 'folder',
        name,
        node,
        parent,
        children: [],
        protocol,
        method: protocol ? PROTOCOL_LABELS[protocol] ?? String(details.method || 'GET').toUpperCase() : '',
        url: details.url ?? ''
      };
      counts[protocol ? 'requests' : 'folders'] += 1;
      byId.set(id, page);
      pages.push(page);
      if (!protocol) page.children = read(node.items, page);
      return page;
    });

  const children = read(collection.items, null);
  return {
    name: collection.info?.name || 'Untitled',
    version: collection.info?.version,
    docs: docsText(collection.docs),
    root: collection,
    children,
    pages,
    byId,
    environments: collection.config?.environments ?? [],
    globalVariables: collection.extensions?.routejay?.globalVariables ?? [],
    counts
  };
};

export const trailOf = (page: DocsPage): DocsPage[] => {
  const trail: DocsPage[] = [];
  for (let current = page.parent; current; current = current.parent) trail.unshift(current);
  return trail;
};

const detailsOf = (page: DocsPage): Loose => (page.protocol ? page.node[page.protocol] : page.node.request) ?? {};

/** Headers in the order they apply: the collection, its folders, the request. The last one with a name wins. */
export const headersOf = (model: DocsModel, page: DocsPage): NamedValue[] => {
  const merged = new Map<string, NamedValue>();
  const add = (entries: Loose[] | undefined, from?: string) =>
    (entries ?? []).forEach((entry) => {
      if (!entry.name) return;
      const key = entry.name.toLowerCase();
      if (entry.disabled && merged.has(key)) return;
      merged.set(key, { ...entry, value: plainValue(entry.value), from });
    });
  add(model.root.request?.headers, model.name);
  trailOf(page).forEach((folder) => add(folder.node.request?.headers, folder.name));
  const details = detailsOf(page);
  add(details.headers ?? details.metadata);
  return [...merged.values()];
};

export const paramsOf = (page: DocsPage): NamedValue[] =>
  (detailsOf(page).params ?? []).filter((param: Loose) => param.name).map((param: Loose) => ({ ...param, value: plainValue(param.value) }));

/** A request that inherits takes the nearest folder that sets one, and the collection's when none does */
export const authOf = (model: DocsModel, page: DocsPage): { auth: Loose | null; from?: string } => {
  const own = detailsOf(page).auth;
  if (own !== 'inherit' && (page.protocol || own)) return { auth: own ?? null };
  const folder = trailOf(page).reverse().find((candidate) => {
    const auth = candidate.node.request?.auth;
    return auth && auth !== 'inherit';
  });
  if (folder) return { auth: folder.node.request.auth, from: folder.name };
  const inherited = model.root.request?.auth;
  return inherited && inherited !== 'inherit' ? { auth: inherited, from: model.name } : { auth: null };
};

export type Variables = Map<string, string>;

/** Every variable a page can use, by the precedence the app applies. A secret has a name and no value. */
export const variablesFor = (model: DocsModel, page: DocsPage | null, environmentName: string, typed: Variables = new Map()): Variables => {
  const variables: Variables = new Map();
  const add = (entries: Loose[] | undefined) =>
    (entries ?? []).forEach((entry) => {
      if (entry.disabled || !entry.name || entry.secret) return;
      variables.set(entry.name, plainValue(entry.value));
    });
  add(model.globalVariables);
  add(model.root.request?.variables);
  add(model.environments.find((environment) => environment.name === environmentName)?.variables);
  if (page) {
    trailOf(page).forEach((folder) => add(folder.node.request?.variables));
    add(page.kind === 'folder' ? page.node.request?.variables : page.node.runtime?.variables);
  }
  typed.forEach((value, name) => value !== '' && variables.set(name, value));
  return variables;
};

const REFERENCE = /\{\{\s*([^{}]+?)\s*\}\}/g;

export const interpolate = (text: string, variables: Variables): string => {
  let result = text;
  // A variable may be made of others; five steps end a chain that points to itself
  for (let step = 0; step < 5 && result.includes('{{'); step += 1) {
    const next = result.replace(REFERENCE, (all, name) => variables.get(name) ?? all);
    if (next === result) break;
    result = next;
  }
  return result;
};

/** Names used in the texts, and in the values of the variables they use */
export const variablesIn = (texts: string[], variables: Variables): string[] => {
  const found = new Set<string>();
  const visit = (text: string) => {
    for (const [, name] of String(text ?? '').matchAll(REFERENCE)) {
      if (found.has(name)) continue;
      found.add(name);
      visit(variables.get(name) ?? '');
    }
  };
  texts.forEach(visit);
  return [...found];
};

export interface ExampleStatus {
  status: number;
  statusText: string;
  uses: { page: DocsPage; example: string }[];
}

/** What the API answers across its examples, so a reader who meets a 409 can look it up */
export const statusesOf = (pages: DocsPage[]): ExampleStatus[] => {
  const byStatus = new Map<number, ExampleStatus>();
  pages.forEach((page) =>
    (page.node.examples ?? []).forEach((example: Loose) => {
      const status = Number(example.response?.status);
      if (!status) return;
      const entry: ExampleStatus = byStatus.get(status) ?? { status, statusText: example.response.statusText ?? '', uses: [] };
      entry.uses.push({ page, example: example.name });
      byStatus.set(status, entry);
    })
  );
  return [...byStatus.values()].sort((one, other) => one.status - other.status);
};
