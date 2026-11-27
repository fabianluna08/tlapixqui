#!/usr/bin/env node
/*
 * Arma la PWA en dist/pwa/: copia pwa/ y los archivos del motor desde extension/ (una sola
 * fuente de verdad: lo que revisa el teléfono es exactamente lo que corre en la extensión) y
 * genera el service worker con la lista de archivos y una versión por contenido.
 *
 *   node tools/build-pwa.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';

const ROOT = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'pwa');
const EXT = path.join(ROOT, 'extension');
const OUT = path.join(ROOT, 'dist', 'pwa');

// El orden de carga vive en pwa/index.html; aquí se toma de ahí para no repetirlo.
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const engine = [...html.matchAll(/src="engine\/([^"]+)"/g)].map((m) => m[1]);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const assets = ['./'];
const hash = crypto.createHash('sha256');
function put(rel, buf) {
  const dst = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, buf);
  hash.update(rel).update(buf);
  assets.push(rel.split(path.sep).join('/'));
}

function walk(dir, base = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.join(base, e.name);
    if (e.isDirectory()) walk(path.join(dir, e.name), rel);
    else if (e.name !== 'sw.js') put(rel, fs.readFileSync(path.join(dir, e.name)));
  }
}
walk(SRC);
for (const f of engine) {
  const p = path.join(EXT, f);
  if (!fs.existsSync(p)) throw new Error('Falta en extension/: ' + f);
  put(path.join('engine', f), fs.readFileSync(p));
}

// La licencia MIT de Phishing.Database exige que su aviso viaje con cada copia de los datos.
put('THIRD_PARTY_NOTICES.txt', fs.readFileSync(path.join(EXT, 'THIRD_PARTY_NOTICES.txt')));

const version = hash.digest('hex').slice(0, 12);
const sw = fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8')
  .replace("'tlapixqui-__VERSION__'", `'tlapixqui-${version}'`)
  .replace('const ASSETS = __ASSETS__;', `const ASSETS = ${JSON.stringify(assets, null, 2)};`);
if (/__VERSION__'|= __ASSETS__/.test(sw)) throw new Error('sw.js: no se pudieron rellenar versión y archivos');
fs.writeFileSync(path.join(OUT, 'sw.js'), sw);

const bytes = assets.slice(1).reduce((n, a) => n + fs.statSync(path.join(OUT, a)).size, 0);
console.log(`PWA lista en dist/pwa/ · versión ${version} · ${assets.length - 1} archivos · ${(bytes / 1048576).toFixed(1)} MB`);
