/*
 * A generated snippet is copied and run, often straight in a terminal, and the request may come
 * from somebody else's collection. HTTPSnippet quotes most values, but not all of them, and the URL
 * is put back as the user wrote it after HTTPSnippet quoted it. Nothing in the request may end the
 * text it is printed in and become part of the command.
 */

const percentEncode = (text) =>
  [...text].map((char) => (/[^\x00-\x7f]/.test(char)
    ? encodeURIComponent(char)
    : `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)).join('');

// What ends, or runs code from, a text between each kind of quotes. PowerShell takes the
// typographic quotes for plain ones.
const BREAKS_OUT = {
  '\'': /['\\\r\n\u2018-\u201b]/g,
  '"': /["\\`\r\n\u201c-\u201e]|[$#](?=[({])/g,
  '': /['"\\`\s;&|<>(){}[\]$*!~\u2018-\u201e]/g
};

const openQuoteAt = (text, offset) => {
  for (let i = offset - 1; i >= 0 && !/\s/.test(text[i]); i--) {
    if (text[i] === '\'' || text[i] === '"') return text[i];
  }
  return '';
};

// `{{name}}` is left as it is: it is there to be replaced
const needsQuotes = (word) => word.replace(/\{\{[\w.-]+\}\}/g, '').search(BREAKS_OUT['']) !== -1;

// A shell command in pieces: text in single quotes, an escaped character, spaces, and words without quotes.
const SHELL_PIECES = /'[^']*'|\\[\s\S]|\s+|[^\s'\\]+/g;

/**
 * Changes the text of a shell command as `change` says. A text in quotes stays in them, and a word gets them
 * when it has something the shell would not take as it is.
 */
const changeShellText = (snippet, change) =>
  snippet.replace(SHELL_PIECES, (piece) => {
    if (piece[0] === '\\' || /^\s/.test(piece)) return piece;
    const isQuoted = piece[0] === '\'';
    const text = isQuoted ? piece.slice(1, -1) : piece;
    const changed = change(text);
    if (changed === text) return piece;
    return isQuoted || needsQuotes(changed) ? `'${changed.replaceAll('\'', '\'\\\'\'')}'` : changed;
  });

/** Prints the URL as the user wrote it, `printUrl(offset, text)`, where HTTPSnippet printed `printed`. */
export const replaceUrlText = (snippet, printed, printUrl, { target }) => {
  if (target === 'shell') {
    return changeShellText(snippet, (text) => text.replaceAll(printed, (match, offset) => printUrl(offset, text)));
  }
  return snippet.replaceAll(printed, (match, offset) => {
    const urlText = printUrl(offset, snippet);
    // A raw HTTP message is not run by anything, so it keeps the user's bytes
    return target === 'http' ? urlText : urlText.replace(BREAKS_OUT[openQuoteAt(snippet, offset)], percentEncode);
  });
};

/** Puts the `{{var}}` of the URL back, without the characters no variable name needs. */
export const restorePlaceholders = (snippet, unhash, { target }) => {
  const restore = (text) => text.replace(/routejay-var-hash--?\d+/g, (hash, offset) => {
    const placeholder = unhash(hash).replace(/['"\\`;&|<>()\r\n\u2018-\u201e]/g, '');
    return target === 'shell' || openQuoteAt(text, offset) ? placeholder : placeholder.replace(/\s/g, '');
  });
  // Once only: a variable may be named as the stand-in of another, which would then be put in as it is
  return target === 'shell' ? changeShellText(snippet, restore) : restore(snippet);
};

const withNames = (list, clean) => list?.map((entry) => ({ ...entry, name: clean(entry.name) }));

const oneLine = (text) => (typeof text === 'string' ? text.replace(/[\r\n]+/g, ' ') : text);

// Stand-ins survive HTTPSnippet's own quoting and are replaced once it is done.
const createShield = () => {
  const replacements = [];
  return {
    cover: (text, pattern, replacement) =>
      typeof text === 'string'
        ? text.replace(pattern, (char) => `routejayShield${replacements.push(replacement(char)) - 1}x`)
        : text,
    uncover: (snippet) => snippet.replace(/routejayShield(\d+)x/g, (match, index) => replacements[index] ?? match)
  };
};

/**
 * Prepares a HAR for a target that prints commands.
 * Returns the HAR to convert and `finish`, to apply to the snippet.
 */
export const secureHar = (har, { target, client }) => {
  if (target !== 'shell' && target !== 'powershell') {
    return { har, finish: (snippet) => snippet };
  }

  const secured = {
    ...har,
    method: har.method?.replace(/[^\w-]/g, ''),
    headers: har.headers?.map(({ name, value, ...rest }) => ({ ...rest, name: oneLine(name), value: oneLine(value) }))
  };

  if (target === 'shell') {
    if (client === 'httpie') {
      // HTTPie's names are printed without quotes
      const clean = (name) => name?.replace(BREAKS_OUT[''], '');
      secured.headers = withNames(secured.headers, clean);
      if (har.postData?.params) {
        secured.postData = { ...har.postData, params: withNames(har.postData.params, clean) };
      }
    }
    return { har: secured, finish: (snippet) => snippet };
  }

  const shield = createShield();
  const singleQuotes = /['\u2018-\u201b]/g;
  const coverUrl = (text) => shield.cover(text, singleQuotes, percentEncode);
  const coverSingleQuoted = (text) => shield.cover(text, singleQuotes, (char) => char + char);
  const coverDoubleQuoted = (text) => shield.cover(text, /[$"`\u201c-\u201e]/g, (char) => '`' + char);

  secured.url = coverUrl(har.url);
  secured.queryString = har.queryString?.map((param) => ({ ...param, name: coverUrl(param.name), value: coverUrl(param.value) }));
  secured.headers = secured.headers?.map((header) => ({
    ...header,
    name: coverDoubleQuoted(header.name),
    value: coverDoubleQuoted(header.value)
  }));
  if (har.postData) {
    secured.postData = { ...har.postData, text: coverSingleQuoted(har.postData.text) };
  }
  return { har: secured, finish: shield.uncover };
};
