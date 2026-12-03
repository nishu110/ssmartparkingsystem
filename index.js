const { URL } = require('url');
const { ParkEaseEngine } = require('../lib/parkeaseEngine');
const { dispatchApi } = require('../lib/apiRouter');

const engine = new ParkEaseEngine('/tmp/parkease-store.json');

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { statusCode, payload } = dispatchApi(engine, req.method, url.pathname, url.searchParams, body);
    return res.status(statusCode).json(payload);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Bad request' });
  }
};
