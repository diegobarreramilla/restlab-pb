jest.mock('electron', () => ({ app: { getVersion: () => '1.0.0' }, ipcMain: { handle: jest.fn() } }));
jest.mock('../store/preferences', () => ({ preferencesUtil: { isStrictNetworkEnabled: () => false } }));

const { checkForUpdates, summarizeReleases, RELEASES_URL } = require('./updates');

const RELEASES = 'https://github.com/diegobarreramilla/routejay-pb/releases';
const release = (tag, extra = {}) => ({ tag_name: tag, name: `Routejay ${tag}`, body: '', html_url: `${RELEASES}/tag/${tag}`, published_at: '2027-01-10T10:00:00Z', ...extra });

const jsonResponse = (value, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  body: (async function* () { yield Buffer.from(JSON.stringify(value)); })()
});

describe('summarizeReleases', () => {
  it('keeps only versions newer than the installed one, newest first', () => {
    const summary = summarizeReleases([release('v1.0.1'), release('v0.9.0'), release('v1.2.0'), release('v1.0.0')], '1.0.0');
    expect(summary.releases.map(({ version }) => version)).toEqual(['1.2.0', '1.0.1']);
    expect(summary.currentVersion).toBe('1.0.0');
    expect(summary.mustUpdate).toBe(false);
  });

  it('skips drafts, and prereleases unless a prerelease is installed', () => {
    const entries = [release('v1.1.0-beta.1', { prerelease: true }), release('v1.3.0', { draft: true })];
    expect(summarizeReleases(entries, '1.0.0').releases).toEqual([]);
    expect(summarizeReleases(entries, '1.1.0-alpha.2').releases.map(({ version }) => version)).toEqual(['1.1.0-beta.1']);
  });

  it('reads the security and minimum-version marks and hides them from the notes', () => {
    const body = '<!-- routejay:security -->\n<!-- routejay:minimum-version 1.0.2 -->\n## Fixed\n- A secret could reach the log.';
    const [entry] = summarizeReleases([release('v1.0.2', { body })], '1.0.0').releases;
    expect(entry.security).toBe(true);
    expect(entry.notes).toBe('## Fixed\n- A secret could reach the log.');
    expect(summarizeReleases([release('v1.0.2', { body })], '1.0.0').mustUpdate).toBe(true);
    expect(summarizeReleases([release('v1.0.3'), release('v1.0.2', { body })], '1.0.2').mustUpdate).toBe(false);
  });

  it('links only to the repository releases page', () => {
    const [entry] = summarizeReleases([release('v1.1.0', { html_url: 'https://example.com/fake' })], '1.0.0').releases;
    expect(entry.url).toBe(RELEASES);
  });

  it('refuses an answer that is not a list of releases', () => {
    expect(() => summarizeReleases({ message: 'Not Found' }, '1.0.0')).toThrow('UPDATES_UNREADABLE');
  });
});

describe('checkForUpdates', () => {
  const options = (fetchImpl, strict = false) => ({ fetchImpl, isStrictNetworkEnabled: () => strict, currentVersion: '1.0.0' });

  it('asks GitHub for the releases and nothing else', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(jsonResponse([release('v1.1.0')]));
    const result = await checkForUpdates(options(fetchImpl));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(RELEASES_URL);
    expect(RELEASES_URL).toBe('https://api.github.com/repos/diegobarreramilla/routejay-pb/releases?per_page=30');
    expect(result.releases[0].version).toBe('1.1.0');
    expect(typeof result.checkedAt).toBe('string');
  });

  it('makes no request in strict network mode', async () => {
    const fetchImpl = jest.fn();
    await expect(checkForUpdates(options(fetchImpl, true))).rejects.toThrow('STRICT_NETWORK');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports an unreachable or failing GitHub with a code', async () => {
    await expect(checkForUpdates(options(jest.fn().mockRejectedValue(new Error('ENOTFOUND'))))).rejects.toThrow('UPDATES_UNREACHABLE');
    await expect(checkForUpdates(options(jest.fn().mockResolvedValue(jsonResponse({}, 503))))).rejects.toThrow('UPDATES_UNAVAILABLE (503)');
  });
});

describe('getReleaseSource', () => {
  const { getReleaseSource, RELEASES_URL } = require('./updates');

  it('reads Routejay\'s GitHub releases by default', () => {
    const source = getReleaseSource({});
    expect(source.releasesUrl).toBe(RELEASES_URL);
    expect(source.downloadUrl('1.2.0')).toBe('https://github.com/diegobarreramilla/routejay-pb/releases/download/v1.2.0');
  });

  it('points both at a test server', () => {
    const source = getReleaseSource({ ROUTEJAY_UPDATE_SERVER: 'http://127.0.0.1:8099/' });
    expect(source.releasesUrl).toBe('http://127.0.0.1:8099/releases');
    expect(source.downloadUrl('1.2.0')).toBe('http://127.0.0.1:8099/download/v1.2.0');
  });
});
