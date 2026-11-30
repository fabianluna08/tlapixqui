// La actualización de listas dentro del service worker (background.js con un `chrome` simulado).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto: wc } = require('node:crypto');
const CORE = require('../tools/lib/load-core.cjs').load();

const EXT = path.join(__dirname, '..', 'extension');
const DOMAIN = 'solo-en-la-actualizacion.example';

async function newKey() {
  const pair = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = await wc.subtle.exportKey('jwk', pair.publicKey);
  return { priv: pair.privateKey, jwk: { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y } };
}
// Fechas relativas a la lista empaquetada (nunca en el futuro real ni anteriores a lo empaquetado)
const at = (hours) => new Date(Date.parse(CORE.data.threatFeed.date) + hours * 3600e3).toISOString();
// Tamaño realista: el filtro se dimensiona como el empaquetado (las pruebas solo agregan unos cuantos dominios)
function feedWith(domains, date) {
  const n = CORE.data.threatFeed.n;
  const f = CORE.bloom.create(n, 1e-5);
  for (const d of domains) CORE.bloom.add(f, d);
  return { source: 'Prueba', license: 'MIT', date, n, p: 1e-5, m: f.m, k: f.k, bits: CORE.bloom.toBase64(f.bits) };
}
async function envelope(key, builtAt, domains = [DOMAIN], kid = 'k1', feedDate = builtAt) {
  const payload = JSON.stringify({ v: 1, builtAt, threatFeed: feedWith(domains, feedDate), popular: { source: 'Prueba', date: builtAt, list: Array.from({ length: 1200 }, (_, i) => `sitio${i}.com`).join(',') } });
  const sig = Buffer.from(await wc.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.priv, Buffer.from(payload, 'utf8'))).toString('base64');
  return JSON.stringify({ v: 1, kid, payload, sig });
}
const resp = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (k) => headers[k.toLowerCase()] || null }, text: async () => body });

/** Arranca background.js con un chrome simulado. `fetchImpl` simula la red; `key` es la llave que «la extensión» conoce. */
async function boot({ key, localStore = {}, managed = {}, fetchImpl }) {
  let listener = null;
  const fetchCalls = [];
  const chrome = {
    runtime: { id: 'yo', getManifest: () => ({ version: 'test' }), onMessage: { addListener: (fn) => { listener = fn; } } },
    storage: {
      managed: { get: async () => managed },
      local: {
        get: async (keys) => { const out = {}; for (const k of [].concat(keys)) if (k in localStore) out[k] = localStore[k]; return out; },
        set: async (o) => { Object.assign(localStore, o); },
        remove: async (ks) => { for (const k of [].concat(ks)) delete localStore[k]; },
      },
      onChanged: { addListener() {} },
    },
    tabs: { sendMessage: async () => ({ ok: true }) },
  };
  // Los avisos de 8 s del arranque no deben dejar el proceso colgado ni disparar solos
  const timers = (fn, ms) => { const t = setTimeout(fn, ms >= 5000 ? 2 ** 30 : ms); if (t.unref) t.unref(); return t; };
  const ctx = vm.createContext({
    chrome, console, setTimeout: timers, clearTimeout, URL, URLSearchParams, TextEncoder, TextDecoder, atob, btoa, AbortController,
    crypto: wc, fetch: async (...a) => { fetchCalls.push(a); return fetchImpl(...a); },
  });
  ctx.self = ctx;
  ctx.importScripts = (...files) => { for (const f of files) vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8'), ctx, { filename: f }); };
  vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx, { filename: 'background.js' });
  ctx.DNSShield.updateKeys = [{ kid: 'k1', jwk: key.jwk }]; // «la extensión» conoce la llave de la prueba
  const ask = (msg) => new Promise((res) => listener(msg, { id: 'yo' }, res));
  const finding = { type: 'clabe', masked: '····9013', detail: 'CLABE', via: [], fields: ['clabe'] };
  const decide = (dest = `https://${DOMAIN}/k`) => ask({ type: 'decide', dest, page: dest, channel: 'form', findings: [finding] });
  const settle = () => new Promise((r) => setTimeout(r, 120)); // deja correr applyStoredUpdate
  return { ask, decide, localStore, fetchCalls, settle, ctx };
}

test('sin actualización, el dominio solo conocido por la lista nueva es «desconocido» (no se bloquea)', async () => {
  const key = await newKey();
  const b = await boot({ key, fetchImpl: async () => resp(500, '') });
  await b.settle();
  const r = await b.decide();
  assert.equal(r.rep.signal.id, 'unknown');
  assert.notEqual(r.decision.action, 'block');
});

test('arranque: un paquete válido guardado se aplica', async () => {
  const key = await newKey();
  const b = await boot({ key, localStore: { listUpdate: await envelope(key, at(2)) }, fetchImpl: async () => resp(500, '') });
  await b.settle();
  const r = await b.decide();
  assert.equal(r.rep.signal.id, 'threat', 'la lista guardada ya rige al arrancar');
  assert.equal(r.decision.action, 'block');
});

test('arranque: un paquete guardado con la firma rota se ignora y se borra', async () => {
  const key = await newKey(); const otra = await newKey();
  const b = await boot({ key, localStore: { listUpdate: await envelope(otra, at(2)) }, fetchImpl: async () => resp(500, '') });
  await b.settle();
  assert.equal((await b.decide()).rep.signal.id, 'unknown');
  assert.equal(b.localStore.listUpdate, undefined, 'el paquete inválido se descartó del almacenamiento');
});

test('arranque: un paquete guardado más viejo que la lista empaquetada se ignora (salió versión nueva de la extensión)', async () => {
  const key = await newKey();
  const b = await boot({ key, localStore: { listUpdate: await envelope(key, at(-24 * 30)) }, fetchImpl: async () => resp(500, '') });
  await b.settle();
  assert.equal((await b.decide()).rep.signal.id, 'unknown');
});

test('descarga: un paquete válido se aplica, se guarda y manda el etag la próxima vez', async () => {
  const key = await newKey();
  const env = await envelope(key, at(2));
  const b = await boot({ key, fetchImpl: async () => resp(200, env, { etag: '"v1"' }) });
  await b.settle();
  const r = await b.ask({ type: 'update-now' });
  assert.equal(r.result.ok, true);
  assert.equal((await b.decide()).rep.signal.id, 'threat');
  assert.equal(b.localStore.listUpdate, env, 'se guardó el paquete completo para el próximo arranque');
  assert.equal(b.localStore.listUpdateMeta.etag, '"v1"');
  assert.equal(b.localStore.listUpdateMeta.lastError, null);
  assert.equal(b.fetchCalls[0][0], 'https://fabianluna08.github.io/tlapixqui/lista/lista.json');
  const o = b.fetchCalls[0][1];
  assert.equal(o.credentials, 'omit'); assert.equal(o.referrerPolicy, 'no-referrer');
  await b.ask({ type: 'update-now' });
  assert.equal(b.fetchCalls[1][1].headers['If-None-Match'], '"v1"');
});

test('descarga: con la firma mala no cambia nada y se anota el error', async () => {
  const key = await newKey(); const otra = await newKey();
  const b = await boot({ key, fetchImpl: async () => resp(200, await envelope(otra, at(2)), { etag: '"x"' }) });
  await b.settle();
  const r = await b.ask({ type: 'update-now' });
  assert.equal(r.result.ok, false);
  assert.equal(b.localStore.listUpdate, undefined);
  assert.equal(b.localStore.listUpdateMeta.lastError, 'firma');
  assert.equal((await b.decide()).rep.signal.id, 'unknown', 'la lista empaquetada sigue intacta');
});

test('descarga: si se cae la red, se sigue con lo que hay y se reintenta pronto', async () => {
  const key = await newKey();
  const b = await boot({ key, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  await b.settle();
  const r = await b.ask({ type: 'update-now' });
  assert.equal(r.result.ok, false);
  assert.equal(b.localStore.listUpdateMeta.lastError, 'red');
  assert.notEqual((await b.decide()).decision.action, undefined, 'sigue decidiendo normal');
});

test('regresión: no se puede volver a un paquete más viejo aunque esté bien firmado', async () => {
  const key = await newKey();
  // Caso real: la lista trae la fecha de su ORIGEN (anterior a la hora en que se armó el paquete).
  // Un piso de fecha mal calculado (la fecha de la lista actual en vez de la del paquete) dejaría pasar al viejo.
  const nuevo = await envelope(key, at(3), [DOMAIN], 'k1', at(0.1));
  const viejo = await envelope(key, at(2), ['otro-dominio.example'], 'k1', at(0.05));
  let sirve = nuevo;
  const b = await boot({ key, fetchImpl: async () => resp(200, sirve) });
  await b.settle();
  await b.ask({ type: 'update-now' });
  assert.equal((await b.decide()).rep.signal.id, 'threat');
  sirve = viejo; // un atacante en la red (o un caché viejo) sirve el paquete anterior, que sí está firmado
  await b.ask({ type: 'update-now' });
  assert.equal((await b.decide()).rep.signal.id, 'threat', 'sigue con el nuevo: el viejo no pisa');
  assert.equal(b.localStore.listUpdate, nuevo);
});

test('política autoUpdate:false: no se hace ninguna petición de red', async () => {
  const key = await newKey();
  const b = await boot({ key, managed: { autoUpdate: false }, fetchImpl: async () => resp(200, await envelope(key, at(2))) });
  await b.settle();
  await new Promise((r) => setTimeout(r, 150));
  const r = await b.ask({ type: 'update-now' });
  assert.equal(r.result.skipped, 'desactivado');
  assert.equal(b.fetchCalls.length, 0, 'cero peticiones');
});

test('«status» informa el estado de la actualización', async () => {
  const key = await newKey();
  const b = await boot({ key, fetchImpl: async () => resp(200, await envelope(key, at(2))) });
  await b.settle();
  await b.ask({ type: 'update-now' });
  const st = await b.ask({ type: 'status' });
  assert.equal(st.update.auto, true);
  assert.equal(st.update.builtAt, at(2));
  assert.ok(st.update.lastOk > 0);
  assert.equal(st.data.feed.date, at(2), 'el popup muestra la fecha de la lista nueva');
});
