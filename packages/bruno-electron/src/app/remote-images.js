/**
 * Images and videos of other servers in the app's own window (a collection's documentation can carry them).
 * Loading one tells that server the user's address and when the collection was opened, so none is loaded until
 * the user asks for it. The permission covers those exact addresses and lasts until the app closes.
 */

const HELD_TYPES = ['image', 'media'];
const MAX_URLS_PER_REQUEST = 500;

const parseHttpUrl = (url) => {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed : null;
  } catch (error) {
    return null;
  }
};

const createRemoteImageGate = () => {
  const allowedUrls = new Set();
  const allowedRequestIds = new Set();

  return {
    allow(urls) {
      if (!Array.isArray(urls)) return;
      urls.slice(0, MAX_URLS_PER_REQUEST).forEach((url) => {
        const parsed = parseHttpUrl(url);
        if (parsed) allowedUrls.add(parsed.href);
      });
    },

    /** Whether to hold back a request, as described by Electron's `webRequest`. */
    holds({ id, url, resourceType, webContents }) {
      if (!HELD_TYPES.includes(resourceType)) return false;
      // An HTML answer shown as a page and the embedded apps are `webview` guests: the user chose to run them.
      if (!webContents || webContents.isDestroyed() || webContents.getType() !== 'window') return false;

      const target = parseHttpUrl(url);
      if (!target) return false;
      // In development the app itself is served over http.
      if (target.origin === parseHttpUrl(webContents.getURL())?.origin) return false;

      // A redirect keeps the id of the request that was allowed.
      if (allowedRequestIds.has(id)) return false;
      if (!allowedUrls.has(target.href)) return true;
      allowedRequestIds.add(id);
      return false;
    }
  };
};

module.exports = { createRemoteImageGate };
