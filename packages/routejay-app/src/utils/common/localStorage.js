export const SIDEBAR_WIDTH_KEY = 'routejay.leftSidebarWidth';
export const SIDEBAR_COLLAPSED_KEY = 'routejay.sidebarCollapsed';

/**
 * Read a value from localStorage with a fallback and optional parsing function.
 * @param {string} key - The localStorage key.
 * @param {*} fallback - The fallback value if key is not found.
 * @param {function} [parse] - The parse function to convert the stored string to the target type.
 * @returns {*} The read value or fallback.
 */
export const getLocalStorageValue = (key, fallback, parse) => {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored === null) {
      return fallback;
    }
    return parse ? parse(stored) : stored;
  } catch (err) {
    return fallback;
  }
};

// Data the app can rebuild or do without, cleared in this order when the storage is full
const EXPENDABLE_KEY_PREFIXES = ['persisted::', 'routejay.graphqlSchema', 'routejay.grpc.reflectionCache', 'routejay.grpc.protofileCache'];

const tryToWrite = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
    return null;
  } catch (err) {
    return err;
  }
};

/**
 * Write a value to localStorage. When the storage is full, caches are cleared until the value fits. Never throws.
 * @param {string} key - The localStorage key.
 * @param {*} value - The value to store.
 * @returns {boolean} Whether the value was stored.
 */
export const setLocalStorageValue = (key, value) => {
  let error = tryToWrite(key, value);

  for (const prefix of EXPENDABLE_KEY_PREFIXES) {
    if (error?.name !== 'QuotaExceededError') break;

    const expendable = Object.keys(window.localStorage).filter((k) => k.startsWith(prefix) && k !== key);
    if (!expendable.length) continue;

    expendable.forEach((k) => window.localStorage.removeItem(k));
    error = tryToWrite(key, value);
  }

  if (error) console.warn(`Could not store "${key}" in localStorage:`, error);
  return !error;
};
