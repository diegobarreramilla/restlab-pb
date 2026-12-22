import { isCredentialHeaderName, isDataChangingMethod, looksLikeCredentialName } from './index';

describe('security probe rules', () => {
  it('knows the headers that carry a credential, by name or by a credential word in it', () => {
    const credentials = ['Authorization', 'cookie', 'X-API-Key', ' x-csrf-token ', 'Api-Key', 'X-Auth-Token', 'x-access-token', 'X-XSRF-TOKEN', 'Private-Token', 'X-Session-Token', 'X-Client-Secret', 'X-Signature'];
    expect(credentials.filter((name) => !isCredentialHeaderName(name))).toEqual([]);
    expect(['Proxy-Authorization', 'Accept', 'X-Tenant', 'X-Author', 'Monkey', 'Content-Type', '', undefined, 3].filter(isCredentialHeaderName)).toEqual([]);
  });

  it('knows variable and query names that carry a credential, in any naming style', () => {
    expect(['accessToken', 'api_key', 'apiKey', 'key', 'sessionId', 'password', 'clientSecret', 'JWT', 'refresh-token', 'sig'].filter((name) => !looksLikeCredentialName(name))).toEqual([]);
    expect(['userId', 'host', 'baseUrl', 'keyboard', 'author', 'tokenizer', 'expand', 'designer'].filter(looksLikeCredentialName)).toEqual([]);
  });

  it('asks before any method that is not a plain read, custom ones included', () => {
    expect(['post', 'PUT', 'Patch', 'DELETE', 'MOVE', 'PROPPATCH', 'MKCOL', 'LOCK', 'PURGE'].every(isDataChangingMethod)).toBe(true);
    expect(['GET', 'head', 'OPTIONS', '', undefined].some(isDataChangingMethod)).toBe(false);
  });
});
