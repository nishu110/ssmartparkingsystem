const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { ParkEaseEngine } = require('./lib/parkeaseEngine');
const { dispatchApi } = require('./lib/apiRouter');

const PORT = Number(process.env.PORT || 3050);
const FRONTEND_DIR = path.join(__dirname, 'frontend');
const DATA_FILE = path.join(__dirname, 'data', 'store.json');
const engine = new ParkEaseEngine(DATA_FILE);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1e6) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, reqPath) {
  const target = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const fullPath = path.resolve(FRONTEND_DIR, target);
  if (!fullPath.startsWith(FRONTEND_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  const filePath = fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()
    ? fullPath
    : path.join(FRONTEND_DIR, 'index.html');
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    try {
      const body = req.method === 'POST' ? await readJsonBody(req) : {};
      const { statusCode, payload } = dispatchApi(engine, req.method, url.pathname, url.searchParams, body);
      res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(payload));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: err.message || 'Bad request' }));
    }
  }
  return serveStatic(res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`ParkEase preview server running at http://localhost:${PORT}`);
});
