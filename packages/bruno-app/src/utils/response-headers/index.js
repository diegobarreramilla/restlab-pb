/** The value of one response header, by case-insensitive name, from any shape the app stores headers in. */
export const headerValue = (headers, name) => {
  if (!headers || typeof headers !== 'object') return null;
  const entries = Array.isArray(headers) ? headers.map((h) => (Array.isArray(h) ? h : [h?.name, h?.value])) : Object.entries(headers);
  const found = entries.find(([key]) => typeof key === 'string' && key.toLowerCase() === name);
  if (!found || found[1] === undefined || found[1] === null) return null;
  const value = Array.isArray(found[1]) ? found[1].join(', ') : String(found[1]);
  return value.trim() || null;
};
