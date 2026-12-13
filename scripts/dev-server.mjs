// Minimal static file server for local use (no dependencies).
//   node scripts/dev-server.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import { publicFiles } from './public-files.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || process.env.PORT || 5173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};
const { headers } = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const defaults = Object.fromEntries(headers[0].headers.map(({ key, value }) => [key, value]));

http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
  catch { res.writeHead(400).end(); return; }
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  if (!publicFiles.has(p.slice(1)) || !file.startsWith(root + path.sep)) {
    res.writeHead(404).end('Not found');
    return;
  }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      ...defaults,
    });
    res.end(buf);
  });
}).listen(port, () => console.log(`INSOFT Admin running at http://localhost:${port}`));
