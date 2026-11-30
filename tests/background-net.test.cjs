// La red de seguridad (webRequest) dentro del service worker: background.js con un `chrome` simulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EXT = path.join(__dirname, '..', 'extension');
const CLABE = '072000123456789013';
const IMITACION = 'https://banorte-seguro.example/api/collect';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Los objetos creados dentro del vm son de otro «reino»: se comparan por contenido, no por prototipo
const plain = (x) => JSON.parse(JSON.stringify(x));

function boot({ managed = {}, localStore = {}, tabsForOrigin = [], dnrFails = false } = {}) {
  let msgListener = null, netListener = null;
  const rules = [], sent = [];
  const chrome = {
    runtime: { id: 'yo', getManifest: () => ({ version: 'test' }), onMessage: { addListener: (fn) => { msgListener = fn; } } },
    storage: {
      managed: { get: async () => managed },
      local: {
        get: async (keys) => { const out = {}; for (const k of [].concat(keys)) if (k in localStore) out[k] = localStore[k]; return out; },
        set: async (o) => { Object.assign(localStore, o); }, remove: async () => {},
      },
      onChanged: { addListener() {} },
    },
    webRequest: { onBeforeRequest: { addListener: (fn, filter, extra) => { netListener = { fn, filter, extra }; } } },
    declarativeNetRequest: { updateSessionRules: async (o) => { if (dnrFails) throw new Error('sin permiso'); rules.push(...o.addRules); } },
    tabs: { sendMessage: async (id, msg, opts) => { sent.push({ id, msg, opts }); return { ok: true }; }, query: async () => tabsForOrigin },
  };
  const timers = (fn, ms) => { const t = setTimeout(fn, ms >= 5000 ? 2 ** 30 : ms); if (t.unref) t.unref(); return t; };
  const ctx = vm.createContext({ chrome, console, setTimeout: timers, clearTimeout, URL, URLSearchParams, TextEncoder, TextDecoder, atob, btoa, AbortController, fetch: async () => ({ ok: false, status: 500 }) });
  ctx.self = ctx;
  ctx.importScripts = (...files) => { for (const f of files) vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8'), ctx, { filename: f }); };
  vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx, { filename: 'background.js' });
  const ask = (msg, sender = { id: 'yo' }) => new Promise((res) => msgListener(msg, sender, res));
  // dispara una petición como lo haría Chrome y espera a que el service worker termine de decidir
  const fire = async (d) => { netListener.fn(Object.assign({ method: 'POST', tabId: 7, type: 'xmlhttprequest', initiator: 'https://banorte-seguro.example', url: IMITACION }, d)); await sleep(450); };
  const counters = async () => (await ask({ type: 'status' })).counters;
  return { ask, fire, rules, sent, counters, netListener: () => netListener };
}
const raw = (obj) => ({ raw: [{ bytes: Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj), 'utf8').buffer.slice(0) }] });
const rawExact = (text) => { const b = Buffer.from(text, 'utf8'); return { raw: [{ bytes: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }] }; };

test('se registra solo con los permisos justos: todas las URLs, con cuerpo, y sin tipos de fuentes/estilos/medios', () => {
  const b = boot();
  const l = b.netListener();
  assert.deepEqual(plain(l.filter.urls), ['<all_urls>']);
  assert.deepEqual(plain(l.extra), ['requestBody']);
  for (const t of ['stylesheet', 'font', 'media']) assert.ok(!l.filter.types.includes(t), t);
});

test('JSON con la CLABE a una imitación (hook esquivado): se detecta, se corta lo siguiente y se avisa', async () => {
  const b = boot();
  await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 1);
  assert.equal(b.rules[0].action.type, 'block');
  assert.deepEqual(plain(b.rules[0].condition.requestDomains), ['banorte-seguro.example']);
  assert.deepEqual(plain(b.rules[0].condition.tabIds), [7], 'solo esa pestaña');
  assert.equal(b.sent.length, 1);
  assert.equal(b.sent[0].id, 7);
  assert.equal(b.sent[0].opts.frameId, 0, 'al marco superior');
  assert.equal(b.sent[0].msg.type, 'net-alert');
  assert.equal(b.sent[0].msg.model.title, 'YA SALIÓ');
  assert.match(b.sent[0].msg.model.reason, /primera petición ya fue/, 'no promete lo que webRequest no puede hacer');
  const c = await b.counters();
  assert.equal(c.netBlock, 1);
  assert.equal(c.byType.clabe, 1);
});

test('el aviso no revela el dato completo (solo ····9013)', async () => {
  const b = boot();
  await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  const texto = JSON.stringify(b.sent[0].msg.model);
  assert.ok(!texto.includes(CLABE), 'el dato completo no viaja en el aviso');
  assert.ok(texto.includes('9013'));
});

test('detecta también formularios multipart y la CLABE en la query de un GET', async () => {
  const b = boot();
  await b.fire({ requestBody: { formData: { clabe: [CLABE] } }, url: 'https://banorte-seguro.example/f' });
  assert.equal(b.rules.length, 1);
  const b2 = boot();
  await b2.fire({ method: 'GET', type: 'image', url: 'https://banorte-seguro.example/pixel.gif?c=' + CLABE });
  assert.equal(b2.rules.length, 1);
});

test('petición de un service worker (sin pestaña): regla sin tabIds y aviso a las pestañas de ese origen', async () => {
  const b = boot({ tabsForOrigin: [{ id: 3 }, { id: 9 }] });
  await b.fire({ tabId: -1, requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules[0].condition.tabIds, undefined);
  assert.deepEqual(b.sent.map((s) => s.id).sort(), [3, 9]);
});

test('una sola regla y un solo aviso por pestaña y destino (aunque lleguen muchas peticiones)', async () => {
  const b = boot();
  for (let i = 0; i < 4; i++) await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 1);
  assert.equal(b.sent.length, 1);
  const c = await b.counters();
  assert.equal(c.net, 4, 'cuatro peticiones vistas');
  assert.equal(c.netBlock, 1, 'un solo incidente');
  assert.equal(c.byType.clabe, 1, 'y el tipo de dato se cuenta una vez por incidente');
});

test('destino confiable: no pasa nada', async () => {
  const b = boot();
  await b.fire({ url: 'https://banorte.com/transferir', initiator: 'https://banorte.com', requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 0);
});

test('si la persona ya aprobó ese envío con el aviso del hook, la red de seguridad no lo vuelve a marcar', async () => {
  const b = boot();
  await b.ask({ type: 'outcome', outcome: 'override', dest: IMITACION }, { id: 'yo', tab: { id: 7 } });
  await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 0);
  // pero otra pestaña no hereda esa aprobación
  await b.fire({ tabId: 8, requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 1);
});

test('modo sombra: solo cuenta, no corta ni avisa', async () => {
  const b = boot({ localStore: { settings: { mode: 'monitor' } } });
  await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 0);
  assert.equal((await b.counters()).netShadow, 1);
});

test('destino desconocido (aviso, no bloqueo): solo cuenta; no corta ni interrumpe', async () => {
  const b = boot();
  await b.fire({ url: 'https://tienda-nueva-xyz.example/pay', initiator: 'https://tienda-nueva-xyz.example', requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 0);
  assert.equal((await b.counters()).netWarn, 1);
});

test('un ID de telemetría que pasa Luhn no se confunde con tarjeta (ni siquiera hacia una imitación)', async () => {
  const b = boot();
  await b.fire({ requestBody: rawExact(JSON.stringify({ device_id: '5555555555554444', ts: 1764300000 })) });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 0);
});

test('se ignora lo que no hay que leer: sin cuerpo ni query, la propia extensión, esquemas raros y cuerpos enormes', async () => {
  const b = boot();
  await b.fire({ method: 'GET', requestBody: undefined, url: 'https://banorte-seguro.example/inicio.html' });
  await b.fire({ initiator: 'chrome-extension://abcdef', requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  await b.fire({ url: 'ftp://banorte-seguro.example/x', requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  const enorme = rawExact(JSON.stringify({ clabe: CLABE, relleno: 'x'.repeat(300 * 1024) }));
  await b.fire({ requestBody: enorme });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 0);
});

test('políticas: networkNet:false, hookNetwork:false y modo demo la apagan por completo', async () => {
  for (const managed of [{ networkNet: false }, { hookNetwork: false }, { mode: 'demo' }]) {
    const b = boot({ managed });
    await sleep(60);
    await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
    assert.equal(b.rules.length, 0, JSON.stringify(managed));
    assert.equal(b.sent.length, 0, JSON.stringify(managed));
  }
});

test('un tipo de dato apagado por política no se persigue', async () => {
  const b = boot({ managed: { types: { clabe: false } } });
  await sleep(60);
  await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 0);
});

test('si falla la regla de bloqueo, igual se avisa, pero sin decir que se cortó', async () => {
  const b = boot({ dnrFails: true });
  await b.fire({ requestBody: rawExact(JSON.stringify({ clabe: CLABE })) });
  assert.equal(b.rules.length, 0);
  assert.equal(b.sent.length, 1, 'el aviso sale igual');
  assert.equal(b.sent[0].msg.model.tag, null);
  assert.doesNotMatch(b.sent[0].msg.model.reason, /Cortamos/, 'no afirma algo que no pasó');
});
