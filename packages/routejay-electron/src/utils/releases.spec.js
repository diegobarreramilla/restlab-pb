const { readReleases, summarizeReleases } = require('./releases');

const URL = 'https://updates.test/releases';
const answerWith = (body, init) => jest.fn(async () => new Response(body, init));

describe('readReleases', () => {
  it('asks once, for the accepted type and without following redirects', async () => {
    const fetchImpl = answerWith('[{"tag_name":"v1.0.1"}]');
    expect(await readReleases(URL, { fetchImpl, accept: 'application/json' })).toEqual([{ tag_name: 'v1.0.1' }]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(URL, expect.objectContaining({ headers: { Accept: 'application/json' }, redirect: 'error' }));
  });

  it('says whether the server was not reached, refused or answered something unreadable', async () => {
    await expect(readReleases(URL, { fetchImpl: jest.fn().mockRejectedValue(new Error('offline')) })).rejects.toThrow('UPDATES_UNREACHABLE');
    await expect(readReleases(URL, { fetchImpl: answerWith('no', { status: 503 }) })).rejects.toThrow('UPDATES_UNAVAILABLE (503)');
    await expect(readReleases(URL, { fetchImpl: answerWith('<html>') })).rejects.toThrow('UPDATES_UNREADABLE');
    await expect(readReleases(URL, { fetchImpl: answerWith(`"${'x'.repeat(2 * 1024 * 1024)}"`) })).rejects.toThrow('UPDATES_UNREADABLE');
  });
});

describe('summarizeReleases', () => {
  it('takes the page of each release from the caller', () => {
    const entries = [{ tag_name: 'v1.0.0' }, { tag_name: 'v1.2.0' }, { tag_name: 'v1.1.0' }];
    const { releases } = summarizeReleases(entries, '1.0.0', ({ tag_name: tag }) => `https://site.test/${tag}`);
    expect(releases.map(({ version, url }) => [version, url])).toEqual([['1.2.0', 'https://site.test/v1.2.0'], ['1.1.0', 'https://site.test/v1.1.0']]);
  });
});
