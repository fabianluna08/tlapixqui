#!/usr/bin/env node
/*
 * Graba el video de respaldo de la demo (por si fallan el proyector o la red), siguiendo el guion:
 *   0:00  pantalla dividida, misma CLABE en ambos lados
 *   0:20  izquierda → banorte-seguro.example → XDP_DROP
 *   0:50  derecha → banorte.com → XDP_PASS
 *   1:15  bonus: qx7v2kz9plm4tb.example → DGA
 *   1:40  remate
 *
 *   node tools/record-demo.mjs [--rapido]     → docs/demo-respaldo.mp4
 * --rapido acorta las pausas (para revisar el video sin esperar 2 minutos).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, setMode, ROOT } from './lib/browser.mjs';

process.env.QUIET = '1';
const { server } = await import('../demo/server.mjs');
const PORT = 8787;
const fast = process.argv.includes('--rapido');
const T = (s) => (fast ? s * 180 : s * 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const vdir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnss-video-'));
const size = { width: 1280, height: 720 };
const { context, sw } = await launch({ viewport: size, recordVideo: { dir: vdir, size } });
await setMode(sw, 'demo');
const page = await context.newPage();
for (const p of context.pages()) if (p !== page) await p.close();

const base = `http://banco-ejemplo.localhost:${PORT}`;
await page.goto(`${base}/split.html`);
await sleep(T(8));                                     // «Esta CLABE es la misma en las dos ventanas…»
const [left, right] = page.frames().filter((f) => f !== page.mainFrame());
await left.click('button[type=submit]');
await sleep(T(14));                                    // leer en voz alta la línea de cálculo
await right.click('button[type=submit]');
await sleep(T(12));                                    // XDP_PASS verde
await page.goto(`${base}/bonus`);
await sleep(T(2));
await page.click('button[type=submit]');
await sleep(T(12));                                    // «Ninguna lista lo conoce y aun así lo detectamos»
await page.goto(`${base}/remate.html`);
await sleep(T(8));

const video = page.video();
await context.close();
server.close();
const webm = await video.path();
const out = path.join(ROOT, 'docs', fast ? 'demo-respaldo-rapido.mp4' : 'demo-respaldo.mp4');
try {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
  console.log('Video: ' + path.relative(ROOT, out));
} catch (_) {
  const alt = out.replace(/\.mp4$/, '.webm');
  fs.copyFileSync(webm, alt);
  console.log('Video (sin ffmpeg, en webm): ' + path.relative(ROOT, alt));
}
