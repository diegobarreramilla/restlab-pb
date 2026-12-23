const { isRendererChannel } = require('./ipc-channel-allowlist');

describe('isRendererChannel', () => {
  it('allows the renderer\'s own channels', () => {
    ['renderer:save-request', 'grpc:start-connection', 'terminal:input', 'datastore:get', 'menu:zoom-in',
      'send-http-request', 'main:force-quit', 'main:complete-quit-flow'].forEach((channel) => {
      expect(isRendererChannel(channel)).toBe(true);
    });
  });

  it('refuses events meant for the main process alone', () => {
    ['main:collection-opened', 'main:renderer-ready', 'main:workspaces-ready', 'main:apispec-opened',
      'internal:snapshot:reset', 'main:preferences-saved', 'anything', undefined, 42].forEach((channel) => {
      expect(isRendererChannel(channel)).toBe(false);
    });
  });

  it('allows benchmark channels only in a benchmark build', () => {
    expect(isRendererChannel('benchmark:drain')).toBe(false);
    expect(isRendererChannel('benchmark:drain', { benchmarkEnabled: true })).toBe(true);
  });
});
