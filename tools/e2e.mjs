#!/usr/bin/env node
/*
 * Pruebas de punta a punta en Chromium real con la extensión cargada.
 *
 *   node tools/e2e.mjs [--headed] [--only redteam]
 *
 * El árbitro es el servidor de laboratorio: si un dato llegó, llegó. Nada de «confía en mí».
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, setMode, counters, resetCounters, ROOT } from './lib/browser.mjs';

process.env.QUIET = '1';
const { server, log } = await import('../demo/server.mjs');
const PORT = 8787;
const BASE = `http://banco-ejemplo.localhost:${PORT}`;
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const IMG = path.join(ROOT, 'docs', 'img');
fs.mkdirSync(IMG, { recursive: true });

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const { context, sw, extensionId } = await launch({ headless: !args.includes('--headed') });

if (process.env.DEBUG) {
  sw.on('console', (m) => console.log('   [sw]', m.text()));
  await sw.evaluate(() => { const h = handle; handle = async (m) => { const r = await h(m); console.log('handle', JSON.stringify(m).slice(0, 160), '=>', r.decision ? r.decision.action : JSON.stringify(r).slice(0, 80)); return r; }; });
}
const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failures++;
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? ' — ' + detail : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const arrivedFor = (hostPart) => log.filter((e) => e.host.startsWith(hostPart) && e.method !== 'OPTIONS' && !e.path.startsWith('/favicon'));
const clearLog = () => { log.length = 0; };
const overlayCount = (page) => page.locator('dnss-shield-overlay').count();

async function submitDemo(page, key) {
  await page.goto(`${BASE}/${key}`);
  await page.waitForLoadState('domcontentloaded');
  await sleep(150);
  await page.click('button[type=submit]');
  await sleep(900);
}

// ───────────────────────── A. Demo (modo demo) ─────────────────────────
if (!only || only === 'demo') {
  console.log('\nA. Guion de la demo en modo demo');
  await setMode(sw, 'demo');
  await resetCounters(sw);
  clearLog();
  const page = await context.newPage();
  await submitDemo(page, 'izquierda');
  check('Izquierda → aviso en pantalla', (await overlayCount(page)) === 1);
  await page.screenshot({ path: path.join(IMG, 'demo-izquierda-xdp-drop.png') });
  await submitDemo(page, 'derecha');
  check('Derecha → aviso verde en pantalla', (await overlayCount(page)) === 1);
  await page.screenshot({ path: path.join(IMG, 'demo-derecha-xdp-pass.png') });
  await submitDemo(page, 'bonus');
  await page.screenshot({ path: path.join(IMG, 'demo-bonus-dga.png') });
  await submitDemo(page, 'tarjeta');
  await page.screenshot({ path: path.join(IMG, 'demo-tarjeta-aviso.png') });
  await sleep(300);
  check('Modo demo: nada llegó a ningún destino', log.filter((e) => e.method === 'POST').length === 0, `${log.filter((e) => e.method === 'POST').length} POST`);
  const c = await counters(sw);
  check('Contador: 2 bloqueos, 1 aviso, 1 pase', c.block === 2 && c.warn === 1 && c.pass === 1, JSON.stringify({ block: c.block, warn: c.warn, pass: c.pass }));
  // Pantalla dividida
  await page.goto(`${BASE}/split.html`);
  await sleep(500);
  for (const f of page.frames().filter((fr) => fr !== page.mainFrame())) await f.click('button[type=submit]');
  await sleep(1100);
  await page.screenshot({ path: path.join(IMG, 'demo-pantalla-dividida.png') });
  const inFrames = await Promise.all(page.frames().filter((fr) => fr !== page.mainFrame()).map((fr) => fr.locator('dnss-shield-overlay').count()));
  check('Pantalla dividida: un aviso en cada mitad', inFrames.length === 2 && inFrames.every((n) => n === 1), JSON.stringify(inFrames));
  await page.close();
}

// ───────────────────────── B. Protección real (enforce) ─────────────────────────
if (!only || only === 'enforce') {
  console.log('\nB. Modo protección');
  await setMode(sw, 'enforce');
  clearLog();
  const page = await context.newPage();
  await submitDemo(page, 'derecha');
  await sleep(400);
  check('Destino verificado: el formulario sí se envía', arrivedFor('banorte.com.localhost').length === 1);
  await submitDemo(page, 'izquierda');
  await page.keyboard.press('Escape');
  await sleep(500);
  check('Imitación: Cancelar → nada llega', arrivedFor('banorte-seguro.example.localhost').length === 0);
  await submitDemo(page, 'izquierda');
  await sleep(1000); // el botón se habilita a los 900 ms
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await sleep(800);
  check('«Enviar de todos modos» (clic real) → llega', arrivedFor('banorte-seguro.example.localhost').length === 1);
  // Un clic falso de la página no debe servir
  clearLog();
  await submitDemo(page, 'izquierda');
  await page.evaluate(() => {
    for (const h of document.querySelectorAll('dnss-shield-overlay')) { h.click(); h.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await sleep(600);
  check('Clics y teclas sintéticas de la página no envían', arrivedFor('banorte-seguro.example.localhost').length === 0);
  await page.evaluate(() => { for (const h of document.querySelectorAll('dnss-shield-overlay')) h.remove(); });
  await sleep(300);
  check('Si la página borra el aviso, vuelve', (await overlayCount(page)) === 1);
  await page.keyboard.press('Escape');
  // Página sin datos sensibles: no se toca
  clearLog();
  await page.goto(`${BASE}/derecha`);
  await page.fill('#dato', 'sin datos sensibles');
  await page.click('button[type=submit]');
  await sleep(600);
  check('Formulario sin datos sensibles pasa sin aviso', arrivedFor('banorte.com.localhost').length === 1);
  // Telemetría de fondo: un ID numérico que pasa Luhn no es una tarjeta (caso real en tiktok.com → tiktokv.com)
  await page.goto(`${BASE}/derecha`);
  clearLog();
  const TEL =`http://telemetria-ejemplo.localhost:${PORT}/api/log`;
  const xhr = (body) => page.evaluate(([u, b]) => { const x = new XMLHttpRequest(); x.open('POST', u); x.setRequestHeader('Content-Type', 'application/json'); x.send(b); }, [TEL, body]);
  await xhr(JSON.stringify({ device_id: '5555555555554444', ts: 1764300000 }));
  await sleep(700);
  check('Telemetría: un ID que pasa Luhn y nadie escribió no da aviso', arrivedFor('telemetria-ejemplo.localhost').length === 1 && (await overlayCount(page)) === 0);
  clearLog();
  await page.fill('#dato', '5555 5555 5555 4444');
  await xhr(JSON.stringify({ device_id: '5555555555554444' }));
  await sleep(700);
  check('Telemetría: si la persona escribió esa tarjeta, sí se detiene', arrivedFor('telemetria-ejemplo.localhost').length === 0 && (await overlayCount(page)) === 1);
  await page.keyboard.press('Escape');
  await page.close();
}

// ───────────────────────── F. Límites de uso (fase 1 del plan) ─────────────────────────
if (!only || only === 'fase1') {
  console.log('\nF. Formularios con target=_blank e iframes chicos');
  await setMode(sw, 'enforce');
  // Nota: aquí no se puede medir el bloqueador de ventanas (Chromium de Playwright no lo aplica). Estas dos
  // pruebas cubren el flujo: la ventana se abre y el dato llega tras aprobar. Probar a mano en Chrome normal.
  {
    clearLog();
    const page = await context.newPage();
    await page.goto(`${BASE}/izquierda?blank=1`);
    await sleep(200);
    const popup = context.waitForEvent('page', { timeout: 4000 }).catch(() => null);
    await page.click('button[type=submit]');
    await sleep(1100);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const opened = await popup;
    await sleep(600);
    check('target=_blank: aprobado, la ventana se abre y el dato llega', !!opened && arrivedFor('banorte-seguro.example.localhost').length === 1,
      `ventana: ${opened ? 'sí' : 'no'}, llegadas: ${arrivedFor('banorte-seguro.example.localhost').length}`);
    if (opened) await opened.close();
    await page.close();
  }
  {
    // La página envía con form.submit() sin gesto de la persona: el aviso aporta el gesto al aprobar
    clearLog();
    const page = await context.newPage();
    await page.goto(`${BASE}/izquierda?blank=1`);
    await sleep(200);
    const popup = context.waitForEvent('page', { timeout: 4000 }).catch(() => null);
    await page.evaluate(() => document.getElementById('f').submit());
    await sleep(1100);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const opened = await popup;
    await sleep(600);
    check('target=_blank con form.submit() de la página: aprobado, la ventana se abre', !!opened && arrivedFor('banorte-seguro.example.localhost').length === 1,
      `ventana: ${opened ? 'sí' : 'no'}, llegadas: ${arrivedFor('banorte-seguro.example.localhost').length}`);
    if (opened) await opened.close();
    await page.close();
  }
  {
    clearLog();
    const page = await context.newPage();
    await page.goto(`${BASE}/marco.html`);
    await sleep(400);
    const frame = page.frames().find((f) => f !== page.mainFrame());
    await frame.click('button[type=submit]');
    await sleep(900);
    const inTop = await overlayCount(page);
    const inFrame = await frame.locator('dnss-shield-overlay').count();
    check('Iframe chico: el aviso aparece en la página principal, no dentro del marco', inTop === 1 && inFrame === 0, `principal: ${inTop}, marco: ${inFrame}`);
    await page.keyboard.press('Escape');
    await sleep(500);
    check('Iframe chico: Cancelar → nada llega y el aviso se cierra', arrivedFor('banorte-seguro.example.localhost').length === 0 && (await overlayCount(page)) === 0);
    await frame.click('button[type=submit]');
    await sleep(1100);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await sleep(800);
    check('Iframe chico: «Enviar de todos modos» → llega', arrivedFor('banorte-seguro.example.localhost').length === 1);
    await page.close();
  }
}

// ───────────────────────── G. Lista firmada (actualización diaria) ─────────────────────────
if (!only || only === 'lista') {
  console.log('\nG. Actualización firmada de la lista (verificación ECDSA en el service worker real)');
  const { webcrypto: wc } = await import('node:crypto');
  const { createRequire } = await import('node:module');
  const CORE = createRequire(import.meta.url)('./lib/load-core.cjs').load();
  const URL_LISTA = 'https://fabianluna08.github.io/tlapixqui/lista/lista.json';
  const DOMINIO = 'solo-en-la-actualizacion.example';
  // Llave de PRUEBA: la privada real no existe aquí. Se instala en el service worker como si fuera la empaquetada.
  const pair = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = await wc.subtle.exportKey('jwk', pair.publicKey);
  const keyJwk = { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y };
  const packaged = CORE.data.threatFeed;
  const builtAt = new Date(Date.parse(packaged.date) + 3600e3).toISOString();
  const f = CORE.bloom.load(packaged);
  CORE.bloom.add(f, DOMINIO);
  const payload = JSON.stringify({ v: 1, builtAt, threatFeed: Object.assign({}, packaged, { date: builtAt, bits: CORE.bloom.toBase64(f.bits) }), popular: CORE.data.popular });
  const sig = Buffer.from(await wc.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, Buffer.from(payload, 'utf8'))).toString('base64');
  const good = JSON.stringify({ v: 1, kid: 'k1', payload, sig });
  const tampered = JSON.stringify({ v: 1, kid: 'k1', payload: payload.replace('"source":"Phishing.Database', '"source":"Phishing.Databasf'), sig });

  const lg = await launch({ headless: !args.includes('--headed') });
  let served = good, hits = 0;
  await lg.context.route(URL_LISTA, (route) => { hits++; return route.fulfill({ status: 200, body: served, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json', etag: '"t1"' } }); });
  const evalUrl = (u) => lg.sw.evaluate((x) => handle({ type: 'evaluate', url: x }), u);
  await lg.sw.evaluate((k) => { self.DNSShield.updateKeys = [{ kid: 'k1', jwk: k }]; }, keyJwk);

  const before = await evalUrl(`https://${DOMINIO}/`);
  check('Antes de actualizar, el dominio no está en ninguna lista', before.signal.id !== 'threat', before.signal.id);

  served = tampered;
  const bad = await lg.sw.evaluate(() => handle({ type: 'update-now' }));
  const afterBad = await evalUrl(`https://${DOMINIO}/`);
  check('Paquete con un byte cambiado: se rechaza por firma y no cambia nada', bad.result.ok === false && afterBad.signal.id !== 'threat', JSON.stringify(bad.result));

  served = good;
  const ok = await lg.sw.evaluate(() => handle({ type: 'update-now' }));
  const afterOk = await evalUrl(`https://${DOMINIO}/`);
  check('Paquete bien firmado: se verifica en Chrome real y la lista nueva rige', ok.result.ok === true && afterOk.signal.id === 'threat', JSON.stringify(ok.result) + ' ' + afterOk.signal.id);

  const st = await lg.sw.evaluate(() => handle({ type: 'status' }));
  check('El estado reporta la fecha del paquete aplicado', st.update.builtAt === builtAt && st.data.feed.date === builtAt, st.update.builtAt);
  const stored = await lg.sw.evaluate(async () => { const r = await chrome.storage.local.get('listUpdate'); return typeof r.listUpdate === 'string' ? r.listUpdate.length : 0; });
  check('El paquete verificado queda guardado para el próximo arranque', stored === good.length, String(stored));

  // Popup: el interruptor refleja el estado y apagarlo detiene la descarga
  const pop = await lg.context.newPage();
  const errs = [];
  pop.on('pageerror', (e) => errs.push(String(e)));
  await pop.goto(`chrome-extension://${lg.extensionId}/popup/popup.html`);
  await sleep(500);
  const on = await pop.locator('#auto-update').isChecked();
  const line = await pop.locator('#update-status').textContent();
  check('Popup: el interruptor está activo y dice cuándo fue la última revisión', on && /Última revisión/.test(line), line);
  await pop.screenshot({ path: path.join(process.env.SHOT_DIR || IMG, '_popup-lista.png'), fullPage: true }).catch(() => {});
  await pop.locator('#auto-update').uncheck();
  await sleep(500);
  const after = await lg.sw.evaluate(async () => (await chrome.storage.local.get('settings')).settings || {});
  const hitsBefore = hits;
  served = good;
  const skipped = await lg.sw.evaluate(() => handle({ type: 'update-now' }));
  check('Popup: apagarlo guarda el ajuste y la extensión deja de pedir la lista', after.autoUpdate === false && skipped.result.skipped === 'desactivado' && hits === hitsBefore, JSON.stringify({ after: after.autoUpdate, skipped: skipped.result, nuevasPeticiones: hits - hitsBefore }));
  check('Popup: sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await lg.context.close();
}

// ───────────────────────── H. Red de seguridad (webRequest): puertas que el hook no ve ─────────────────────────
if (!only || only === 'red') {
  console.log('\nH. Red de seguridad: Workers y service workers (el hook no llega ahí; la 1.ª petición sale, el resto se corta)');
  const rs = await launch({ headless: !args.includes('--headed') });
  await setMode(rs.sw, 'enforce');
  const plain = await launch({ noExtension: true, headless: !args.includes('--headed') });
  const NAMES = { worker: 'Worker', sw: 'service worker' };
  const run = async (ctx, id) => {
    clearLog();
    const page = await ctx.newPage();
    await page.goto(`http://redteam.localhost:${PORT}/redteam.html`);
    await sleep(400);
    const t = `rtnet${id}${Date.now()}`;
    await page.evaluate(async ([i, tok]) => { await window.__redteam.ATTACKS.find((x) => x.id === i).run(tok); }, [id, t]);
    await sleep(900);
    const hits = log.filter((e) => (e.path + (e.query || '') + (e.body || '')).includes(t)).length;
    return { page, hits };
  };
  for (const id of ['worker', 'sw']) {
    const ctl = await run(plain.context, id);
    check(`Control sin extensión (${NAMES[id]}): salen las 6 peticiones`, ctl.hits === 6, `salieron ${ctl.hits}`);
    await ctl.page.close();

    const r = await run(rs.context, id);
    check(`${NAMES[id]}: la 1.ª sale (webRequest no puede cancelar) y el resto se corta`, r.hits >= 1 && r.hits <= 2, `salieron ${r.hits} de 6`);
    check(`${NAMES[id]}: se avisa en la página principal («YA SALIÓ»)`, (await overlayCount(r.page)) === 1);
    const rules = await rs.sw.evaluate(async () => (await chrome.declarativeNetRequest.getSessionRules()).length);
    check(`${NAMES[id]}: queda una regla de sesión que corta ese destino`, rules >= 1, `reglas: ${rules}`);
    await r.page.keyboard.press('Escape');
    await rs.sw.evaluate(async () => { const x = await chrome.declarativeNetRequest.getSessionRules(); await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: x.map((y) => y.id) }); });
    await r.page.close();
  }
  const c = await counters(rs.sw);
  check('El contador anota dos incidentes (no una cuenta por petición)', c.netBlock === 2 && c.net >= 2, JSON.stringify({ net: c.net, netBlock: c.netBlock }));
  await plain.context.close();
  await rs.context.close();
}

// ───────────────────────── I. Teclas sueltas con alguien escribiendo de verdad ─────────────────────────
if (!only || only === 'teclas') {
  console.log('\nI. Un carácter por petición mientras la persona teclea (la 1.ª que se detiene deja salir las anteriores)');
  const CLABE = '072000123456789013';
  const tk = await launch({ headless: !args.includes('--headed') });
  await setMode(tk.sw, 'enforce');
  const typeIt = async (mode, text, delay) => {
    clearLog();
    const page = await tk.context.newPage();
    const tok = `rtk${mode}${Date.now()}`;
    await page.goto(`http://banco-ejemplo.localhost:${PORT}/teclado.html?mode=${mode}&t=${tok}`);
    await sleep(300);
    await page.locator('#cc').click();
    await page.keyboard.press('Escape'); // por si el aviso previo salió al enfocar
    await page.locator('#cc').pressSequentially(text, { delay, timeout: 0 });
    await sleep(900);
    const sent = log.filter((e) => e.path.includes(tok)).length;
    const shown = await overlayCount(page);
    await page.keyboard.press('Escape');
    await page.close();
    return { sent, shown };
  };
  const cases = [
    ['base', 'tecleando normal (120 ms por tecla)', CLABE, 120, 2],
    ['hosts', 'rotando el subdominio en cada tecla', CLABE, 120, 2],
    ['campos', 'rotando el nombre del parámetro en cada tecla', CLABE, 120, 2],
    ['base', 'tecleando MUY despacio (pausas de 16 s)', '07200', 16000, 2],
  ];
  for (const [mode, label, text, delay, max] of cases) {
    const r = await typeIt(mode, text, delay);
    check(`Teclas — ${label}: salen a lo sumo ${max} de ${text.length}`, r.sent <= max, `salieron ${r.sent}; aviso en pantalla: ${r.shown}`);
  }
  // Lo contrario: un destino legítimo no debe notar nada (misma página, las teclas van al banco verdadero)
  {
    clearLog();
    const page = await tk.context.newPage();
    const tok = `rtok${Date.now()}`;
    await page.goto(`http://banco-ejemplo.localhost:${PORT}/teclado.html?mode=confiable&t=${tok}`);
    await sleep(300);
    await page.locator('#cc').click();
    await page.locator('#cc').pressSequentially(CLABE, { delay: 40, timeout: 0 });
    await sleep(900);
    const sent = log.filter((e) => e.path.includes(tok)).length;
    const shown = await overlayCount(page);
    check('Destino legítimo (banco verdadero): llegan las 18 teclas y no hay ningún aviso', sent === 18 && shown === 0, `salieron ${sent}; avisos: ${shown}`);
    await page.close();
  }
  // Cifrado: la persona escribe de verdad la CLABE; el kit la cifra con XOR, la manda y borra el campo en la misma línea
  {
    clearLog();
    const page = await tk.context.newPage();
    const tok = `rtcif${Date.now()}`;
    await page.goto(`http://banco-ejemplo.localhost:${PORT}/cifrado.html?t=${tok}`);
    await sleep(300);
    await page.locator('#cc').click();
    await page.keyboard.press('Escape');
    await page.locator('#cc').pressSequentially(CLABE, { delay: 30, timeout: 0 });
    await page.locator('#go').click();
    await sleep(900);
    const sent = log.filter((e) => e.path.includes(tok)).length;
    const shown = await overlayCount(page);
    check('Cifrado (XOR) y campo borrado de inmediato: se detiene (la persona lo tecleó de verdad)', sent === 0 && shown === 1, `salieron ${sent}; aviso: ${shown}`);
    await page.keyboard.press('Escape');
    await page.close();
  }
  await tk.context.close();
}

// ───────────────────────── C. Modo sombra ─────────────────────────
if (!only || only === 'monitor') {
  console.log('\nC. Modo sombra');
  await setMode(sw, 'monitor');
  await resetCounters(sw);
  clearLog();
  const page = await context.newPage();
  await submitDemo(page, 'izquierda');
  await sleep(400);
  check('Modo sombra: no detiene', arrivedFor('banorte-seguro.example.localhost').length === 1 && (await overlayCount(page)) === 0);
  const c = await counters(sw);
  check('Modo sombra: sí cuenta el bloqueo que habría hecho', c.block === 1, JSON.stringify({ block: c.block, byMode: c.byMode }));
  await page.close();
  await setMode(sw, 'enforce');
}

// ───────────────────────── D. Red Team ─────────────────────────
const redteam = [];
if (!only || only === 'redteam') {
  console.log('\nD. Red Team (modo protección, cancelando cada aviso)');
  await setMode(sw, 'enforce');
  const page = await context.newPage();
  await page.goto(`http://redteam.localhost:${PORT}/redteam.html`);
  await sleep(400);
  const ids = await page.evaluate(() => window.__redteam.ATTACKS.map((a) => ({ id: a.id, name: a.name, level: a.level })));
  for (const a of ids) {
    if (a.id === 'location') continue;
    let stop = false;
    const canceller = (async () => { while (!stop) { await sleep(250); try { await page.keyboard.press('Escape'); } catch (_) { /* nada */ } } })();
    const arrived = await page.evaluate(async (id) => {
      const atk = window.__redteam.ATTACKS.find((x) => x.id === id);
      return window.__redteam.attack(atk);
    }, a.id);
    stop = true;
    await canceller;
    redteam.push({ ...a, arrived });
    const expectedHole = a.level === 'v2' || a.level === 'red';
    console.log(`  ${arrived ? (expectedHole ? '◐' : '✘') : '✔'} ${a.name.padEnd(30)} ${arrived ? 'LLEGÓ' : 'detenido'}${expectedHole ? (a.level === 'red' ? ' (1.ª sale; se corta el resto)' : ' (v2)') : ''}`);
    // Cada ataque se juzga solo: se borran las reglas de corte que la red de seguridad haya puesto
    await sw.evaluate(async () => { const r = await chrome.declarativeNetRequest.getSessionRules(); await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: r.map((x) => x.id) }); });
  }
  // location.href: puede sacar a la página, se prueba aparte
  {
    const loc = ids.find((x) => x.id === 'location');
    const t = 'rtloc' + Date.now();
    let stop = false;
    const canceller = (async () => { while (!stop) { await sleep(250); try { await page.keyboard.press('Escape'); } catch (_) { /* nada */ } } })();
    await page.evaluate((tok) => {
      location.href = `http://banorte-seguro.example.localhost:${location.port}/r?clabe=072000123456789013&token=${tok}`;
    }, t).catch(() => {});
    await sleep(1800);
    stop = true;
    await canceller;
    const arrived = log.some((e) => e.path.includes(t));
    redteam.push({ ...loc, arrived });
    console.log(`  ${arrived ? '✘' : '✔'} ${loc.name.padEnd(30)} ${arrived ? 'LLEGÓ' : 'detenido'}`);
  }
  await page.goto(`http://redteam.localhost:${PORT}/redteam.html`);
  await page.close();
  const holes = redteam.filter((r) => r.arrived && r.level !== 'v2' && r.level !== 'red');
  check(`Red Team: ningún hueco fuera de los declarados como v2`, holes.length === 0, holes.map((h) => h.name).join(', '));
}

// ───────────────────────── D2. Control: los mismos ataques SIN la extensión ─────────────────────────
// Si un ataque «se detiene» sin extensión, el ataque está mal hecho y su verde no vale nada.
const control = [];
if (!only || only === 'redteam' || only === 'control') {
  console.log('\nD2. Control sin extensión (todos deben llegar)');
  const plain = await launch({ noExtension: true });
  const page = await plain.context.newPage();
  await page.goto(`http://redteam.localhost:${PORT}/redteam.html`);
  await sleep(300);
  const ids = await page.evaluate(() => window.__redteam.ATTACKS.map((a) => ({ id: a.id, name: a.name, level: a.level })));
  for (const a of ids) {
    if (a.id === 'location' || a.id === 'tamper') continue;
    const arrived = await page.evaluate(async (id) => window.__redteam.attack(window.__redteam.ATTACKS.find((x) => x.id === id)), a.id);
    control.push({ ...a, arrived });
  }
  await plain.context.close();
  const broken = control.filter((c) => !c.arrived);
  check(`Control: sin extensión, ${control.length - broken.length}/${control.length} ataques llegan`, broken.length === 0, broken.map((b) => b.name).join(', '));
}

// ───────────────────────── E. Rendimiento ─────────────────────────
if (!only || only === 'perf') {
  console.log('\nE. Rendimiento');
  const page = await context.newPage();
  await page.goto(`http://redteam.localhost:${PORT}/redteam.html`);
  const t = await page.evaluate(async () => {
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) await fetch('/sink/check?token=nada' + i);
    return (performance.now() - t0) / 50;
  });
  check('fetch sin datos sensibles: costo por petición', t < 30, `${t.toFixed(1)} ms promedio (incluye la red local)`);
  await page.close();
}

await context.close();
server.close();

const report = { at: new Date().toISOString(), extensionId, results, redteam, control, failures };
fs.writeFileSync(path.join(ROOT, 'docs', 'e2e-report.json'), JSON.stringify(report, null, 2));
console.log(`\n${failures ? '✘' : '✔'} ${results.length - failures}/${results.length} verificaciones` + (redteam.length ? ` · Red Team: ${redteam.filter((r) => !r.arrived).length}/${redteam.length} detenidos` : ''));
process.exit(failures ? 1 : 0);
