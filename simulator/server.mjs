/**
 * Zero-dependency local HTTP server for NAVI Xiaomi Smart Band 10 Simulator
 * Serves the workspace root on http://localhost:4173/simulator/
 * Also reachable from an iPhone 13 on the same Wi-Fi network via LAN IP.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/simulator') {
    res.writeHead(302, { Location: '/simulator/' });
    res.end();
    return;
  }
  const rel = urlPath === '/simulator/' ? '/simulator/index.html' : urlPath;
  const safePath = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
  let fullPath = path.join(ROOT, safePath);

  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
    fullPath = path.join(fullPath, 'index.html');
  }

  if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[NAVI] Band 10 Simulator running at:`);
  console.log(`       Local:   http://localhost:${PORT}/simulator/`);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`       iPhone:  http://${iface.address}:${PORT}/simulator/`);
      }
    }
  }
});
