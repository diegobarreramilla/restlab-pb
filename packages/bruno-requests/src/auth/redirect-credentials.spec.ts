import { stripRedirectCredentials } from './redirect-credentials';

const headers = {
  'Cookie': 'session=secret',
  'Authorization': 'Bearer secret',
  'Proxy-Authorization': 'Basic secret',
  'X-Api-Key': 'secret',
  'X-Amz-Date': '20261228T000000Z',
  'Accept': '*/*'
};

const follow = (from: string, to: string, forward: boolean) => {
  const requestConfig: any = { headers: { ...headers }, apiKeyHeaderName: 'x-api-key' };
  const stripped = stripRedirectCredentials(requestConfig, from, to, forward);
  return { stripped, requestConfig };
};

describe('stripRedirectCredentials', () => {
  it('sends nothing of the first host to another one', () => {
    const { stripped, requestConfig } = follow('https://a.test/x', 'https://b.test/x', false);

    expect(requestConfig.headers).toEqual({ Accept: '*/*' });
    expect(requestConfig.__skipRequestSigning).toBe(true);
    expect(stripped).toBe(true);
  });

  it('forwards Authorization and the API key when the request says so, but never the cookies nor a signature', () => {
    const { stripped, requestConfig } = follow('https://a.test/x', 'https://b.test/x', true);

    expect(Object.keys(requestConfig.headers)).toEqual(['Authorization', 'Proxy-Authorization', 'X-Api-Key', 'Accept']);
    expect(requestConfig.__skipRequestSigning).toBe(true);
    expect(stripped).toBe(false);
  });

  it('keeps everything on the same origin', () => {
    const { requestConfig } = follow('https://a.test/x', 'https://a.test/y', false);

    expect(requestConfig.headers).toEqual(headers);
    expect(requestConfig.__skipRequestSigning).toBeUndefined();
  });

  it('keeps the cookies when the same host moves to https, and drops them when it leaves it', () => {
    expect(follow('http://a.test/x', 'https://a.test/x', false).requestConfig.headers.Cookie).toBe('session=secret');
    expect(follow('https://a.test/x', 'http://a.test/x', false).requestConfig.headers.Cookie).toBeUndefined();
  });
});
