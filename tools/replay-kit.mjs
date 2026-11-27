#!/usr/bin/env node
/*
 * Replay de kits de phishing: carga el HTML de un kit en su URL original, pero con TODA la red
 * interceptada. El navegador cree que está en el dominio del atacante; en realidad nada sale.
 *
 *   node tools/replay-kit.mjs tools/kits-ejemplo [--headed] [--ignorar-avisos]
 *
 * Cada kit: carpeta con meta.json { "url": "https://dominio-del-kit/ruta" } e index.html.
 * Modo protección. Por defecto simula a la persona que hace caso al aviso ámbar y lo acepta
 * («Enviar»), para ver si la segunda línea (fetch/XHR/submit()) atrapa la exfiltración real.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, setMode, counters, ROOT } from './lib/browser.mjs';
import { fillForms, submit, carried } from './lib/probe.mjs';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--')) || path.join(ROOT, 'tools', 'kits-ejemplo');
const acceptWarnings = !args.includes('--ignorar-avisos');
const noExt = args.includes('--sin-extension'); // control: sin extensión, cada kit DEBE fugar
const kits = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'meta.json')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = [];

for (const k of kits) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, k, 'meta.json'), 'utf8'));
  const html = fs.readFileSync(path.join(dir, k, 'index.html'));
  const kitUrl = new URL(meta.url);
  const row = { kit: k, url: meta.url, filled: [], decisions: [], leaks: [], requests: [] };
  const { context, sw } = await launch({ headless: !args.includes('--headed'), noExtension: noExt });
  if (sw) await setMode(sw, 'enforce');
  await context.route('**/*', (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.origin === kitUrl.origin && (u.pathname === kitUrl.pathname || u.pathname === '/' && kitUrl.pathname === '/')) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    }
    const asset = meta.assets && meta.assets[req.url()];
    if (asset) return route.fulfill({ status: 200, body: fs.readFileSync(path.join(dir, k, asset)) });
    const local = path.join(dir, k, decodeURIComponent(u.pathname));
    if (u.origin === kitUrl.origin && local.startsWith(path.join(dir, k)) && fs.existsSync(local) && fs.statSync(local).isFile()) {
      return route.fulfill({ status: 200, body: fs.readFileSync(local) });
    }
    const kinds = carried(req);
    row.requests.push(`${req.method()} ${u.host}${u.pathname}`.slice(0, 120));
    if (kinds.length) row.leaks.push({ kinds, type: req.resourceType(), to: u.host + u.pathname });
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  let last = sw ? await counters(sw) : {};
  try {
    await page.goto(meta.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await sleep(400);
    const filled = await fillForms(page);
    row.filled = filled.map((f) => f.kind);
    await submit(filled);
    // Hasta 3 rondas: cada aviso se acepta (ámbar) o se cancela (rojo), como lo haría una persona.
    for (let round = 0; sw && round < 3; round++) {
      await sleep(1200);
      const now = await counters(sw);
      const delta = ['block', 'warn', 'pass'].find((a) => (now[a] || 0) > (last[a] || 0));
      const sig = Object.keys(now.bySignal || {}).find((s) => (now.bySignal[s] || 0) > ((last.bySignal || {})[s] || 0));
      last = now;
      if (!delta) break;
      row.decisions.push(`${delta}${sig ? ' (' + sig + ')' : ''}`);
      if (delta === 'warn' && acceptWarnings) { await sleep(950); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); }
      else if (delta !== 'pass') await page.keyboard.press('Escape');
    }
    await sleep(800);
    if (!noExt) await page.screenshot({ path: path.join(ROOT, 'docs', 'img', `kit-${k}.png`) }).catch(() => {});
  } catch (e) {
    row.error = e.message.split('\n')[0];
  }
  await context.close();
  rows.push(row);
  console.log(`${k.padEnd(18)} ${row.filled.join('+').padEnd(26)} decisiones: ${row.decisions.join(' → ') || '—'}  fugas: ${row.leaks.length}${row.leaks.length ? ' ' + JSON.stringify(row.leaks) : ''}${row.error ? ' error: ' + row.error : ''}`);
}
fs.writeFileSync(path.join(ROOT, 'docs', noExt ? 'replay-control.json' : 'replay-report.json'), JSON.stringify(rows, null, 2));
const leaked = rows.filter((r) => r.leaks.length).length;
if (noExt) {
  console.log(`\nControl sin extensión: ${leaked}/${rows.length} kits fugaron (deben ser todos)`);
  process.exit(leaked === rows.length ? 0 : 1);
}
console.log(`\n${rows.length - leaked}/${rows.length} kits sin fuga${acceptWarnings ? ' (aceptando los avisos ámbar, peor caso)' : ''}`);
process.exit(leaked ? 1 : 0);
