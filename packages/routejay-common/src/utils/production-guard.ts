import { ExtendableEnvironment, getInheritedEnvironments } from './environment-inheritance';

/**
 * The environments the user marked as production. A collection's environment is known by the collection's
 * folder and its own name (its uid changes on every start); a global one by its uid, which comes from its file.
 */
export interface ProductionMarks {
  collections: Record<string, string[]>;
  globals: string[];
}

// One key per folder whatever the system's separators and letter case. On Linux two folders that differ only
// in letter case share a key: at worst Routejay asks once more than it should.
export const productionFolderKey = (folder: string): string => folder.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

const withAncestors = <E extends ExtendableEnvironment>(environments: E[] | undefined, environment: E): E[] => [
  environment,
  ...getInheritedEnvironments({ environments: environments || [], environment }).inheritedEnvironments
];

/** Whether an environment of a collection is marked, or inherits its values from a marked one. */
export const isProductionEnvironment = ({ marks, folder, environments, environment }: {
  marks: ProductionMarks | null | undefined;
  folder: string | undefined;
  environments?: ExtendableEnvironment[];
  environment: ExtendableEnvironment | null | undefined;
}): boolean => {
  const names = folder && marks?.collections?.[productionFolderKey(folder)];
  if (!names || !names.length || !environment) return false;
  return withAncestors(environments, environment).some(({ name }) => names.includes(name));
};

/** The uid of a global environment and of those it inherits from: what a send carries to be checked. */
export const getGlobalEnvironmentUids = ({ globalEnvironments, activeGlobalEnvironmentUid }: {
  globalEnvironments?: ExtendableEnvironment[];
  activeGlobalEnvironmentUid?: string | null;
}): string[] => {
  const active = activeGlobalEnvironmentUid && globalEnvironments?.find((environment) => environment?.uid === activeGlobalEnvironmentUid);
  return active ? withAncestors(globalEnvironments, active).map(({ uid }) => uid) : [];
};

export const hasProductionGlobal = (marks: ProductionMarks | null | undefined, uids: string[] | undefined): boolean =>
  Boolean(uids?.some((uid) => marks?.globals?.includes(uid)));

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

// Strings and comments may hold any word, and a field may be called `mutation`: only the outermost level counts.
const hasMutation = (query: string): boolean => {
  const code = query.replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\r\n])*"|#[^\r\n]*/g, ' ');
  let depth = 0;
  for (const token of code.match(/[{}()]|[A-Za-z_]\w*/g) || []) {
    if (token === '{' || token === '(') depth += 1;
    else if (token === '}' || token === ')') depth -= 1;
    else if (depth === 0 && token === 'mutation') return true;
  }
  return false;
};

const graphqlQueryOf = (data: unknown): string | null => {
  let body = data;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  const query = (body as { query?: unknown } | null | undefined)?.query;
  return typeof query === 'string' && query.trim() ? query : null;
};

/**
 * Whether a request may change data on the server, judged by its method. A GraphQL request goes out as a POST
 * even to read, so there the query decides; one that cannot be read counts as a write.
 */
export const mayChangeData = ({ method, isGraphql = false, data }: { method?: string; isGraphql?: boolean; data?: unknown }): boolean => {
  if (READ_METHODS.has(String(method || 'GET').trim().toUpperCase())) return false;
  if (!isGraphql) return true;
  const query = graphqlQueryOf(data);
  return query === null || hasMutation(query);
};
