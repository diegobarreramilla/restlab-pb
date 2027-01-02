const TIMEOUT_MS = 15000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_NOTES_LENGTH = 20000;

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const SECURITY_MARK = /<!--\s*routejay:security\s*-->/i;
const MINIMUM_VERSION_MARK = /<!--\s*routejay:minimum-version\s+(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*-->/i;
const MARKS = /<!--\s*routejay:[^>]*-->\s*/gi;

const parseVersion = (text) => {
  const match = VERSION.exec(String(text || '').trim());
  if (!match) return null;
  return { numbers: match.slice(1, 4).map(Number), prerelease: match[4] || null, text: `${match[1]}.${match[2]}.${match[3]}${match[4] ? `-${match[4]}` : ''}` };
};

// Semantic version order: numbers first, then a version without a prerelease tag above one with it.
const compareVersions = (a, b) => {
  for (let i = 0; i < 3; i++) {
    if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] - b.numbers[i];
  }
  if (a.prerelease === b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;
  return a.prerelease.localeCompare(b.prerelease, 'en', { numeric: true });
};

const readCappedJson = async (response) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) throw new Error('UPDATES_UNREADABLE');
    chunks.push(Buffer.from(chunk));
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('UPDATES_UNREADABLE');
  }
};

/** Reads a list of releases: one GET without following redirects, given up after a while or past a size. */
const readReleases = async (url, { fetchImpl = fetch, accept }) => {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: accept },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'error'
    });
  } catch {
    throw new Error('UPDATES_UNREACHABLE');
  }
  if (!response.ok) throw new Error(`UPDATES_UNAVAILABLE (${response.status})`);
  return readCappedJson(response);
};

/**
 * The releases newer than `currentVersion`, newest first. Prereleases count only for someone already on one.
 * `urlOf` gives the page where a person gets a release. `mustUpdate` holds when one of them sets a minimum version above the installed one.
 */
const summarizeReleases = (entries, currentVersion, urlOf) => {
  const current = parseVersion(currentVersion);
  if (!current || !Array.isArray(entries)) throw new Error('UPDATES_UNREADABLE');

  const releases = entries
    .filter((entry) => entry && !entry.draft && (!entry.prerelease || current.prerelease))
    .map((entry) => {
      const version = parseVersion(entry.tag_name);
      if (!version || compareVersions(version, current) <= 0) return null;
      const body = typeof entry.body === 'string' ? entry.body : '';
      const minimum = parseVersion(MINIMUM_VERSION_MARK.exec(body)?.[1]);
      return {
        version,
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : version.text,
        publishedAt: typeof entry.published_at === 'string' ? entry.published_at : null,
        notes: body.replace(MARKS, '').trim().slice(0, MAX_NOTES_LENGTH),
        url: urlOf(entry),
        security: SECURITY_MARK.test(body),
        minimum
      };
    })
    .filter(Boolean)
    .sort((a, b) => compareVersions(b.version, a.version));

  const mustUpdate = releases.some(({ minimum }) => minimum && compareVersions(current, minimum) < 0);
  return {
    currentVersion: current.text,
    mustUpdate,
    releases: releases.map(({ version, minimum, ...release }) => ({ ...release, version: version.text }))
  };
};

module.exports = { parseVersion, readReleases, summarizeReleases };
