const path = require('node:path');
const workerpool = require('workerpool');

const WORKER_FILE = path.join(__dirname, 'reader-worker.js');
// Two, so that a small project does not wait for a huge one.
const MAX_WORKERS = 2;
// Room for the largest amount of source code that is read of one project, with its copies without comments.
const MAX_MEMORY_MB = 2048;
// A thread takes about as long to load as a medium project to read, and a file saved is often followed by another.
const IDLE_MS = 60 * 1000;

let pool = null;
let running = 0;
let idleTimer = null;

const closeProjectReader = async () => {
  clearTimeout(idleTimer);
  const closing = pool;
  pool = null;
  await closing?.terminate(true);
};

// Reading a big project takes seconds of processor, in which the main process would answer nothing.
const runInThread = async (method, projectPath) => {
  clearTimeout(idleTimer);
  pool ??= workerpool.pool(WORKER_FILE, {
    maxWorkers: MAX_WORKERS,
    workerType: 'thread',
    workerThreadOpts: { resourceLimits: { maxOldGenerationSizeMb: MAX_MEMORY_MB } }
  });
  running += 1;
  try {
    return await pool.exec(method, [projectPath]);
  } finally {
    running -= 1;
    if (!running) idleTimer = setTimeout(closeProjectReader, IDLE_MS);
  }
};

const readProjectRoutes = (projectPath) => runInThread('readProjectRoutes', projectPath);
const inspectProject = (projectPath) => runInThread('inspectProject', projectPath);

module.exports = { readProjectRoutes, inspectProject, closeProjectReader };
