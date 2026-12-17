import { splitCodeLocations, isErrorLine, addRequestIdHeader, visibleServerLogLines } from './index';

const locationsOf = (text) => splitCodeLocations(text).filter((part) => part.location).map((part) => part.location);

describe('splitCodeLocations', () => {
  it('finds the location in a Node stack frame and keeps the rest of the line as text', () => {
    const parts = splitCodeLocations('    at getUser (/app/src/routes/users.js:42:7)');
    expect(parts.map((part) => part.text).join('')).toBe('    at getUser (/app/src/routes/users.js:42:7)');
    expect(locationsOf('    at getUser (/app/src/routes/users.js:42:7)')).toEqual([{ path: '/app/src/routes/users.js', line: 42 }]);
  });

  it('reads Python, .NET, Java and Windows paths', () => {
    expect(locationsOf('  File "/app/main.py", line 18, in read_user')).toEqual([{ path: '/app/main.py', line: 18 }]);
    expect(locationsOf('   at Api.Users.Get() in /src/Api/UsersController.cs:line 31')).toEqual([{ path: '/src/Api/UsersController.cs', line: 31 }]);
    expect(locationsOf('\tat com.acme.UserController.get(UserController.java:57)')).toEqual([{ path: 'UserController.java', line: 57 }]);
    expect(locationsOf('at C:\\work\\api\\src\\users.ts:9:3')).toEqual([{ path: 'C:\\work\\api\\src\\users.ts', line: 9 }]);
  });

  it('leaves frames from dependencies and the runtime as plain text', () => {
    expect(locationsOf('    at Layer.handle (/app/node_modules/express/lib/router/layer.js:95:5)')).toEqual([]);
    expect(locationsOf('    at process.processTicksAndRejections (node:internal/process/task_queues:95:5)')).toEqual([]);
    expect(locationsOf('  File "/usr/lib/python3/site-packages/fastapi/routing.py", line 1, in run')).toEqual([]);
  });

  it('returns the line as one plain part when there is no location', () => {
    expect(splitCodeLocations('GET /users 500 12ms')).toEqual([{ text: 'GET /users 500 12ms' }]);
  });
});

describe('isErrorLine', () => {
  it('spots errors and stack frames but not ordinary lines', () => {
    expect(isErrorLine('Error: user not found')).toBe(true);
    expect(isErrorLine('Traceback (most recent call last):')).toBe(true);
    expect(isErrorLine('    at getUser (/app/src/users.js:42:7)')).toBe(true);
    expect(isErrorLine('GET /users 200 4ms')).toBe(false);
    expect(isErrorLine('errorsCount=0 terrorist')).toBe(false);
  });
});

describe('addRequestIdHeader', () => {
  it('adds the header to the draft that is sent and leaves the saved request alone', () => {
    const item = { request: { headers: [] }, draft: { request: { headers: [{ name: 'Accept', value: '*/*', enabled: true }] } } };
    expect(addRequestIdHeader(item, 'X-Request-Id', 'req-1')).toBe(true);
    expect(item.draft.request.headers.map((header) => [header.name, header.value])).toEqual([['Accept', '*/*'], ['X-Request-Id', 'req-1']]);
    expect(item.request.headers).toEqual([]);
  });

  it('keeps a request id the request already sends', () => {
    const item = { request: { headers: [{ name: 'x-request-id', value: 'mine', enabled: true }] } };
    expect(addRequestIdHeader(item, 'X-Request-Id', 'req-1')).toBe(false);
    expect(item.request.headers).toHaveLength(1);
  });

  it('adds it when the request has the header switched off', () => {
    const item = { request: { headers: [{ name: 'X-Request-Id', value: 'old', enabled: false }] } };
    expect(addRequestIdHeader(item, 'X-Request-Id', 'req-1')).toBe(true);
    expect(item.request.headers[1]).toMatchObject({ name: 'X-Request-Id', value: 'req-1', enabled: true });
  });

  it('does nothing without a header name', () => {
    const item = { request: { headers: [] } };
    expect(addRequestIdHeader(item, null, 'req-1')).toBe(false);
  });
});

describe('visibleServerLogLines', () => {
  const serverLogs = { matchedCount: 1, lines: [{ text: 'a', matched: false }, { text: 'b', matched: true }] };

  it('shows only the matched lines when asked and there are some', () => {
    expect(visibleServerLogLines(serverLogs, true).map((line) => line.text)).toEqual(['b']);
    expect(visibleServerLogLines(serverLogs, false)).toHaveLength(2);
    expect(visibleServerLogLines({ ...serverLogs, matchedCount: 0 }, true)).toHaveLength(2);
  });
});
