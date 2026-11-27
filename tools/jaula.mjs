#!/usr/bin/env node
/*
 * La jaula: probar la extensión en sitios REALES sin que un solo byte de prueba salga.
 *
 *   node tools/jaula.mjs tools/sitios-ejemplo.txt [--headed] [--forzar] [--sin-extension]
 *
 * Por cada URL:
 *   1. Abre el sitio con red normal (solo cargar, como cualquier visita).
 *   2. ENCIERRA: desde ahí toda petición se intercepta y se aborta (y además se pone offline).
 *   3. Llena los campos que parezcan de tarjeta/CLABE/CURP/RFC/contraseña con datos sintéticos.
 *   4. Envía. La extensión está en modo demo: nunca suelta nada.
 *   5. Anota: qué decidió la extensión y si alguna petición con el dato llegó a la red
 *      (abortada por la jaula, pero cuenta como «se nos habría escapado»).
 *   6. Cierra el navegador. Nunca vuelve a estar en línea con datos escritos.
 *
 * --sin-extension: control positivo. Sin extensión, los envíos con dato DEBEN aparecer como fugas.
 * No la usen contra sitios de phishing vivos: para eso está tools/replay-kit.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, setMode, counters, ROOT } from './lib/browser.mjs';
import { fillForms, submit, carried } from './lib/probe.mjs';

const args = process.argv.slice(2);
const list = args.find((a) => !a.startsWith('--'));
if (!list) { console.error('Uso: node tools/jaula.mjs lista.txt [--headed] [--forzar] [--sin-extension]'); process.exit(2); }
const headed = args.includes('--headed');
const force = args.includes('--forzar');
const noExt = args.includes('--sin-extension');
const urls = fs.readFileSync(list, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = path.join(ROOT, 'docs', 'jaula', stamp);
fs.mkdirSync(OUT, { recursive: true });

const rows = [];
for (const [i, url] of urls.entries()) {
  const row = { url, filled: [], decision: {}, leaks: [], attempts: 0, overlay: 0, error: null };
  process.stdout.write(`[${i + 1}/${urls.length}] ${url} … `);
  const { context, sw } = await launch({ headless: !headed, noExtension: noExt });
  try {
    if (sw) await setMode(sw, 'demo');
    const before = sw ? await counters(sw) : {};
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2500);

    // ── a partir de aquí, nada sale ──
    await context.route('**/*', (route) => {
      const req = route.request();
      row.attempts++;
      const kinds = carried(req);
      if (kinds.length) row.leaks.push({ kinds, type: req.resourceType(), method: req.method(), url: req.url().slice(0, 160) });
      route.abort('blockedbyclient').catch(() => {});
    });
    await context.setOffline(true);

    const filled = await fillForms(page, { force });
    row.filled = filled.map((f) => f.kind);
    if (filled.length) {
      await submit(filled);
      await page.waitForTimeout(3000);
    }
    for (const f of page.frames()) row.overlay += await f.locator('dnss-shield-overlay').count().catch(() => 0);
    await page.screenshot({ path: path.join(OUT, `${String(i + 1).padStart(2, '0')}.png`) }).catch(() => {});
    if (sw) {
      const after = await counters(sw);
      for (const k of ['block', 'warn', 'pass', 'none']) row.decision[k] = (after[k] || 0) - (before[k] || 0);
      row.signals = Object.fromEntries(Object.entries(after.bySignal || {}).map(([k, v]) => [k, v - ((before.bySignal || {})[k] || 0)]).filter(([, v]) => v > 0));
    }
  } catch (e) {
    row.error = e.message.split('\n')[0];
  }
  await context.close(); // fin: el perfil temporal se tira
  rows.push(row);
  const d = row.decision;
  console.log(row.error ? 'error: ' + row.error
    : !row.filled.length ? 'sin campos sensibles (usa --forzar)'
      : `${row.filled.join('+')} → bloquear ${d.block || 0} · avisar ${d.warn || 0} · pasar ${d.pass || 0} · fugas ${row.leaks.length}`);
}

fs.writeFileSync(path.join(OUT, 'reporte.json'), JSON.stringify(rows, null, 2));
const md = ['# Jaula: ' + stamp, '', noExt ? '**Control sin extensión** (las fugas aquí son esperadas)' : 'Extensión en modo demo, red cortada después de cargar.', '',
  '| # | Sitio | Campos | Bloquear | Avisar | Pasar | Señal | Fugas |', '|---|---|---|---:|---:|---:|---|---:|',
  ...rows.map((r, i) => `| ${i + 1} | ${r.url} | ${r.error ? 'error' : r.filled.join(', ') || '—'} | ${r.decision.block || 0} | ${r.decision.warn || 0} | ${r.decision.pass || 0} | ${Object.keys(r.signals || {}).join(', ')} | ${r.leaks.length}${r.leaks.length ? ' (' + [...new Set(r.leaks.map((l) => l.type))].join(', ') + ')' : ''} |`),
  '', 'Una «fuga» es una petición con el dato de prueba que llegó a la capa de red: la extensión no la detuvo (la jaula sí).'];
fs.writeFileSync(path.join(OUT, 'reporte.md'), md.join('\n'));
console.log(`\nReporte: ${path.relative(ROOT, OUT)}/reporte.md`);
