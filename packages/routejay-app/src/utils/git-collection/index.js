import { flattenItems } from 'utils/collections/index';
import { normalizePath } from 'utils/common/path';
import i18n from 'src/i18n';

const joinPath = (root, relativePath) => normalizePath(`${root.replace(/[\\/]+$/, '')}/${relativePath}`);

/**
 * What a changed file is to the user: the request it holds when it is one, and its path inside the collection.
 * Git reports paths relative to the repository, which may be larger than the collection.
 */
export const describeRepositoryFile = (collection, overview, repositoryPath) => {
  const absolutePath = joinPath(overview.gitRootPath, repositoryPath);
  const item = flattenItems(collection.items).find((candidate) => candidate.pathname && normalizePath(candidate.pathname) === absolutePath);
  const prefix = overview.collectionPrefix ? `${overview.collectionPrefix}/` : '';
  const pathInCollection = repositoryPath.startsWith(prefix) ? repositoryPath.slice(prefix.length) : repositoryPath;
  return { name: item?.name || pathInCollection.split('/').pop(), pathInCollection, item: item || null };
};

/** The path Git uses for a collection item, relative to the repository. */
export const repositoryPathOfItem = (overview, item) => {
  const root = normalizePath(overview.gitRootPath).replace(/\/+$/, '');
  const pathname = normalizePath(item.pathname);
  return pathname.startsWith(`${root}/`) ? pathname.slice(root.length + 1) : null;
};

const ENTRY_KINDS = { headers: 'GIT.KIND_HEADER', params: 'GIT.KIND_PARAMETER', vars: 'GIT.KIND_VARIABLE', assertions: 'GIT.KIND_ASSERTION' };
const FIELD_NAMES = {
  url: 'GIT.FIELD_URL',
  method: 'GIT.FIELD_METHOD',
  body: 'GIT.FIELD_BODY',
  auth: 'GIT.FIELD_AUTH',
  name: 'GIT.FIELD_NAME',
  seq: 'GIT.FIELD_POSITION',
  tags: 'GIT.FIELD_TAGS',
  docs: 'GIT.FIELD_DOCS',
  tests: 'GIT.FIELD_TESTS',
  script: 'GIT.FIELD_SCRIPT',
  settings: 'GIT.FIELD_SETTINGS'
};
const METHOD_BLOCKS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace', 'connect', 'http', 'graphql', 'grpc', 'ws'];

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * A field label from the blame (`http.headers[Accept]`, `get.url`, `headers.Accept`) in words: "Header Accept", "URL".
 * Both file formats name the same thing differently, so both spellings map to one wording.
 */
export const describeBlameField = (field) => {
  const listEntry = /(?:^|\.)([A-Za-z:]+)\[(.+)\]$/.exec(field);
  if (listEntry) {
    const kind = ENTRY_KINDS[listEntry[1].split(':')[0]];
    return kind ? `${i18n.t(kind)} ${listEntry[2]}` : `${capitalize(listEntry[1])} ${listEntry[2]}`;
  }

  const segments = field.split('.');
  const [block] = segments[0].split(':');
  if (segments.length > 1 && ENTRY_KINDS[block]) {
    return `${i18n.t(ENTRY_KINDS[block])} ${segments.slice(1).join('.')}`;
  }

  const meaningful = segments.filter((segment, index) => !(index === 0 && [...METHOD_BLOCKS, 'info', 'meta'].includes(segment)));
  const words = meaningful.map((segment) => {
    const known = FIELD_NAMES[segment.split(':')[0]];
    return known ? i18n.t(known) : capitalize(segment.replace(/[:_-]/g, ' '));
  });
  return words.join(' ') || capitalize(field);
};

/**
 * Drops the rows that only exist because of the file's structure (`http`, `http.headers`): a row is kept when
 * no other row sits inside it.
 */
export const leafBlameFields = (fields) =>
  fields.filter(({ field }) => !fields.some((other) => other.field !== field && (other.field.startsWith(`${field}.`) || other.field.startsWith(`${field}[`))));

/**
 * Places commits (newest first, each with its parents) on lanes, the way a Git graph is drawn. For each commit:
 * - `lane`: the column of its node;
 * - `from`: lanes whose line arrives at the node from the row above;
 * - `through`: lanes whose line passes this row without touching the node;
 * - `to`: lanes its lines leave towards, one per parent, in the row below.
 * A lane keeps its column for as long as it is alive, so the lines only bend at a branch or a merge.
 */
export const layoutCommitGraph = (commits) => {
  const lanes = [];
  let laneCount = 0;

  const freeLane = () => {
    const free = lanes.indexOf(null);
    return free === -1 ? lanes.length : free;
  };

  const rows = commits.map((commit) => {
    const from = lanes.reduce((found, hash, index) => (hash === commit.hash ? [...found, index] : found), []);
    const lane = from.length ? from[0] : freeLane();
    const through = lanes.reduce((found, hash, index) => (hash && hash !== commit.hash ? [...found, index] : found), []);

    from.forEach((index) => {
      lanes[index] = null;
    });

    const to = commit.parents.map((parent, parentIndex) => {
      const existing = lanes.indexOf(parent);
      if (existing !== -1) {
        return existing;
      }
      // The first parent continues in the commit's own lane; any other parent opens a lane of its own.
      const target = parentIndex === 0 ? lane : freeLane();
      lanes[target] = parent;
      return target;
    });

    while (lanes.length && lanes[lanes.length - 1] === null) {
      lanes.pop();
    }
    laneCount = Math.max(laneCount, lane + 1, ...through.map((index) => index + 1), ...to.map((index) => index + 1));

    return { commit, lane, from, through, to };
  });

  return { rows, laneCount };
};

const HOST_NAMES = { 'github.com': 'GitHub', 'gitlab.com': 'GitLab', 'bitbucket.org': 'Bitbucket', 'dev.azure.com': 'Azure DevOps' };

/**
 * The project a remote address points at, for showing where the collection is connected: the service, and the
 * owner and repository. An address that is not a hosted repository (a folder, a private server) is shown as is.
 */
export const describeRemote = (remoteUrl) => {
  if (!remoteUrl) {
    return null;
  }
  const hosted = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@/]+@)?([^/:]+\.[^/:]+)[/:](.+?)(?:\.git)?\/?$/i.exec(remoteUrl);
  if (!hosted) {
    return { service: null, host: null, project: remoteUrl };
  }
  const host = hosted[1].toLowerCase();
  return { service: HOST_NAMES[host] || host, host, project: hosted[2] };
};

const CONFLICT_PART_NAMES = {
  'name': 'GIT.PART_NAME',
  'seq': 'GIT.PART_POSITION',
  'tags': 'GIT.PART_TAGS',
  'request.method': 'GIT.PART_METHOD',
  'request.url': 'GIT.PART_URL',
  'request.params': 'GIT.PART_PARAMETERS',
  'request.headers': 'GIT.PART_HEADERS',
  'request.auth': 'GIT.PART_AUTH',
  'request.body': 'GIT.PART_BODY',
  'request.vars': 'GIT.PART_VARIABLES',
  'request.script': 'GIT.PART_SCRIPTS',
  'request.assertions': 'GIT.PART_ASSERTIONS',
  'request.tests': 'GIT.PART_TESTS',
  'request.docs': 'GIT.PART_DOCS',
  'settings': 'GIT.PART_SETTINGS',
  'examples': 'GIT.PART_EXAMPLES'
};

/** The name of a request part as the app calls it elsewhere. */
export const describeConflictPart = (key) => (CONFLICT_PART_NAMES[key] ? i18n.t(CONFLICT_PART_NAMES[key]) : key);

/**
 * The side to start each part on: a part only one side changed takes that side, a part both changed is left
 * for the user to decide.
 */
export const suggestConflictChoices = (parts) =>
  Object.fromEntries(parts.filter((part) => part.changedBy !== 'both').map((part) => [part.key, part.changedBy]));
