/**
 * What a response status signals, for its colour: 'ok' for success (2xx), 'error' for client and server
 * errors (4xx, 5xx), null for the rest (informational, redirects, unknown), which stay neutral.
 */
export const statusSignal = (status) => {
  const code = Number(status);
  if (code >= 200 && code < 300) return 'ok';
  if (code >= 400 && code < 600) return 'error';
  return null;
};
