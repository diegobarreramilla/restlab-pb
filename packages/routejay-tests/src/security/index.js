const express = require('express');
const router = express.Router();

// Two users of a small API, for the authorization probes (roadmap 16.2). Each token reads its own user only on
// the correct route; the others carry one known flaw each.
const USER_BY_TOKEN = { 'token-a': '42', 'token-b': '7' };
const USERS = { 42: { id: '42', email: 'a@example.com' }, 7: { id: '7', email: 'b@example.com' } };

const callerOf = (req) => USER_BY_TOKEN[String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')];

const sendUser = (req, res) => {
  const user = USERS[req.params.id];
  return user ? res.json(user) : res.status(404).json({ error: 'not found' });
};

// Correct: a token is required, and it reads only its own user.
router.get('/users/:id', (req, res) => {
  const caller = callerOf(req);
  if (!caller) return res.status(401).json({ error: 'unauthorized' });
  if (caller !== req.params.id) return res.status(403).json({ error: 'forbidden' });
  return sendUser(req, res);
});

// Broken object-level authorization: any valid token reads any user.
router.get('/bola/users/:id', (req, res) => {
  if (!callerOf(req)) return res.status(401).json({ error: 'unauthorized' });
  return sendUser(req, res);
});

// No authentication at all.
router.get('/open/users/:id', sendUser);

// Answers a failure with the server's stack trace.
router.get('/crash', (req, res) => {
  const error = new Error('Cannot read properties of undefined (reading \'id\')');
  res.status(500).type('text/plain').send(`${error.message}\n    at getUser (/srv/app/src/routes/users.js:14:22)\n    at Layer.handle (/srv/app/node_modules/express/lib/router/layer.js:95:5)`);
});

module.exports = router;
