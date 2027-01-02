const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');
const { randomUUID } = require('crypto');
const { readTracePoints, explainRun } = require('@routejay/io');
const { locateInProject } = require('../server-logs/locate');
const { connectInspector, failure } = require('./inspector');
const { HOT_BINDING, installExpression, hitCondition, collectExpression } = require('./recorder');

/**
 * Which code of the user's own server answered a request. Routejay connects just before sending and leaves right after, so
 * between sends the server runs as always. It never stops the server: each place it watches only notes that it was reached.
 */

const FORGET_AFTER_MS = 5 * 60 * 1000;
const START_TIMEOUT_MS = 8000;
// In Node.js 18, watching the constructor of a class with fields brings the whole server down.
const OLDEST_NODE = 20;
const MAX_POINTS = 25000;
const MAX_MAP_BYTES = 20 * 1024 * 1024;

const pathOf = (url) => {
  if (!url || url.startsWith('node:') || /[\\/]node_modules[\\/]/.test(url)) return null;
  if (url.startsWith('file://')) {
    try {
      return fileURLToPath(url);
    } catch (error) {
      return null;
    }
  }
  return path.isAbsolute(url) ? url : null;
};

/** The file of the project a script is. A server in a container says its own path, but one that is here and outside is another. */
const locate = (projectPath, reportedPath) => {
  const file = locateInProject(projectPath, reportedPath);
  if (!file) return null;
  try {
    return fs.realpathSync(reportedPath) === file ? file : null;
  } catch (error) {
    return file;
  }
};

/** The source map of a script: written in it, or in a file of the project beside it. */
const readSourceMap = (sourceMapURL, scriptFile, projectPath) => {
  if (!sourceMapURL) return null;
  try {
    const inline = /^data:application\/json[^,]*?(;base64)?,(.*)$/s.exec(sourceMapURL);
    if (inline) return inline[1] ? Buffer.from(inline[2], 'base64').toString('utf8') : decodeURIComponent(inline[2]);
    if (/^[a-z]+:/i.test(sourceMapURL) || !scriptFile) return null;
    const file = locateInProject(projectPath, path.relative(fs.realpathSync(projectPath), path.resolve(path.dirname(scriptFile), sourceMapURL)));
    return file && fs.statSync(file).size <= MAX_MAP_BYTES ? fs.readFileSync(file, 'utf8') : null;
  } catch (error) {
    return null;
  }
};

/** The file of the project a source of a script is, as `src/orders.js`, or null. */
const projectFileOf = (projectPath, reportedPath) => {
  if (/[\\/]node_modules[\\/]/.test(reportedPath)) return null;
  const file = locate(projectPath, reportedPath);
  return file ? path.relative(fs.realpathSync(projectPath), file).split(path.sep).join('/') : null;
};

const readText = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    return null;
  }
};

const pathAndQuery = (url) => {
  try {
    const { pathname, search } = new URL(url);
    return { full: `${pathname}${search}`, pathname };
  } catch (error) {
    return null;
  }
};

/** The one of the requests the server got that is this one. */
const findRun = (runs, { method, url }) => {
  const sent = pathAndQuery(url);
  if (!sent) return null;
  const same = runs.filter((run) => run.method === String(method).toUpperCase());
  return same.find((run) => run.url === sent.full) || same.find((run) => run.url.split('?')[0] === sent.pathname) || null;
};

const createCodeTracer = ({ connect = connectInspector, startTimeoutMs = START_TIMEOUT_MS } = {}) => {
  // hash and place of a script -> what was read of it, so only what changed is read again
  const known = new Map();
  const open = new Map();

  const readScript = async (session, script, projectPath) => {
    const reported = pathOf(script.url);
    const key = `${projectPath}\0${script.url}\0${script.hash}`;
    if (known.has(key)) return known.get(key);
    const { scriptSource } = await session.send('Debugger.getScriptSource', { scriptId: script.scriptId });
    const scriptFile = locate(projectPath, reported);
    const trace = readTracePoints({ source: scriptSource, sourceMap: readSourceMap(script.sourceMapURL, scriptFile, projectPath) });
    const files = trace?.sources.map(({ name }) => projectFileOf(projectPath, name === null ? reported : name.startsWith('file://') ? pathOf(name) || '' : path.resolve(path.dirname(reported), name)));
    // A map may leave out the text of the files it speaks of.
    trace?.sources.forEach((one, index) => {
      if (one.content === null && files[index]) one.content = readText(path.join(projectPath, files[index]));
    });
    const read = trace && files.some(Boolean) ? { trace, files } : null;
    if (known.size > 5000) known.clear();
    known.set(key, read);
    return read;
  };

  const watch = async (session, projectPath) => {
    const { result: version } = await session.send('Runtime.evaluate', { expression: 'process.versions.node', returnByValue: true });
    if (!(parseInt(version.value, 10) >= OLDEST_NODE)) throw failure('old-node');
    const found = [];
    session.on('Debugger.scriptParsed', (script) => {
      if (pathOf(script.url)) found.push(script);
    });
    // Only a `debugger` statement of the user's own code stops it here: without Routejay it would have gone on.
    session.on('Debugger.paused', ({ hitBreakpoints }) => {
      if (!hitBreakpoints?.length) session.send('Debugger.resume').catch(() => {});
    });
    await session.send('Debugger.enable');

    const inProject = found.filter((script) => locate(projectPath, pathOf(script.url)));
    const read = await Promise.all(inProject.map(async (script) => ({ script, read: await readScript(session, script, projectPath) })));
    const scripts = [];
    let count = 0;
    let isPartial = false;
    read.forEach(({ script, read: one }) => {
      if (!one) return;
      if (count + one.trace.points.length > MAX_POINTS) {
        isPartial = true;
        return;
      }
      scripts.push({ ...one, scriptId: script.scriptId, path: pathOf(script.url), first: count });
      count += one.trace.points.length;
    });
    if (!scripts.length) throw failure('other-project');

    const { exceptionDetails } = await session.send('Runtime.evaluate', { expression: installExpression(FORGET_AFTER_MS), includeCommandLineAPI: true, returnByValue: true });
    if (exceptionDetails) throw failure('old-node');
    await session.send('Runtime.enable');
    await session.send('Runtime.addBinding', { name: HOT_BINDING });
    const breakpoints = new Map();
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      const breakpointId = name === HOT_BINDING && breakpoints.get(Number(payload));
      if (breakpointId) session.send('Debugger.removeBreakpoint', { breakpointId }).catch(() => {});
    });
    const misplaced = new Set();
    await Promise.all(scripts.flatMap(({ scriptId, trace, files, first }) => trace.points.map(async ({ at, until, source }, index) => {
      if (!files[source]) return;
      const { breakpointId, actualLocation } = await session.send('Debugger.setBreakpoint', {
        location: { scriptId, lineNumber: at.line - 1, columnNumber: at.column },
        condition: hitCondition(first + index)
      }).catch((error) => {
        if (error.code === 'closed') throw error;
        return {};
      });
      breakpoints.set(first + index, breakpointId);
      // The engine moves it on when it cannot stop there: past the end, it would speak for other code.
      const line = actualLocation && actualLocation.lineNumber + 1;
      if (actualLocation && (line > until.line || (line === until.line && actualLocation.columnNumber >= until.column))) misplaced.add(first + index);
    })));
    return { scripts, misplaced, isPartial };
  };

  /** Gets ready for the next request. `{ traceId }`, or `{ error }`. */
  const start = async ({ projectPath, port }) => {
    let session;
    let timer;
    try {
      session = await connect(port);
      const late = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(failure('too-slow')), startTimeoutMs);
      });
      const watched = await Promise.race([watch(session, projectPath), late]);
      const traceId = randomUUID();
      open.set(traceId, { session, ...watched, forget: setTimeout(() => cancel(traceId), FORGET_AFTER_MS) });
      return { traceId };
    } catch (error) {
      session?.send('Runtime.evaluate', { expression: collectExpression }).catch(() => {}).finally(() => session.close());
      return { error: error.code || 'failed' };
    } finally {
      clearTimeout(timer);
    }
  };

  const take = async (traceId) => {
    const entry = open.get(traceId);
    if (!entry) return null;
    open.delete(traceId);
    clearTimeout(entry.forget);
    try {
      const { result } = await entry.session.send('Runtime.evaluate', { expression: collectExpression, returnByValue: true });
      return { ...entry, runs: JSON.parse(result.value || '[]') };
    } finally {
      entry.session.close();
    }
  };
  const cancel = (traceId) => take(traceId).catch(() => null);

  /** What the server ran for the request that was sent: `{ functions, end, isPartial }`, or `{ error }`. */
  const collect = async ({ traceId, method, url, status }) => {
    const taken = await take(traceId).catch(() => null);
    if (!taken) return { error: 'closed' };
    const run = findRun(taken.runs, { method, url });
    if (!run) return { error: 'not-received' };
    const hits = run.hits.filter((id) => !taken.misplaced.has(id));
    const answeredAt = run.answeredAt === null ? hits.length : run.hits.slice(0, run.answeredAt).filter((id) => !taken.misplaced.has(id)).length;
    const stack = run.stack.map(({ url: script, ...at }) => ({ ...at, path: pathOf(script) }));
    return { ...explainRun({ scripts: taken.scripts, hits, answeredAt, stack, status }), isPartial: taken.isPartial };
  };

  return { start, collect, cancel, closeAll: () => Promise.all([...open.keys()].map(cancel)) };
};

module.exports = { createCodeTracer, findRun };
