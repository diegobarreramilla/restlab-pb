import { decodeBase64Utf8, formatResponse } from 'utils/common';
import { MAX_RENDERABLE_RESPONSE_BYTES } from 'utils/common/constants';

/**
 * A big response is readable at once: its first part is shown right away, and the whole of it only when the
 * user asks, since drawing it can hold the window for seconds.
 */

export const LARGE_RESPONSE_BYTES = 10 * 1024 * 1024;
const PREVIEW_BYTES = 1024 * 1024;
// Each byte takes four characters in the hex view.
const HEX_PREVIEW_BYTES = 256 * 1024;

export const isLargeResponse = (size) => size > LARGE_RESPONSE_BYTES;

/** Whether the whole response can be drawn if the user asks for it. */
export const canShowWholeResponse = (size) => size <= MAX_RENDERABLE_RESPONSE_BYTES;

/** The first part of a base64 body in the chosen format, as `{ text, bytes }`. */
export const previewLargeResponse = (dataBuffer, format) => {
  if (!dataBuffer || !format) return { text: '', bytes: 0 };
  const bytes = format === 'hex' ? HEX_PREVIEW_BYTES : PREVIEW_BYTES;
  // Four characters carry three bytes, so the cut falls between groups.
  const start = dataBuffer.slice(0, Math.floor(bytes / 3) * 4);
  if (format === 'base64') return { text: start, bytes };
  if (format === 'hex') return { text: formatResponse(null, start, 'hex'), bytes };

  // The cut can split the last character.
  const text = decodeBase64Utf8(start).replace(/\uFFFD$/, '');
  // JSON is formatted token by token, so a cut body formats as well as a whole one. The formatters of the other
  // languages need the whole text.
  return { text: format === 'json' ? formatResponse(text, start, 'json') : text, bytes };
};
