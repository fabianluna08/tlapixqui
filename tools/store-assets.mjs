#!/usr/bin/env node
/*
 * Imágenes para la ficha de la Chrome Web Store, generadas con la extensión real cargada:
 *
 *   node tools/store-assets.mjs     → dist/store/  (capturas 1280×800, mosaico 440×280, marquesina 1400×560)
 *
 * Todo corre contra el laboratorio local (*.localhost → 127.0.0.1) en modo Protección: ningún dato
 * de prueba sale de la máquina. Requiere Playwright (npm i && npx playwright install chromium).
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, setMode, ROOT, EXT } from './lib/browser.mjs';

process.env.QUIET = '1';
const { server } = await import('../demo/server.mjs');
const PORT = 8787;
const BASE = `http://banco-ejemplo.localhost:${PORT}`;
const OUT = path.join(ROOT, 'dist', 'store');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const { context, sw, extensionId } = await launch({ headless: true });
await setMode(sw, 'enforce');
// Ningún formulario de las capturas debe llegar a ningún lado: se corta en la red del navegador.
// Un 204 hace que el navegador se quede en la página (con el aviso verde a la vista) en vez de navegar.
await context.route(/localhost:8787\/(transferir|pago|registro)/, (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 204, body: '' }) : route.continue()));

const page = await context.newPage();

// 1. Bloqueo: CLABE hacia un sitio que imita a Banorte
await page.goto(`${BASE}/izquierda`);
await sleep(200);
await page.click('button[type=submit]');
await sleep(1100);
await shot(page, '1-bloqueo-imitacion.png');
await page.keyboard.press('Escape');

// 2. Aviso antes de escribir: enfocar el campo de CLABE en el sitio falso
await page.goto(`${BASE}/izquierda`);
await sleep(200);
await page.focus('#dato');
await sleep(1100);
await shot(page, '2-aviso-antes-de-escribir.png');
await page.keyboard.press('Escape');

// 3. Ámbar: tarjeta hacia una tienda desconocida
await page.goto(`${BASE}/tarjeta`);
await sleep(200);
await page.click('button[type=submit]');
await sleep(1100);
await shot(page, '3-aviso-tienda-desconocida.png');
await page.keyboard.press('Escape');

// 4. Verde: la misma CLABE hacia el dominio oficial pasa (el envío se corta en la red, el aviso queda)
await page.goto(`${BASE}/derecha`);
await sleep(200);
await page.click('button[type=submit]');
await sleep(900);
await shot(page, '4-dominio-oficial-pasa.png');

// 5. Popup centrado sobre el fondo de la marca, con «Mis sitios» de ejemplo
await sw.evaluate(async () => {
  const cur = (await chrome.storage.local.get('settings')).settings || {};
  await chrome.storage.local.set({ settings: Object.assign(cur, { myAllow: ['mibanco.example'], myBlock: ['sitio-raro.example'] }) });
});
await page.goto(`chrome-extension://${extensionId}/popup/popup.html`);
await sleep(600);
await page.addStyleTag({ content: 'html{background:#06090D;min-height:100%;} body{margin:12px auto 0;border:1px solid rgba(255,255,255,.12);border-radius:14px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6);transform:scale(.86);transform-origin:top center;}' });
await page.fill('#mysite-domain', 'banorte-seguro.example');
await page.fill('#probe-url', 'banorte-seguro.example');
await page.click('#probe button');
await sleep(400);
await shot(page, '5-menu-mis-sitios.png');

// Mosaico promocional pequeño (440×280) y marquesina (1400×560), renderizados con la tipografía del sistema
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'pwa', 'icons', 'icon-512.png')).toString('base64');
const tile = (w, h, big) => `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;width:${w}px;height:${h}px;background:radial-gradient(120% 120% at 15% 10%,#18202B 0%,#0E1116 55%,#06090D 100%);color:#E6EDF3;font-family:"Segoe UI",system-ui,sans-serif;overflow:hidden}
  .w{display:flex;align-items:center;gap:${big ? 56 : 22}px;height:100%;padding:0 ${big ? 110 : 34}px;box-sizing:border-box}
  img{width:${big ? 230 : 104}px;height:${big ? 230 : 104}px}
  h1{margin:0;font-size:${big ? 96 : 44}px;font-weight:800;letter-spacing:.01em}
  p{margin:${big ? 14 : 6}px 0 0;font-size:${big ? 34 : 17}px;line-height:1.3;color:#C9D1D9}
  .r{color:#F2555A;font-weight:700}.g{color:#2FBF71;font-weight:700}
  ${big ? '.s{margin-top:26px;font-size:24px;color:#8B949E}' : '.s{display:none}'}
</style><div class="w"><img src="${icon}"><div><h1>Tlapixqui</h1>
<p>Tu dato vale según a dónde va.</p><p><span class="r">Bloquea</span> en el sitio falso. <span class="g">Pasa</span> en el oficial.</p>
<p class="s">Tarjeta · CLABE · CURP · RFC · NSS · INE — sin servidor, nada sale del navegador</p></div></div>`;
for (const [name, w, h, big] of [['mosaico-440x280.png', 440, 280, false], ['marquesina-1400x560.png', 1400, 560, true]]) {
  const p = await context.newPage();
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(tile(w, h, big));
  await sleep(200);
  await p.screenshot({ path: path.join(OUT, name) });
  await p.close();
}
fs.copyFileSync(path.join(EXT, 'icons', 'icon128.png'), path.join(OUT, 'icono-128.png'));

await context.close();
server.close();
console.log(`Imágenes de la tienda en ${path.relative(ROOT, OUT)}/:`);
for (const f of fs.readdirSync(OUT)) console.log('  ' + f);
