import { findItemInCollection, getTreePathFromCollectionToItem, mergeHeaders } from 'utils/collections';

/**
 * Helpers for the server log lines shown next to a response.
 */

const SOURCE_EXTENSIONS = 'js|mjs|cjs|jsx|ts|tsx|py|java|kt|cs|go|rb|php|rs|ex|exs|scala|swift';

// Each pattern captures the reported path and the line number, in the shapes common stack traces use:
// Node and most others (`src/users.js:42:7`), Python (`File "/app/main.py", line 42`) and .NET (`Users.cs:line 42`).
const LOCATION_PATTERNS = [
  new RegExp(`File "([^"]+\\.py)", line (\\d+)`, 'g'),
  new RegExp(`((?:[A-Za-z]:)?[\\w.@/\\\\-]*\\.cs):line (\\d+)`, 'g'),
  new RegExp(`((?:[A-Za-z]:)?[\\w.@/\\\\-]*\\.(?:${SOURCE_EXTENSIONS})):(\\d+)(?::\\d+)?`, 'g')
];

/**
 * Splits a line into plain text and code locations, so a location can be shown as something to open.
 * Locations inside dependencies are left as text: they are not the user's code.
 */
export const splitCodeLocations = (text) => {
  const found = [];
  for (const pattern of LOCATION_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(text))) {
      const start = match.index;
      const end = start + match[0].length;
      if (found.some((other) => start < other.end && end > other.start)) continue;
      if (/node_modules|site-packages|<anonymous>|^node:|^internal\//.test(match[1])) continue;
      found.push({ start, end, path: match[1], line: Number(match[2]) });
    }
  }
  found.sort((a, b) => a.start - b.start);

  const parts = [];
  let cursor = 0;
  for (const location of found) {
    if (location.start > cursor) parts.push({ text: text.slice(cursor, location.start) });
    parts.push({ text: text.slice(location.start, location.end), location: { path: location.path, line: location.line } });
    cursor = location.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
};

const ERROR_WORDS = /\b(error|exception|fatal|traceback|panic|unhandled|critical)\b|^\s+at\s|^\s+File "/i;

/** Whether a line looks like part of an error, so it can stand out. */
export const isErrorLine = (text) => ERROR_WORDS.test(text);

const requestOf = (item) => item.draft?.request || item.request;

/**
 * Adds the request id header to the copies of a request that are about to be sent, unless the request
 * already sends one of its own, from itself, a folder or the collection. Returns whether it was added.
 * Both copies carry it because the main process takes the headers from the item inside the collection
 * tree. The saved request is never touched: only the copies that go out.
 */
export const addRequestIdHeader = (collectionCopy, itemCopy, headerName, requestId) => {
  const request = requestOf(itemCopy);
  if (!request || !headerName || !requestId) return false;
  const lowerName = headerName.toLowerCase();
  const sentHeaders = mergeHeaders(collectionCopy, request, getTreePathFromCollectionToItem(collectionCopy, itemCopy));
  if (sentHeaders.some((header) => String(header.name).toLowerCase() === lowerName)) return false;

  const header = { uid: `server-logs-${requestId}`, name: headerName, value: requestId, enabled: true };
  const treeItem = findItemInCollection(collectionCopy, itemCopy.uid);
  for (const target of new Set([request, treeItem && requestOf(treeItem)])) {
    if (target) target.headers = [...(Array.isArray(target.headers) ? target.headers : []), header];
  }
  return true;
};

/** The translation key for an error code from the main process; the caller passes a fallback for a new one. */
export const serverLogErrorKey = (error) => `SERVER_LOGS.ERROR_${String(error).toUpperCase().replace(/-/g, '_')}`;

/** The lines to show: all of them, or only the ones that mention this request when that is asked for. */
export const visibleServerLogLines = (serverLogs, onlyThisRequest) => {
  const lines = serverLogs?.lines || [];
  return onlyThisRequest && serverLogs?.matchedCount > 0 ? lines.filter((line) => line.matched) : lines;
};
