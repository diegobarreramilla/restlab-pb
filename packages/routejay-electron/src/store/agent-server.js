const { default: Store } = require('electron-store');
const { newToken } = require('../services/agent-server');
const { encryptString, decryptString } = require('../utils/encryption');

/**
 * Whether the local MCP server for the user's agent is on, its port and its token. Off until the user turns
 * it on. The port stays the same across launches so the agent's configuration keeps working; the token
 * changes only when the user asks for a new one.
 */

const DEFAULT_PORT = 47811;

const isPort = (value) => Number.isInteger(value) && value >= 1024 && value <= 65535;

// The token opens the last failed request to whoever holds it, so on disk it is encrypted like the AI keys.
const createAgentServerStore = ({ store = new Store({ name: 'agent-server', clearInvalidConfig: true }), encrypt = encryptString, decrypt = decryptString } = {}) => {
  const saveToken = (token) => {
    store.set('token', encrypt(token));
    return token;
  };

  const readToken = () => {
    try {
      const saved = decrypt(store.get('token'));
      return typeof saved === 'string' && saved.length >= 32 ? saved : null;
    } catch (error) {
      return null;
    }
  };

  // A missing token, or one this machine cannot decrypt any more, is replaced.
  const token = () => readToken() || saveToken(newToken());

  return {
    get: () => ({
      enabled: store.get('enabled') === true,
      port: isPort(store.get('port')) ? store.get('port') : DEFAULT_PORT
    }),
    // Read apart from the rest: deciding whether to listen must not decrypt, or create, a token.
    token,
    setEnabled: (enabled) => store.set('enabled', enabled === true),
    setPort: (port) => {
      if (!isPort(port)) throw new Error('invalid-port');
      store.set('port', port);
    },
    regenerateToken: () => saveToken(newToken())
  };
};

module.exports = { createAgentServerStore, DEFAULT_PORT };
