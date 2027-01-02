const { cloneDeep, get, set, unset, has } = jest.requireActual('lodash');

// The real store only works inside Electron. Tests that do not bring their own get this one, kept in memory.
class MemoryStore {
  constructor({ defaults = {} } = {}) {
    this.store = cloneDeep(defaults);
  }

  get(key, fallback) {
    return cloneDeep(get(this.store, key, fallback));
  }

  set(key, value) {
    if (typeof key === 'object') Object.assign(this.store, cloneDeep(key));
    else set(this.store, key, cloneDeep(value));
  }

  has(key) {
    return has(this.store, key);
  }

  delete(key) {
    unset(this.store, key);
  }

  clear() {
    this.store = {};
  }
}

module.exports = { __esModule: true, default: MemoryStore };
