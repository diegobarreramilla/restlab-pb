/**
 * What runs inside the server while a request is traced. It is sent as text, so it uses nothing from outside itself.
 *
 * Node.js announces each request before the server's own code gets it. From there on, everything that request starts
 * carries its record with it, so other requests at the same time, and the timers of the server, stay out of it.
 */

const NAME = '__routejayTrace';
const HOT_BINDING = '__routejayHot';
// Watching a place costs some microseconds each time: one inside a long loop is let go once it is known to run.
const HOT_WEIGHT = 2000;

const install = function (get, forgetAfterMs, hotWeight) {
  if (globalThis.__NAME__) globalThis.__NAME__.stop();
  const { AsyncLocalStorage } = get('async_hooks');
  const channel = get('diagnostics_channel');
  const current = new AsyncLocalStorage();
  const runs = [];
  const emitters = [];
  let isOver = false;
  const weights = new Map();

  // The places of the code that are running now, the innermost first.
  const stackNow = () => {
    const { prepareStackTrace, stackTraceLimit } = Error;
    try {
      Error.stackTraceLimit = 100;
      Error.prepareStackTrace = (error, sites) => sites.map((site) => ({ url: site.getScriptNameOrSourceURL(), line: site.getLineNumber(), column: site.getColumnNumber() - 1 }));
      const { stack } = new Error();
      return Array.isArray(stack) ? stack.filter(({ url }) => url && !url.startsWith('node:')) : [];
    } catch (error) {
      return [];
    } finally {
      Error.prepareStackTrace = prepareStackTrace;
      Error.stackTraceLimit = stackTraceLimit;
    }
  };
  // What comes from the connection, such as the end of a body, is told outside of what the request started.
  const follow = (emitter, run) => {
    const { emit } = emitter;
    const followed = function (...args) {
      return isOver ? emit.apply(this, args) : current.run(run, () => emit.apply(this, args));
    };
    Object.defineProperty(emitter, 'emit', { configurable: true, writable: true, enumerable: false, value: followed });
    emitters.push(() => {
      if (emitter.emit === followed) delete emitter.emit;
    });
  };

  const onStart = ({ request, response }) => {
    if (runs.length >= 50) return current.enterWith(undefined);
    const run = { method: request.method, url: request.url, hits: [], seen: new Set(), stack: [], answeredAt: null, isDone: false };
    runs.push(run);
    current.enterWith(run);
    follow(request, run);
    follow(response, run);
    // Said while the call that sends the answer is still running.
    response.prependOnceListener('prefinish', () => {
      run.stack = stackNow();
      run.answeredAt = run.hits.length;
    });
    response.prependOnceListener('close', () => {
      run.isDone = true;
    });
  };
  const hit = (id) => {
    const run = current.getStore();
    // What is not of a request is let go later, since the request may still need it.
    const weight = (weights.get(id) || 0) + (run ? 10 : 1);
    if (weight >= hotWeight && weights.get(id) < hotWeight) globalThis.__HOT__?.(String(id));
    weights.set(id, weight);
    if (!run || run.isDone || run.seen.has(id)) return;
    run.seen.add(id);
    run.hits.push(id);
  };
  const stop = () => {
    isOver = true;
    emitters.forEach((restore) => restore());
    channel.unsubscribe('http.server.request.start', onStart);
    current.disable();
    clearTimeout(timer);
    delete globalThis.__NAME__;
    delete globalThis.__HOT__;
  };
  // If Routejay goes away without saying so, nothing stays behind.
  const timer = setTimeout(stop, forgetAfterMs);
  timer.unref();

  channel.subscribe('http.server.request.start', onStart);
  Object.defineProperty(globalThis, '__NAME__', {
    configurable: true,
    enumerable: false,
    value: { hit, stop, read: () => JSON.stringify(runs.map(({ method, url, hits, stack, answeredAt }) => ({ method, url, hits, stack, answeredAt }))) }
  });
  return true;
};

const installExpression = (forgetAfterMs) =>
  `(${install.toString().replaceAll('__NAME__', NAME).replaceAll('__HOT__', HOT_BINDING)})(process.getBuiltinModule ? process.getBuiltinModule.bind(process) : require, ${Number(forgetAfterMs)}, ${HOT_WEIGHT})`;
// Always false, so the server never stops there.
const hitCondition = (id) => `globalThis.${NAME}?.hit(${Number(id)}),false`;
const collectExpression = `(() => { const trace = globalThis.${NAME}; if (!trace) return null; const all = trace.read(); trace.stop(); return all; })()`;

module.exports = { HOT_BINDING, installExpression, hitCondition, collectExpression };
