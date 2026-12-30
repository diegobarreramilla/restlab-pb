const { createRemoteImageGate } = require('./remote-images');

const windowAt = (url, type = 'window') => ({ isDestroyed: () => false, getType: () => type, getURL: () => url });
const APP = windowAt('file:///opt/Routejay/resources/app/web/index.html');
const PIXEL = 'https://example.com/pixel.png';
const request = (overrides) => ({ id: 1, url: PIXEL, resourceType: 'image', webContents: APP, ...overrides });

describe('images of other servers in the main window', () => {
  it.each([['image'], ['media']])('holds back a remote %s nobody asked for', (resourceType) => {
    expect(createRemoteImageGate().holds(request({ resourceType }))).toBe(true);
  });

  it('holds back an address of this machine too: a document could call a local service', () => {
    expect(createRemoteImageGate().holds(request({ url: 'http://localhost:8080/restart' }))).toBe(true);
  });

  it.each([
    ['local files', { url: 'file:///collection/logo.png' }],
    ['embedded data', { url: 'data:image/png;base64,AAAA' }],
    ['other kinds of request', { resourceType: 'script' }],
    ['the app\'s own server in development', { url: 'http://localhost:3000/logo.png', webContents: windowAt('http://localhost:3000/') }],
    ['an HTML answer shown as a page', { webContents: windowAt('data:text/html,', 'webview') }],
    ['requests of no window', { webContents: undefined }]
  ])('leaves alone %s', (name, overrides) => {
    expect(createRemoteImageGate().holds(request(overrides))).toBe(false);
  });

  it('lets through only the addresses allowed, and where they redirect', () => {
    const gate = createRemoteImageGate();
    gate.allow([PIXEL]);
    expect(gate.holds(request({ id: 7 }))).toBe(false);
    expect(gate.holds(request({ id: 7, url: 'https://cdn.example.com/pixel.png' }))).toBe(false);
    expect(gate.holds(request({ id: 8, url: 'https://cdn.example.com/pixel.png' }))).toBe(true);
    expect(gate.holds(request({ id: 9, url: `${PIXEL}?user=1` }))).toBe(true);
  });

  it('ignores anything that is not a list of web addresses', () => {
    const gate = createRemoteImageGate();
    [undefined, PIXEL, [null, 3, 'nope', 'file:///etc/passwd']].forEach((value) => expect(() => gate.allow(value)).not.toThrow());
    expect(gate.holds(request())).toBe(true);
  });
});
