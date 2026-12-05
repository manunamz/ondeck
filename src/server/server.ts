/**
 * `yarn start`: serves the built deck from dist/ and the hub's API, on localhost only. The hub
 * starts processes on this computer (the runners), so it never listens on a network address.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiMiddleware } from './api.js';
import { loadEnv } from './env.js';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist');
loadEnv();
const PORT = Number(process.env.PORT || 5480);
const HOST = process.env.HOST || '127.0.0.1';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' };
const api = apiMiddleware();

http.createServer((req, res) => {
  api(req, res, () => {
    const url = new URL(req.url || '/', 'http://localhost');
    let file = path.join(dist, path.normalize(url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); res.end('run yarn build first'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, HOST, () => console.log(`on deck: http://${HOST}:${PORT}`));
