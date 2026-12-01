// La política administrada tarda en llegar al arrancar: mientras tanto rige el último respaldo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EXT = path.join(__dirname, '..', 'extension');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Carga background.js en un contexto aislado con un `chrome` simulado. */
function boot({ localStore = {}, managed = {}, managedDelay = 600, managedFails = false }) {
  const writes = [];
  let listener = null;
  const chrome = {
    runtime: { id: 'yo', getManifest: () => ({ version: 'test' }), onMessage: { addListener: (fn) => { listener = fn; } } },
    storage: {
      managed: { get: () => new Promise((res, rej) => setTimeout(() => (managedFails ? rej(new Error('sin política')) : res(managed)), managedDelay)) },
      local: {
        get: async (keys) => { const out = {}; for (const k of [].concat(keys)) if (k in localStore) out[k] = localStore[k]; return out; },
        set: async (o) => { Object.assign(localStore, o); writes.push(o); },
      },
      onChanged: { addListener() {} },
    },
    tabs: { sendMessage: async () => ({ ok: true }) },
  };
  // Las APIs web que un service worker trae y un contexto vm no
  const ctx = vm.createContext({ chrome, console, setTimeout, clearTimeout, URL, URLSearchParams, TextEncoder, TextDecoder, atob, btoa });
  ctx.self = ctx;
  ctx.importScripts = (...files) => { for (const f of files) vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8'), ctx, { filename: f }); };
  vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx, { filename: 'background.js' });
  const ask = (msg) => new Promise((res) => listener(msg, { id: 'yo' }, res));
  const finding = { type: 'clabe', masked: '····9013', detail: 'CLABE', via: [], fields: ['clabe'] };
  const decide = () => ask({ type: 'decide', dest: 'https://banorte-seguro.example/k', page: 'https://banorte-seguro.example/', channel: 'form', findings: [finding] });
  return { ask, decide, localStore, writes };
}

test('arranque: sin respaldo, los primeros segundos rige lo local (se puede saltar el bloqueo)', async () => {
  const b = boot({ managed: { allowOverride: false } });
  const r = await b.decide();
  assert.equal(r.decision.action, 'block');
  assert.equal(r.decision.canOverride, true, 'sin respaldo todavía no se conoce la política');
});

test('arranque: con respaldo, allowOverride:false rige desde el primer instante', async () => {
  const b = boot({ localStore: { managedSnapshot: { allowOverride: false } }, managed: { allowOverride: false } });
  const r = await b.decide();
  assert.equal(r.decision.action, 'block');
  assert.equal(r.decision.canOverride, false, 'el respaldo se aplicó antes de que storage.managed respondiera');
});

test('la política real llega y se guarda como respaldo', async () => {
  const b = boot({ managed: { allowOverride: false, mode: 'enforce' }, managedDelay: 150 });
  await sleep(450);
  const r = await b.decide();
  assert.equal(r.decision.canOverride, false);
  assert.deepEqual(b.localStore.managedSnapshot, { allowOverride: false, mode: 'enforce' });
});

test('si el administrador quita la política, el respaldo viejo deja de aplicar', async () => {
  const b = boot({ localStore: { managedSnapshot: { allowOverride: false } }, managed: {}, managedDelay: 150 });
  await sleep(450);
  const r = await b.decide();
  assert.equal(r.decision.canOverride, true, 'ya no hay política: se puede');
  assert.deepEqual(b.localStore.managedSnapshot, {}, 'el respaldo se vació');
});

test('si storage.managed falla, se conserva el respaldo (falla hacia lo más estricto)', async () => {
  const b = boot({ localStore: { managedSnapshot: { allowOverride: false } }, managedFails: true, managedDelay: 100 });
  await sleep(400);
  const r = await b.decide();
  assert.equal(r.decision.canOverride, false);
});
