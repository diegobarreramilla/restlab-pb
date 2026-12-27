import { extractMockRoutePath, parseQueryParams } from './url';

/**
 * How the requests of a collection become simulated responses: each saved example is one, and a request
 * without examples gets a placeholder so that its route answers too. The app and the CLI share it.
 */

interface ParamLike {
  name?: string;
  value?: string;
  type?: string;
  enabled?: boolean;
}

interface RequestLike {
  url?: string;
  method?: string;
  headers?: any[];
  params?: ParamLike[];
  body?: any;
}

interface ExampleLike {
  name?: string;
  description?: string;
  request?: RequestLike;
  response?: any;
}

interface ItemLike {
  type?: string;
  name?: string;
  pathname?: string;
  request?: RequestLike;
  examples?: ExampleLike[];
  items?: ItemLike[];
}

interface ExampleEntry {
  item: ItemLike;
  example: ExampleLike;
}

interface MockCondition {
  target: string;
  key: string;
  operator: string;
  value: string;
}

interface MockResponseRecord {
  uid?: string;
  name: string;
  description: string;
  copiedFrom: { exampleName: string | null; requestPathname: string | null };
  request: { url: string; method: string; headers: any[]; params: any[]; body: any };
  response: { status: number; statusText: string; headers: any[]; body: { type: string; content: string } };
  rules: { operator: string; conditions: MockCondition[] };
}

const PLACEHOLDER_BODY = '{}';

const walkHttpRequests = (items: ItemLike[] = [], visit: (item: ItemLike) => void): void => {
  for (const item of items) {
    if (item.type === 'http-request') {
      visit(item);
    }
    walkHttpRequests(item.items, visit);
  }
};

const collectCollectionExamples = (collection?: { items?: ItemLike[] } | null): ExampleEntry[] => {
  const entries: ExampleEntry[] = [];
  walkHttpRequests(collection?.items, (item) => {
    for (const example of item.examples || []) {
      entries.push({ item, example });
    }
  });
  return entries;
};

const collectRequestsWithoutExamples = (collection?: { items?: ItemLike[] } | null): ItemLike[] => {
  const requests: ItemLike[] = [];
  walkHttpRequests(collection?.items, (item) => {
    if (!item.examples?.length) {
      requests.push(item);
    }
  });
  return requests;
};

const methodOf = (request?: RequestLike, fallback?: RequestLike): string =>
  (request?.method || fallback?.method || 'GET').toUpperCase();

const copyExampleToMockResponse = (example: ExampleLike, parentRequest?: ItemLike | null): MockResponseRecord => ({
  name: `${example.name || 'Example'} (mock)`,
  description: example.description || '',
  copiedFrom: {
    exampleName: example.name || null,
    requestPathname: parentRequest?.pathname || null
  },
  request: {
    url: extractMockRoutePath(example.request?.url || parentRequest?.request?.url || '/'),
    method: methodOf(example.request, parentRequest?.request),
    headers: example.request?.headers || [],
    params: example.request?.params || [],
    body: example.request?.body || { mode: 'none' }
  },
  response: {
    status: Number(example.response?.status) || 200,
    statusText: example.response?.statusText || '',
    headers: example.response?.headers || [],
    body: {
      type: example.response?.body?.type || 'json',
      content: example.response?.body?.content || ''
    }
  },
  rules: {
    operator: 'AND',
    conditions: []
  }
});

const placeholderForRequest = (item: ItemLike): MockResponseRecord => ({
  name: `${item.name || 'Request'} (mock)`,
  description: '',
  copiedFrom: { exampleName: null, requestPathname: item.pathname || null },
  request: {
    url: extractMockRoutePath(item.request?.url),
    method: methodOf(item.request),
    headers: [],
    params: [],
    body: { mode: 'none' }
  },
  response: { status: 200, statusText: 'OK', headers: [], body: { type: 'json', content: PLACEHOLDER_BODY } },
  rules: { operator: 'AND', conditions: [] }
});

/** Whether a stored response is still the placeholder of a request, as it was created. */
const isUntouchedPlaceholder = (response?: Partial<MockResponseRecord> | null): boolean => (
  Boolean(response?.copiedFrom?.requestPathname)
  && response?.copiedFrom?.requestPathname !== 'openapi-spec'
  && !response?.copiedFrom?.exampleName
  && Number(response?.response?.status) === 200
  && response?.response?.body?.content === PLACEHOLDER_BODY
  && !response?.response?.headers?.length
  && !response?.rules?.conditions?.length
);

const routeOf = (response: Pick<MockResponseRecord, 'request'>): string =>
  `${methodOf(response.request)} ${extractMockRoutePath(response.request?.url)}`;

const isFixedValue = (value?: string): boolean => Boolean(value) && !/\{\{[^}]+\}\}/.test(value as string);

const queryOf = ({ item, example }: ExampleEntry): Map<string, string> => {
  const request = example.request?.url || example.request?.params?.length ? example.request : item.request;
  const listed = (request?.params || []).filter((param) => param.type !== 'path' && param.enabled !== false);
  const search = String(request?.url || '').split('#')[0].split('?').slice(1).join('?');
  const params: ParamLike[] = listed.length ? listed : (search ? parseQueryParams(search) : []);

  return new Map(params
    .filter((param) => param.name && isFixedValue(param.value))
    .map((param) => [String(param.name), String(param.value)]));
};

/**
 * One response per example. When several examples share a route, the ones whose query parameters differ from
 * the first get rules for them; the first stays without rules and answers everything else.
 */
const buildMockResponsesFromExamples = (entries: ExampleEntry[] = []): MockResponseRecord[] => {
  const firstQueryByRoute = new Map<string, Map<string, string>>();

  return entries.map((entry) => {
    const response = copyExampleToMockResponse(entry.example, entry.item);
    const route = routeOf(response);
    const query = queryOf(entry);
    const firstQuery = firstQueryByRoute.get(route);

    if (!firstQuery) {
      firstQueryByRoute.set(route, query);
      return response;
    }

    const conditions = [...query]
      .filter(([name, value]) => firstQuery.get(name) !== value)
      .map(([key, value]) => ({ target: 'query', key, operator: 'equals', value }));

    return { ...response, rules: { operator: 'AND', conditions } };
  });
};

/** Placeholders for the requests whose route has no response yet, one per route. */
const buildPlaceholderResponses = (
  collection: { items?: ItemLike[] } | null | undefined,
  responses: Pick<MockResponseRecord, 'request'>[] = []
): MockResponseRecord[] => {
  const routes = new Set(responses.map(routeOf));
  const placeholders: MockResponseRecord[] = [];

  for (const item of collectRequestsWithoutExamples(collection)) {
    const placeholder = placeholderForRequest(item);
    const route = routeOf(placeholder);
    if (!routes.has(route)) {
      routes.add(route);
      placeholders.push(placeholder);
    }
  }

  return placeholders;
};

export {
  collectCollectionExamples,
  copyExampleToMockResponse,
  buildMockResponsesFromExamples,
  buildPlaceholderResponses,
  isUntouchedPlaceholder
};
