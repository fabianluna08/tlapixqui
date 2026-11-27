#!/usr/bin/env node
/*
 * Servidor estático mínimo para probar la PWA (cero dependencias).
 *
 *   node tools/serve-pwa.mjs          → http://localhost:8790  (solo esta máquina)
 *   node tools/serve-pwa.mjs --lan    → también en la red local, para abrirla desde el teléfono
 *
 * Ojo: el navegador solo permite instalar la PWA y usar «Compartir» en https o en localhost.
 * Desde el teléfono por la red local (http://192.168.x.x) se puede revisar enlaces, pero no
 * instalar. Para instalar: reenvío de puertos por USB (chrome://inspect → Port forwarding
 * 8790 → localhost:8790) o publicar dist/pwa/ en un hosting con https.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import os from 'node:os';

const ROOT = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'dist', 'pwa');
const LAN = process.argv.includes('--lan');
const PORT = +(process.env.PORT || 8790);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml',
};

if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
  console.error('No existe dist/pwa/. Corre primero: npm run pwa');
  process.exit(1);
}

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('No encontrado');
  }
  res.writeHead(200, {
    'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
    'cache-control': path.basename(file) === 'sw.js' ? 'no-cache' : 'public, max-age=0',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`PWA en http://localhost:${PORT}`);
  if (LAN) {
    for (const nets of Object.values(os.networkInterfaces())) {
      for (const n of nets || []) if (n.family === 'IPv4' && !n.internal) console.log(`  desde el teléfono: http://${n.address}:${PORT}  (revisa enlaces; para instalar usa https o USB)`);
    }
  }
});
