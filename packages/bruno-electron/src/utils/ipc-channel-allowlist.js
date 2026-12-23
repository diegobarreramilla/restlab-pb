/**
 * The channels the renderer may invoke or send on. Main-process events that travel through ipcMain
 * (`main:collection-opened`, `main:renderer-ready`, `internal:*`…) carry trusted arguments from the main
 * process itself; a script injected into the renderer must not be able to fire them.
 */
const RENDERER_CHANNEL_PREFIXES = ['renderer:', 'grpc:', 'terminal:', 'datastore:', 'menu:'];

// Request-side channels that predate the prefixes, and the few `main:*` handlers the renderer calls.
const RENDERER_CHANNELS = new Set([
  'send-http-request',
  'cancel-http-request',
  'fetch-gql-schema',
  'clear-oauth2-cache',
  'main:cache-clear',
  'main:force-quit',
  'main:complete-quit-flow',
  'main:open-api-spec'
]);

const isRendererChannel = (channel, { benchmarkEnabled = false } = {}) => {
  if (typeof channel !== 'string') return false;
  if (RENDERER_CHANNELS.has(channel)) return true;
  if (benchmarkEnabled && channel.startsWith('benchmark:')) return true;
  return RENDERER_CHANNEL_PREFIXES.some((prefix) => channel.startsWith(prefix));
};

module.exports = { isRendererChannel };
