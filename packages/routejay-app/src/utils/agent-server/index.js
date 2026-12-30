import { resolveEnvironmentInheritance } from '@routejay/common/utils';
import { flattenItems, getTreePathFromCollectionToItem } from 'utils/collections';

const REPORTED_TYPES = ['http-request', 'graphql-request'];

export const isFailure = (response) => Boolean(response) && (Boolean(response.error) || (typeof response.status === 'number' && response.status >= 400));

// A request that failed before it left (an invalid URL, say) has no send time; it ranks below every send.
const sentAt = (item) => {
  const timestamp = item.requestSent?.timestamp;
  if (typeof timestamp === 'number' && Number.isFinite(timestamp)) return timestamp;
  if (timestamp instanceof Date) return timestamp.getTime();
  return 0;
};

/**
 * Across the open collections, the HTTP or GraphQL request whose latest response is a failure (a network
 * error, or a status of 400 or more), sent most recently. It reads each request's own response, so a
 * cleared timeline does not hide a failure, and a request sent again with success no longer counts.
 */
export const findLastFailure = (collections = []) => {
  let found = null;
  for (const collection of collections) {
    for (const item of flattenItems(collection.items || [])) {
      if (!REPORTED_TYPES.includes(item.type) || !isFailure(item.response)) continue;
      const time = sentAt(item);
      if (!found || time > found.time) found = { collection, item, time };
    }
  }
  return found ? { collection: found.collection, item: found.item } : null;
};

/** The open HTTP or GraphQL request with this uid, with its collection; null when there is none. */
export const findAgentRequest = (collections = [], requestId) => {
  for (const collection of collections) {
    const item = flattenItems(collection.items || []).find((candidate) => candidate.uid === requestId);
    if (item) return REPORTED_TYPES.includes(item.type) ? { collection, item } : null;
  }
  return null;
};

// cyrb53: a short, stable digest; it tells two versions apart, it protects nothing.
const digest = (text) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

/**
 * What a send of `item` is made from, as the app holds it: the request with its unsaved changes, its folders
 * and collection settings (headers, auth, scripts, variables), bruno.json, the active environment with the
 * ones it inherits from, the global variables and the collection's and workspace's .env values. The agent
 * server re-sends a request only while this is what the user last sent, so an agent that edits these files
 * cannot redirect a send or add a secret to it. Code that scripts load from other files is not covered.
 */
export const sendFingerprint = (collection, item, globalVariables = null) => {
  // A folder's unsaved changes replace its root whole.
  const folders = getTreePathFromCollectionToItem(collection, item)
    .filter((node) => node.type === 'folder')
    .map((folder) => folder.draft || folder.root || null);
  const environments = collection.environments || [];
  const active = environments.find((env) => env.uid === collection.activeEnvironmentUid);
  const environment = active ? resolveEnvironmentInheritance({ environments, targetEnvironment: active, merge: true }) : null;
  return digest(JSON.stringify({
    request: item.draft?.request || item.request || null,
    settings: item.draft?.settings || item.settings || null,
    folders,
    root: collection.draft?.root || collection.root || null,
    config: collection.draft?.routejayConfig || collection.routejayConfig || null,
    environment: environment ? environment.variables : null,
    globals: globalVariables,
    dotEnv: collection.dotEnvFiles || null,
    processEnv: collection.processEnvVariables || null,
    workspaceProcessEnv: collection.workspaceProcessEnvVariables || null
  }));
};

/**
 * Where the agent's send of a request stands, once its uid (`ownUid`) is known: `waiting`, `done` (received,
 * with the request as sent and the server log lines in), `cancelled` by the user, or `replaced` by another
 * send of the same request.
 */
export const sendProgress = (item, ownUid) => {
  if (!ownUid) return 'waiting';
  if (item.requestUid === null) return 'cancelled';
  if (item.requestUid !== ownUid) return 'replaced';
  // The response can arrive before the event that records the request as sent; a network error may have none.
  const sentRecorded = item.requestSentUid === ownUid || Boolean(item.response?.error);
  return item.requestState === 'received' && sentRecorded && item.serverLogs?.status !== 'collecting' ? 'done' : 'waiting';
};

/** A response as a few words for the screen: its status, or that it failed or never came. */
export const responseOutcome = (response, t) => {
  if (!response) return t('AGENT_SERVER.OUTCOME_NONE');
  if (response.error) return t('AGENT_SERVER.OUTCOME_ERROR');
  return [response.status, response.statusText].filter(Boolean).join(' ') || t('AGENT_SERVER.OUTCOME_NONE');
};

/**
 * How to add the server to each agent, with the URL and the token filled in: a command for Claude Code, a
 * block of config.toml for Codex, and the mcp.json entry that Cursor and most other MCP clients read.
 */
export const agentCommands = ({ url, token }) => ({
  claudeCode: `claude mcp add --transport http routejay ${url} --header "Authorization: Bearer ${token}"`,
  codex: `[mcp_servers.routejay]\nurl = "${url}"\nhttp_headers = { "Authorization" = "Bearer ${token}" }`,
  mcpJson: JSON.stringify({ mcpServers: { routejay: { url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2)
});

// The names agents give when they open a session, as people know them.
const AGENT_NAMES = [
  [/^claude[-_ ]?code/i, 'Claude Code'],
  [/^codex/i, 'Codex'],
  [/^cursor/i, 'Cursor'],
  [/^(vscode|visual studio code)/i, 'VS Code'],
  [/^opencode/i, 'OpenCode'],
  [/^windsurf/i, 'Windsurf'],
  [/^zed/i, 'Zed']
];

/** The agent's name for the screen; null when it did not give one. */
export const agentDisplayName = (name) => {
  if (typeof name !== 'string' || !name) return null;
  const known = AGENT_NAMES.find(([pattern]) => pattern.test(name));
  return known ? known[1] : name;
};

/**
 * Where the server stands, in one word: `off`; `error` (it could not start); `waiting` (listening, no agent
 * has called lately); or `connected` (an agent called lately).
 */
export const agentServerState = (status) => {
  if (!status?.enabled) return 'off';
  if (!status.running) return 'error';
  return status.agent ? 'connected' : 'waiting';
};

const formatTime = (timestamp) => new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * The server's state for the screen: `state` as `agentServerState` gives it, `detail` (a word or the agent's
 * name, for the title bar; null while off) and `line` (a sentence).
 */
export const describeAgentServer = (status, t) => {
  const state = agentServerState(status);
  switch (state) {
    case 'connected': {
      const agent = agentDisplayName(status.agent.name) || t('AGENT_CONNECT.AN_AGENT');
      return { state, detail: agent, line: t('AGENT_CONNECT.CONNECTED_LINE', { agent, time: formatTime(status.agent.lastCallAt) }) };
    }
    case 'waiting':
      return {
        state,
        detail: t('AGENT_CONNECT.WAITING'),
        line: t('AGENT_CONNECT.WAITING_LINE', { url: status.url, count: status.agentActiveMinutes })
      };
    case 'error':
      return {
        state,
        detail: t('AGENT_CONNECT.NOT_RUNNING'),
        line: t(status.error === 'port-in-use' ? 'AGENT_SERVER.PORT_IN_USE' : 'AGENT_SERVER.START_FAILED', { port: status.port })
      };
    default:
      return { state, detail: null, line: t('AGENT_CONNECT.OFF_LINE') };
  }
};

/** The token as shown on screen: enough to tell two apart, not enough to use. */
export const maskToken = (token) => (typeof token === 'string' && token.length > 8 ? `${'•'.repeat(8)}${token.slice(-4)}` : '••••');
