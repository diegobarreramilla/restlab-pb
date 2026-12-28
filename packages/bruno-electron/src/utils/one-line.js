/**
 * A text from a collection as one line of a question to the user. A line break, or a mark that changes the direction
 * of the text, could make the question look as if it asked about something else.
 */
const oneLine = (text) => String(text ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '\uFFFD');

module.exports = { oneLine };
