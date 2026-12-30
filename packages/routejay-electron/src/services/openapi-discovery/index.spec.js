const { discoverDescription, CANDIDATE_PATHS } = require('./index');

const description = JSON.stringify({ openapi: '3.0.0', info: { title: 'T', version: '1' }, paths: { '/users': { get: {} } } });

const serverWith = (pages) => {
  const asked = [];
  const fetchText = async (url) => {
    asked.push(new URL(url).pathname);
    const body = pages[new URL(url).pathname];
    return body === undefined ? { status: 404, body: 'Not Found' } : { status: 200, body };
  };
  return { asked, fetchText };
};

describe('discoverDescription', () => {
  it('finds the description at the first address that has one and asks no further', async () => {
    const { asked, fetchText } = serverWith({ '/openapi.json': description });

    const result = await discoverDescription({ baseUrl: 'http://localhost:8000/some/path', fetchText });

    expect(result.url).toBe('http://localhost:8000/openapi.json');
    expect(Object.keys(result.spec.paths)).toEqual(['/users']);
    expect(asked).toEqual(['/openapi.json']);
  });

  it('reads a description written in YAML', async () => {
    const { fetchText } = serverWith({ '/openapi.yaml': 'openapi: 3.0.0\npaths:\n  /ping:\n    get: {}\n' });

    const result = await discoverDescription({ baseUrl: 'http://localhost:8000', fetchText });

    expect(Object.keys(result.spec.paths)).toEqual(['/ping']);
  });

  it('skips pages that are not a description, such as the documentation page itself', async () => {
    const { fetchText } = serverWith({ '/openapi.json': '<html>docs</html>', '/swagger.json': '{"hello":"world"}', '/api-docs': description });

    const result = await discoverDescription({ baseUrl: 'http://localhost:8000', fetchText });

    expect(result.url).toBe('http://localhost:8000/api-docs');
  });

  it('says so when no address has one, after trying each once', async () => {
    const { asked, fetchText } = serverWith({});

    expect(await discoverDescription({ baseUrl: 'http://localhost:8000', fetchText })).toEqual({ error: 'not-found' });
    expect(asked).toEqual(CANDIDATE_PATHS);
  });

  it('stops at once when the server does not answer', async () => {
    const fetchText = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));

    expect(await discoverDescription({ baseUrl: 'http://localhost:8000', fetchText })).toEqual({ error: 'unreachable' });
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it('refuses anything that is not an http address', async () => {
    const fetchText = jest.fn();

    expect(await discoverDescription({ baseUrl: 'file:///etc/passwd', fetchText })).toEqual({ error: 'invalid-url' });
    expect(await discoverDescription({ baseUrl: '{{host}}', fetchText })).toEqual({ error: 'invalid-url' });
    expect(fetchText).not.toHaveBeenCalled();
  });
});
