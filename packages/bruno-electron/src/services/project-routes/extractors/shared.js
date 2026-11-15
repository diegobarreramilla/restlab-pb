/**
 * Helpers shared by the readers that find routes in source code. A reader takes the source files of a
 * project (`{ path, content }`, paths relative to the project and with forward slashes) and returns the
 * routes it could read: `{ method, path, file, line, name?, incomplete? }`, with paths in OpenAPI syntax.
 */

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

const lineAt = (content, index) => {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
};

/** Joins pieces of a path with exactly one slash between them and one at the start. */
const joinPaths = (...parts) => {
  const joined = parts
    .filter((part) => typeof part === 'string' && part.length)
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
  return `/${joined}`;
};

// Comments hold examples and disabled code that would be read as routes.
const withoutComments = (content, { hash = false } = {}) => {
  const blank = (match) => match.replace(/[^\n]/g, ' ');
  let cleaned = content.replace(/\/\*[\s\S]*?\*\//g, blank);
  cleaned = hash ? cleaned.replace(/(^|\s)#[^\n]*/g, blank) : cleaned.replace(/(^|[^:'"`\\])\/\/[^\n]*/g, blank);
  return cleaned;
};

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { HTTP_METHODS, lineAt, joinPaths, withoutComments, escapeRegExp };
