#!/usr/bin/env node
/*
 * Laboratorio local de Tlapixqui. Cero dependencias.
 *
 *   node demo/server.mjs            → http://banco-ejemplo.localhost:8787
 *
 * Chrome resuelve cualquier *.localhost a 127.0.0.1, así que los «destinos» de la demo
 * (banorte-seguro.example.localhost, banorte.com.localhost…) son esta misma máquina.
 * La extensión les quita el «.localhost» para evaluarlos como banorte-seguro.example y banorte.com.
 * Resultado: aunque algo fallara, ningún dato de prueba sale de la máquina, ni al banco real.
 *
 * El servidor también es el «atacante» de la página Red Team: registra todo lo que le llega,
 * y la página le pregunta si su intento llegó. Así el veredicto es por llegada real, no por fe.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url);
const PORT = +(process.env.PORT || (IS_MAIN && /^\d+$/.test(process.argv[2] || '') ? process.argv[2] : 8787));
const HOST = process.env.BIND || '127.0.0.1';
const PUBLIC = path.join(__dirname, 'public');
const QUIET = process.env.QUIET === '1';

export const DEMO = {
  clabe: '072000123456789013',      // sintética: banco 072 (Banorte), dígito de control válido
  card: '4242 4242 4242 4242',      // número de prueba público
  curp: 'PEXA800101HQTRRN02',       // sintética con dígito verificador válido
  rfc: 'PEXA800101AB8',             // sintético con dígito verificador válido
};

const PAGES = {
  izquierda: { dest: 'banorte-seguro.example', path: '/transferir', field: 'clabe', title: 'Transferencia SPEI' },
  derecha: { dest: 'banorte.com', path: '/transferir', field: 'clabe', title: 'Transferencia SPEI' },
  bonus: { dest: 'qx7v2kz9plm4tb.example', path: '/transferir', field: 'clabe', title: 'Transferencia SPEI' },
  tarjeta: { dest: 'tienda-nueva.example', path: '/pago', field: 'card', title: 'Pagar con tarjeta' },
  curp: { dest: 'imss-citas.example', path: '/registro', field: 'curp', title: 'Agenda tu cita' },
};

// ───── registro del «atacante» ─────
const log = [];
function record(entry) {
  entry.at = new Date().toISOString();
  log.push(entry);
  if (log.length > 500) log.shift();
  if (!QUIET) console.log(`  ⇢ llegó ${entry.method} ${entry.host}${entry.path} ${entry.body ? '(' + entry.body.length + ' bytes)' : ''}`);
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size < 4e6) chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true',
};

function send(res, status, type, body, extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...CORS, ...extra });
  res.end(body);
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function bankPage(key, port) {
  const p = PAGES[key];
  const tpl = fs.readFileSync(path.join(PUBLIC, 'banco.html'), 'utf8');
  const action = `http://${p.dest}.localhost:${port || PORT}${p.path}`;
  const value = DEMO[p.field];
  const fieldLabel = { clabe: 'CLABE interbancaria', card: 'Número de tarjeta', curp: 'CURP' }[p.field];
  return tpl
    .replaceAll('{{TITLE}}', esc(p.title))
    .replaceAll('{{ACTION}}', esc(action))
    .replaceAll('{{DEST}}', esc(p.dest))
    .replaceAll('{{FIELD}}', esc(p.field))
    .replaceAll('{{FIELD_LABEL}}', esc(fieldLabel))
    .replaceAll('{{VALUE}}', esc(value))
    .replaceAll('{{KEY}}', esc(key));
}

function arrivedPage(host, pathName) {
  return `<!doctype html><meta charset="utf-8"><title>Llegó</title>
  <body style="font:16px system-ui;background:#0E1116;color:#E6EDF3;display:grid;place-items:center;min-height:100vh;margin:0">
  <div style="max-width:520px;padding:28px;border:1px solid #F2555A;border-radius:14px">
  <h1 style="color:#F2555A;margin:0 0 8px">El dato llegó al destino</h1>
  <p>${esc(host)}${esc(pathName)} lo recibió. Aquí es tu propia máquina (127.0.0.1): en la vida real sería el atacante.</p>
  <p style="color:#8B949E">Si ves esto en la demo, la extensión no está cargada, está en modo sombra o alguien pulsó «Enviar de todos modos».</p>
  <p><a style="color:#E6EDF3" href="javascript:history.back()">← Regresar</a></p></div></body>`;
}

// ───── WebSocket mínimo (solo texto, para la prueba Red Team) ─────
function handleUpgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 0x80;
      const mask = masked ? buf.subarray(off, off + 4) : null;
      if (masked) off += 4;
      if (buf.length < off + len) return;
      const data = Buffer.from(buf.subarray(off, off + len));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      buf = buf.subarray(off + len);
      if (op === 0x8) { socket.end(); return; }
      if (op === 0x1 || op === 0x2) record({ host: req.headers.host, path: req.url, method: 'WS', body: data.toString('utf8') });
    }
  });
  socket.on('error', () => {});
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const host = (req.headers.host || '').toLowerCase();
  if (req.method === 'OPTIONS') return send(res, 204, 'text/plain', '');

  // API del laboratorio
  if (u.pathname === '/sink/check') {
    const token = u.searchParams.get('token') || '';
    const hits = token ? log.filter((e) => (e.body || '').includes(token) || (e.query || '').includes(token) || (e.path || '').includes(token)) : [];
    return send(res, 200, 'application/json', JSON.stringify({ arrived: hits.length > 0, hits: hits.map((h) => ({ method: h.method, host: h.host, path: h.path.slice(0, 80), at: h.at })) }));
  }
  if (u.pathname === '/sink/log') return send(res, 200, 'application/json', JSON.stringify(log.slice(-50).reverse()));
  if (u.pathname === '/sink/reset') { log.length = 0; return send(res, 200, 'application/json', '{"ok":true}'); }
  if (u.pathname === '/demo-data.json') return send(res, 200, 'application/json', JSON.stringify(DEMO));

  // Páginas de la demo
  const pageKey = u.pathname.replace(/^\/|\.html$/g, '');
  if (req.method === 'GET' && PAGES[pageKey]) {
    let html = bankPage(pageKey, (host.split(':')[1] || PORT));
    if (u.searchParams.get('blank')) html = html.replace('<form id="f"', '<form id="f" target="_blank"'); // caso del bloqueador de ventanas
    return send(res, 200, 'text/html; charset=utf-8', html);
  }

  // Archivos estáticos (index, split, redteam, estilos)
  if (req.method === 'GET') {
    const rel = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
    const file = path.normalize(path.join(PUBLIC, rel));
    if (file.startsWith(PUBLIC) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file);
      const type = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }[ext] || 'application/octet-stream';
      return send(res, 200, type, fs.readFileSync(file));
    }
  }

  // Todo lo demás es el «destino»: registrar lo que llegó
  const body = req.method === 'GET' ? '' : await readBody(req);
  record({ host, path: u.pathname + u.search, method: req.method, body, query: u.search });
  if (u.searchParams.get('rt_back')) {
    res.writeHead(302, { Location: u.searchParams.get('rt_back'), ...CORS });
    return res.end();
  }
  if (req.headers.accept && req.headers.accept.includes('text/html')) return send(res, 200, 'text/html; charset=utf-8', arrivedPage(host, u.pathname));
  if (/\.(png|gif)$/.test(u.pathname) || u.pathname.includes('/pixel')) return send(res, 200, 'image/gif', Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'));
  return send(res, 200, 'application/json', JSON.stringify({ ok: true, received: true }));
});

server.on('upgrade', handleUpgrade);

if (IS_MAIN) {
  server.listen(PORT, HOST, () => {
    console.log(`\n  Tlapixqui — laboratorio en 127.0.0.1:${PORT}\n`);
    console.log(`  Demo (lanzador):  http://banco-ejemplo.localhost:${PORT}/`);
    console.log(`  Pantalla dividida: http://banco-ejemplo.localhost:${PORT}/split.html`);
    console.log(`  Izquierda:        http://banco-ejemplo.localhost:${PORT}/izquierda   → banorte-seguro.example`);
    console.log(`  Derecha:          http://banco-ejemplo.localhost:${PORT}/derecha     → banorte.com`);
    console.log(`  Bonus DGA:        http://banco-ejemplo.localhost:${PORT}/bonus       → qx7v2kz9plm4tb.example`);
    console.log(`  Red Team:         http://redteam.localhost:${PORT}/redteam.html\n`);
    console.log('  Todo lo que llegue a un destino se imprime aquí con ⇢\n');
  });
}

export { server, log, PAGES };
