const timeOf = (entry) => new Date(entry.timestamp).getTime();

/**
 * Splits the last hop of a request into the phases the network layer marked in its timeline
 * (`phase` on the entries): DNS, connection, TLS, waiting for the headers and downloading the body.
 * A reused connection has no DNS, connection or TLS phase. Returns null when the hop did not finish
 * or there is nothing to split.
 */
export const responseTimings = (timeline) => {
  if (!Array.isArray(timeline)) return null;

  const startIndex = timeline.findLastIndex((entry) => entry.phase === 'start');
  if (startIndex < 0) return null;

  const hop = timeline.slice(startIndex);
  const marked = (phase) => hop.find((entry) => entry.phase === phase);
  const complete = marked('complete');
  if (!complete) return null;

  const start = timeOf(hop[0]);
  const segments = [];
  let cursor = start;
  const until = (key, entry) => {
    if (!entry) return;
    const end = timeOf(entry);
    segments.push({ key, ms: Math.max(0, end - cursor) });
    cursor = Math.max(cursor, end);
  };

  until('dns', marked('dns'));
  until('connect', marked('connected'));
  until('tls', marked('tls'));
  until('wait', marked('headers'));
  until('download', complete);

  return segments.length > 1 ? { total: Math.max(0, timeOf(complete) - start), segments } : null;
};
