import { findCause, findCauseInBody, findCauseInLogs, findRequestId, localPortOf } from './index';

const lines = (text) => text.split('\n');

describe('the cause of a server error', () => {
  it('takes the root of a Java trace and the first line of the user\'s own code', () => {
    const trace = `2026-12-24 ERROR [http-nio-8080] o.a.c.c.C.[dispatcherServlet] : Servlet.service() threw exception
jakarta.servlet.ServletException: Request processing failed
    at org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:903)
Caused by: java.lang.NullPointerException: Cannot invoke "Customer.getId()" because "customer" is null
    at java.base/java.util.Objects.requireNonNull(Objects.java:233)
    at org.springframework.aop.Proxy.invoke(Proxy.java:12)
    at com.shop.OrderService.create(OrderService.java:42)
2026-12-24 INFO done`;
    expect(findCause(lines(trace))).toEqual({
      text: 'java.lang.NullPointerException: Cannot invoke "Customer.getId()" because "customer" is null',
      location: { path: 'OrderService.java', line: 42 }
    });
  });

  it('takes the exception after a Python trace, with the deepest frame outside the libraries', () => {
    const trace = `INFO: "POST /orders HTTP/1.1" 500 Internal Server Error
Traceback (most recent call last):
  File "/usr/lib/python3.12/site-packages/starlette/app.py", line 10, in app
    await call()
  File "/app/orders.py", line 31, in create
    total = price * qty
  File "/usr/lib/python3.12/site-packages/sqlalchemy/engine.py", line 99, in run
    raise error
sqlalchemy.exc.OperationalError: connection refused`;
    expect(findCause(lines(trace))).toEqual({
      text: 'sqlalchemy.exc.OperationalError: connection refused',
      location: { path: '/app/orders.py', line: 31 }
    });
  });

  it('takes a Node error and skips its dependencies', () => {
    const trace = `TypeError: Cannot read properties of undefined (reading 'id')
    at Layer.handle (/app/node_modules/express/lib/router/layer.js:95:5)
    at getUser (/app/src/users.js:42:7)`;
    expect(findCause(lines(trace))).toEqual({
      text: 'TypeError: Cannot read properties of undefined (reading \'id\')',
      location: { path: '/app/src/users.js', line: 42 }
    });
  });

  it('takes a Go panic', () => {
    expect(findCause(['goroutine 1', 'panic: runtime error: index out of range [3]', '\t/app/main.go:12 +0x1d'])).toEqual({
      text: 'panic: runtime error: index out of range [3]',
      location: { path: '/app/main.go', line: 12 }
    });
  });

  it('falls back to a line logged as an error, and says nothing when there is none', () => {
    expect(findCause(['INFO start', 'ERROR stock service unavailable']).text).toBe('ERROR stock service unavailable');
    expect(findCause(['INFO start', 'retrying after TimeoutError', 'GET /errors 200'])).toBeNull();
    expect(findCause([])).toBeNull();
  });

  it('looks first at the lines of this request', () => {
    const serverLogs = {
      matchedCount: 1,
      lines: [{ text: 'Error: of someone else', matched: false }, { text: 'Error: mine', matched: true }]
    };
    expect(findCauseInLogs(serverLogs).text).toBe('Error: mine');
    expect(findCauseInLogs(null)).toBeNull();
  });

  it('reads the error page of a server in development, and a stack in JSON', () => {
    const page = '<!DOCTYPE html><title>Error</title><body><pre>Error: no &quot;stock&quot;<br> &nbsp; &nbsp;at sell (/app/src/stock.js:8:3)</pre></body>';
    expect(findCauseInBody(page)).toEqual({ text: 'Error: no "stock"', location: { path: '/app/src/stock.js', line: 8 } });
    expect(findCauseInBody({ status: 500, trace: 'java.lang.IllegalStateException: closed\n\tat com.shop.A.b(A.java:3)' })).toEqual({
      text: 'java.lang.IllegalStateException: closed',
      location: { path: 'A.java', line: 3 }
    });
    expect(findCauseInBody('{"error":"internal"}')).toBeNull();
    expect(findCauseInBody(undefined)).toBeNull();
  });

  it('finds the id the server gave the request', () => {
    expect(findRequestId({ headers: { 'X-Request-Id': 'abc' } })).toEqual({ name: 'x-request-id', value: 'abc' });
    expect(findRequestId({ headers: { traceparent: `00-${'a'.repeat(32)}-${'b'.repeat(16)}-01` } }).value).toBe('a'.repeat(32));
    expect(findRequestId({ headers: {}, data: { traceId: 't-1' } })).toEqual({ name: 'traceId', value: 't-1' });
    expect(findRequestId({ headers: {}, data: 'boom' })).toBeNull();
  });

  it('knows the port of a local URL only', () => {
    expect(localPortOf('http://localhost:8080/a')).toBe(8080);
    expect(localPortOf('https://127.0.0.1/a')).toBe(443);
    expect(localPortOf('http://[::1]:3000')).toBe(3000);
    expect(localPortOf('https://api.example.com:8080')).toBeNull();
    expect(localPortOf('{{url}}/a')).toBeNull();
  });
});
