import { flattenItems } from 'utils/collections';

const REPORTED_TYPES = ['http-request', 'graphql-request'];

const isFailure = (response) => Boolean(response) && (Boolean(response.error) || (typeof response.status === 'number' && response.status >= 400));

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

/** How to add the server to each agent, with the URL and the token filled in. */
export const agentCommands = ({ url, token }) => ({
  claudeCode: `claude mcp add --transport http restlab ${url} --header "Authorization: Bearer ${token}"`,
  codex: `[mcp_servers.restlab]\nurl = "${url}"\nhttp_headers = { "Authorization" = "Bearer ${token}" }`
});

/** The token as shown on screen: enough to tell two apart, not enough to use. */
export const maskToken = (token) => (typeof token === 'string' && token.length > 8 ? `${'•'.repeat(8)}${token.slice(-4)}` : '••••');
