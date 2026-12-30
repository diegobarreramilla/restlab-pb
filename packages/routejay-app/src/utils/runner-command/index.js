import path from 'utils/common/path';
import { isWindowsOS } from 'utils/common/platform';

const RUNNABLE_TYPES = ['http-request', 'graphql-request'];

/** Whether the runner, of the app and of the terminal, can run a request: it has no gRPC or WebSocket, and needs a file. */
export const canRunnerRun = (item) => RUNNABLE_TYPES.includes(item?.type) && !item.isTransient && Boolean(item.pathname);

const quoted = (text) => {
  if (/^[\w./\\-]+$/.test(text)) return text;
  return isWindowsOS() ? `"${text}"` : `'${text.replace(/'/g, `'\\''`)}'`;
};

/** The command that runs these requests, in this order, from the folder of their collection. */
export const runnerCommandOf = ({ collection, items, environmentName }) => {
  const files = items.map((item) => {
    const file = path.relative(collection.pathname, item.pathname);
    // A name that starts with a dash would be read as an option.
    return quoted(file.startsWith('-') ? `./${file}` : file);
  });
  return ['routejay run', ...files, ...(environmentName ? ['--env', quoted(environmentName)] : [])].join(' ');
};
