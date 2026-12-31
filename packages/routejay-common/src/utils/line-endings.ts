/**
 * Gives `content` the line ending that most lines of `previous` have. The serializers always write LF, so a file
 * that git or an editor left in CRLF would otherwise show every line as changed after saving one of them.
 */
export const keepLineEndings = (content: string, previous: string): string => {
  const lines = previous.split('\n').length - 1;
  const crlfLines = previous.split('\r\n').length - 1;

  return crlfLines > lines - crlfLines ? content.replace(/\r?\n/g, '\r\n') : content;
};
