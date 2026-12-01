#!/usr/bin/env node
// Empaqueta la extensión en un .zip (para «Cargar descomprimida» tras descomprimir, o para la Chrome Web Store).
// Sin dependencias: ZIP con deflate de zlib y CRC32 propio, para que funcione igual en Windows.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, EXT } from './lib/browser.mjs';

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.name.startsWith('.')) return [];
    return d.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

// --store: paquete para la Chrome Web Store. La tienda rechaza manifests con «key» (ella asigna el ID),
// así que se quita en la copia empaquetada; el manifest del repo la conserva para el ID fijo en desarrollo.
// --edge: igual que --store, para Microsoft Edge Add-ons (también asigna su propio ID).
const EDGE = process.argv.includes('--edge');
const STORE = process.argv.includes('--store') || EDGE;
function contents(name) {
  if (name === 'manifest.json' && STORE) {
    const m = JSON.parse(fs.readFileSync(path.join(EXT, name), 'utf8'));
    delete m.key;
    return Buffer.from(JSON.stringify(m, null, 2) + '\n', 'utf8');
  }
  return fs.readFileSync(path.join(EXT, name));
}
const EXTRA = { 'LICENSE.txt': path.join(ROOT, 'LICENSE') };

const now = new Date();
const DOS = (((now.getFullYear() - 1980) << 25) | ((now.getMonth() + 1) << 21) | (now.getDate() << 16) | (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) >>> 0;
const version = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
const files = walk(EXT).concat(Object.keys(EXTRA)).sort();
const locals = [];
const central = [];
let offset = 0;
for (const name of files) {
  const data = EXTRA[name] ? fs.readFileSync(EXTRA[name]) : contents(name);
  const comp = zlib.deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const nameBuf = Buffer.from(name, 'utf8');
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
  h.writeUInt32LE(DOS, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22);
  h.writeUInt16LE(nameBuf.length, 26); h.writeUInt16LE(0, 28);
  locals.push(h, nameBuf, comp);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
  c.writeUInt32LE(DOS, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24);
  c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
  central.push(c, nameBuf);
  offset += 30 + nameBuf.length + comp.length;
}
const cd = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const out = path.join(ROOT, 'dist', `tlapixqui-${EDGE ? 'edge-addons' : STORE ? 'chrome-web-store' : 'extension'}-v${version}.zip`);
fs.writeFileSync(out, Buffer.concat([...locals, cd, end]));
console.log(`${path.relative(ROOT, out)} — ${files.length} archivos, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
