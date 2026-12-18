import { findPassiveSecurityFindings } from './index';

const kinds = findPassiveSecurityFindings;

describe('findPassiveSecurityFindings', () => {
  it('finds server evidence without returning its values', () => {
    const findings = findPassiveSecurityFindings({
      headers: { 'Server': 'nginx/1.27.0', 'X-Powered-By': 'Express' },
      body: 'Error: query failed\n    at getUser (/srv/api/src/users.js:42:7)\nSQLSTATE[23505] duplicate key\nAKIAABCDEFGHIJKLMNOP'
    });

    expect(findings).toEqual(['stack-trace', 'internal-path', 'sql-error', 'secret-in-response', 'server-version']);
    expect(JSON.stringify(findings)).not.toContain('nginx');
  });

  it('reads a JSON body the app stored already parsed', () => {
    expect(kinds({ body: { error: 'TypeError: x is undefined', stack: 'TypeError: x\n    at handler (/app/src/routes/users.ts:10:3)' } }))
      .toEqual(['stack-trace', 'internal-path']);
    expect(kinds({ body: { message: 'ERROR: syntax error at or near "FROM"', detail: 'postgres error 42601' } })).toEqual(['sql-error']);
    expect(kinds({ body: { key: '-----BEGIN PRIVATE KEY-----' } })).toEqual(['secret-in-response']);
  });

  it('finds Python tracebacks and Java exceptions', () => {
    expect(kinds({ body: 'Traceback (most recent call last):\n  File "app.py", line 3' })).toEqual(['stack-trace']);
    expect(kinds({ body: 'java.lang.NullPointerException: boom\n\tat com.acme.Users.find(Users.java:42)' })).toEqual(['stack-trace']);
    expect(kinds({ body: 'Error: boom\n    at /app/server.js:12:5' })).toEqual(['stack-trace', 'internal-path']);
  });

  it('finds wildcard CORS only when credentials are allowed too', () => {
    expect(kinds({ headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Credentials': 'true' } })).toEqual(['cors-credentials-wildcard']);
    expect(kinds({ headers: [{ name: 'access-control-allow-origin', value: '*' }, { name: 'access-control-allow-credentials', value: 'TRUE ' }] })).toEqual(['cors-credentials-wildcard']);
    expect(kinds({ headers: { 'Access-Control-Allow-Origin': '*' } })).toEqual([]);
    expect(kinds({ headers: { 'Access-Control-Allow-Origin': 'https://app.example', 'Access-Control-Allow-Credentials': 'true' } })).toEqual([]);
  });

  it('stays quiet for ordinary data', () => {
    expect(kinds({ headers: { Server: 'nginx' }, body: '{"ok":true}' })).toEqual([]);
    expect(kinds({ headers: { 'Server': 'AmazonS3', 'X-Powered-By': 'Next.js' } })).toEqual([]);
    expect(kinds({ headers: { 'X-Powered-By': 'PHP/8.2.1' } })).toEqual(['server-version']);
    expect(kinds({ headers: { 'X-Powered-By': 'ASP.NET 4.0' } })).toEqual(['server-version']);
    expect(kinds({ body: { url: 'https://example.com/a/b/c', token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefghijkl', note: 'meet at noon (room 4)' } })).toEqual([]);
    expect(kinds({ body: { errors: [], errorCount: 0 } })).toEqual([]);
    expect(kinds({ body: { error: 'Error: user not found' } })).toEqual([]);
    expect(kinds({ body: 42 })).toEqual([]);
  });

  it('stays fast on a long hostile body', () => {
    const started = Date.now();
    for (const body of ['at x ('.repeat(20000), ('at ' + 'a('.repeat(50) + ' ').repeat(800), ` ${'/a.b'.repeat(25000)}`, 'mysql '.repeat(20000)]) {
      findPassiveSecurityFindings({ body });
    }
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
