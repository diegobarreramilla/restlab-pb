/**
 * Helpers shared by the readers that find routes in source code. A reader takes the source files of a
 * project (`{ path, content }`, paths relative to the project and with forward slashes) and returns the
 * routes it could read: `{ method, path, file, line, name?, incomplete?, sameAs? }`, with paths in OpenAPI syntax.
 * `sameAs` names another method that reaches the same code (`PUT` and `PATCH` of a Rails resource).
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

const CLOSERS = { '(': ')', '[': ']', '{': '}' };

const NEWLINE = 10;
const BACKSLASH = 92;
const BACKTICK = 96;

// The index just past the string that opens at `start`. One line only, except between backticks.
const skipString = (content, start) => {
  const quote = content.charCodeAt(start);
  for (let i = start + 1; i < content.length; i++) {
    const code = content.charCodeAt(i);
    if (code === BACKSLASH) i++;
    else if (code === quote) return i + 1;
    else if (code === NEWLINE && quote !== BACKTICK) return i;
  }
  return content.length;
};

/** The text inside the bracket that opens at `open`, and the index just past its pair; null when it never closes. */
const insideBrackets = (content, open) => {
  const pending = [];
  const next = /["'`()[\]{}]/g;
  next.lastIndex = open;
  for (let match = next.exec(content); match; match = next.exec(content)) {
    const char = match[0];
    if (char === '"' || char === '\'' || char === '`') next.lastIndex = skipString(content, match.index);
    else if (CLOSERS[char]) pending.push(CLOSERS[char]);
    else if (char === pending[pending.length - 1]) {
      pending.pop();
      if (!pending.length) return { text: content.slice(open + 1, match.index), end: match.index + 1 };
    }
  }
  return null;
};

/** Splits `a, f(b, c), [d, e]` at the commas that are not inside a bracket or a string. */
const splitArguments = (text) => {
  const pieces = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' || char === '\'' || char === '`') i = skipString(text, i) - 1;
    else if (CLOSERS[char]) depth++;
    else if (char === ')' || char === ']' || char === '}') depth--;
    else if (char === ',' && depth === 0) {
      pieces.push(text.slice(start, i));
      start = i + 1;
    }
  }
  pieces.push(text.slice(start));
  return pieces.map((piece) => piece.trim()).filter(Boolean);
};

/**
 * Blanks comments without touching the ones a string only seems to hold (`'/files/*'`). `line` lists what
 * starts a comment up to the end of the line; `block` says whether slash-star comments exist.
 */
const blankComments = (content, { line = ['//'], block = true } = {}) => {
  const next = new RegExp(['["\'`]', ...(block ? ['/\\*'] : []), ...line].join('|'), 'g');
  const pieces = [];
  let kept = 0;
  for (let match = next.exec(content); match; match = next.exec(content)) {
    if (match[0] !== '/*' && !line.includes(match[0])) {
      next.lastIndex = skipString(content, match.index);
      continue;
    }
    const close = match[0] === '/*' ? content.indexOf('*/', match.index + 2) : content.indexOf('\n', match.index);
    const end = close === -1 ? content.length : close + (match[0] === '/*' ? 2 : 0);
    pieces.push(content.slice(kept, match.index), content.slice(match.index, end).replace(/[^\n]+/g, (text) => ' '.repeat(text.length)));
    kept = end;
    next.lastIndex = end;
  }
  return pieces.length ? pieces.join('') + content.slice(kept) : content;
};

/** The value of an expression that is one plain string with nothing to work out inside; undefined otherwise. */
const plainString = (expression) => {
  const match = String(expression ?? '').trim().match(/^(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1$/);
  if (!match || (match[1] === '`' && match[2].includes('${'))) return undefined;
  return match[2].replace(/\\(.)/g, '$1');
};

/** `categories` -> `category`, the way Rails and Laravel name the parameter of a resource. */
const IRREGULAR = { people: 'person', children: 'child', men: 'man', women: 'woman', data: 'datum', media: 'medium', indices: 'index', statuses: 'status', aliases: 'alias', buses: 'bus', movies: 'movie', news: 'news', series: 'series' };
const singular = (word) => {
  const [, start, last] = word.match(/^(.*[_-])?([^_-]*)$/);
  const prefix = start || '';
  if (IRREGULAR[last]) return prefix + IRREGULAR[last];
  if (/ies$/.test(last)) return prefix + last.replace(/ies$/, 'y');
  if (/(ss|sh|ch|x|z)es$/.test(last)) return prefix + last.replace(/es$/, '');
  if (/(ss|us|is)$/.test(last)) return prefix + last;
  return prefix + last.replace(/s$/, '');
};

export { HTTP_METHODS, lineAt, joinPaths, withoutComments, escapeRegExp, insideBrackets, splitArguments, blankComments, plainString, singular };
