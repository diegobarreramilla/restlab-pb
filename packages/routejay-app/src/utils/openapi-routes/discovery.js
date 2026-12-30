import i18n from 'src/i18n';
import { buildRoutes, splitTypedUrl } from './index';

/**
 * The routes found by asking a server for its own OpenAPI description. A server is asked only when the
 * user picks "Look for routes on ..." in the URL bar, and what it answers is remembered until the app
 * closes, for every request that points at that server.
 */

// origin -> 'pending' | 'none' | { routes }
const servers = new Map();

/**
 * The server a typed URL points at, as an origin (`http://localhost:3000`), or null when it does not name
 * one yet. `resolve` fills in `{{variables}}`; an address without a scheme is taken as http, as when sending.
 */
export const serverOriginOf = (typedUrl, resolve = (text) => text) => {
  const { base } = splitTypedUrl(typedUrl);
  if (!base) return null;

  let server = base.includes('{{') ? resolve(base) : base;
  if (typeof server !== 'string' || !server || server.includes('{{')) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(server)) server = `http://${server}`;

  try {
    const parsed = new URL(server);
    return ['http:', 'https:'].includes(parsed.protocol) && parsed.hostname ? parsed.origin : null;
  } catch (error) {
    return null;
  }
};

export const hostOf = (origin) => origin.replace(/^[a-z]+:\/\//i, '');

const LOOKUP_FAILURES = {
  'not-found': (host) => i18n.t('ROUTES.LOOKUP_NOT_FOUND', { host }),
  'unreachable': (host) => i18n.t('ROUTES.LOOKUP_UNREACHABLE', { host }),
  'strict-network': () => i18n.t('ROUTES.LOOKUP_STRICT_NETWORK')
};

/** What to tell the user when asking a server gave no description. */
export const describeLookupFailure = (error, host) => (LOOKUP_FAILURES[error] || LOOKUP_FAILURES['not-found'])(host);

export const discoveredRoutes = (origin) => servers.get(origin)?.routes || [];
/** Whether asking this server is still something to offer. */
export const canLookFor = (origin) => Boolean(origin) && !servers.has(origin);

/**
 * Asks the server once. Resolves to `{ routes }` or `{ error }`. A server with no description is not
 * offered again; one that did not answer can be asked again later.
 */
export const lookForRoutes = async (origin, { ipc = window.ipcRenderer, collection } = {}) => {
  servers.set(origin, 'pending');
  let result;
  try {
    result = await ipc.invoke('renderer:discover-openapi-spec', { baseUrl: origin, collectionUid: collection?.uid, collectionPath: collection?.pathname });
  } catch (error) {
    result = { error: 'unreachable' };
  }

  const routes = result?.spec ? buildRoutes(result.spec, hostOf(origin)) : [];
  if (routes.length) {
    servers.set(origin, { routes });
    return { routes };
  }

  const error = result?.error || 'not-found';
  if (error === 'not-found') servers.set(origin, 'none');
  else servers.delete(origin);
  return { error };
};

export const forgetDiscoveredRoutes = () => servers.clear();
