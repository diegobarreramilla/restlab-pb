/**
 * Talks to a Node.js process started with `--inspect`. Only ever to this computer: the address is made here, never taken
 * from what the port answers.
 */

const HOST = '127.0.0.1';
const TIMEOUT_MS = 5000;

const failure = (code) => Object.assign(new Error(code), { code });

/** Connects to the first process of the port. `{ send, on, close }`. */
const connectInspector = async (port, { fetchList = fetch, Socket = WebSocket } = {}) => {
  let target;
  try {
    const response = await fetchList(`http://${HOST}:${port}/json/list`, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
    target = (await response.json()).find(({ type }) => type === 'node');
  } catch (error) {
    throw failure('not-listening');
  }
  if (typeof target?.id !== 'string' || !/^[\w-]+$/.test(target.id)) throw failure('not-node');

  const socket = new Socket(`ws://${HOST}:${port}/${target.id}`);
  const waiting = new Map();
  const listeners = new Map();
  let lastId = 0;

  const end = () => {
    waiting.forEach(({ reject }) => reject(failure('closed')));
    waiting.clear();
  };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.close();
      reject(failure('not-listening'));
    }, TIMEOUT_MS);
    socket.addEventListener('open', () => resolve(clearTimeout(timer)));
    socket.addEventListener('error', () => {
      clearTimeout(timer);
      reject(failure('not-listening'));
    });
  });
  socket.addEventListener('close', end);
  socket.addEventListener('message', ({ data }) => {
    let message;
    try {
      message = JSON.parse(data);
    } catch (error) {
      // Something else than Node.js answers in that port.
    }
    if (!message || typeof message !== 'object') return socket.close();
    if (!message.id) return listeners.get(message.method)?.(message.params);
    const { resolve, reject } = waiting.get(message.id) || {};
    waiting.delete(message.id);
    if (message.error) reject?.(Object.assign(failure('refused'), { detail: message.error.message }));
    else resolve?.(message.result);
  });

  const send = (method, params) => new Promise((resolve, reject) => {
    if (socket.readyState !== 1) return reject(failure('closed'));
    lastId++;
    waiting.set(lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
  return { send, on: (method, listener) => listeners.set(method, listener), close: () => socket.close() };
};

module.exports = { connectInspector, failure };
