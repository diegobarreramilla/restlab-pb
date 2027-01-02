/** What to tell first about an answer, from what the server ran to give it. */

/** The name of a file, with its folder when the name alone says nothing. */
export const shortFileName = (file) => {
  const parts = file.split('/');
  return parts.slice(/^(\+?(index|page|route|layout|server))\./.test(parts[parts.length - 1]) ? -2 : -1).join('/');
};

/** The key of the sentence that goes before the line that decided an answer. */
export const sentenceOf = (status, { why }) => {
  if (why === 'passed') return status === 404 ? 'NO_ROUTE' : status >= 400 ? 'NOT_YOURS' : 'ANSWERED_AFTER';
  if (why === 'last') return status >= 400 ? 'REJECTED_AFTER' : 'ANSWERED_AFTER';
  if (status >= 500) return why === 'threw' ? 'FAILED_AT' : 'ERROR_FROM';
  return status >= 400 ? 'REJECTED_AT' : 'ANSWERED_FROM';
};

/**
 * The one thing to look at first: `{ text, place }`, with the key of its sentence and the line it speaks of, or null when
 * there is nothing to point at. `isSeen` is whether what the server ran is known.
 */
export const summaryOf = ({ status, end, isSeen = false }) => {
  if (status >= 400) return end ? { text: sentenceOf(status, end), place: end } : { text: isSeen ? 'STATUS_NOT_YOURS' : 'STATUS_ONLY', status };
  return end ? { text: sentenceOf(status, end), place: end } : null;
};
