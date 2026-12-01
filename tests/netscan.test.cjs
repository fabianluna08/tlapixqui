// Escaneo compartido de peticiones (core/netscan.js): lo usan el hook de la página y la red de seguridad.
const test = require('node:test');
const assert = require('node:assert/strict');
const NS = require('../tools/lib/load-core.cjs').load();
const S = NS.netscan;
const CLABE = '072000123456789013';
const scan = (req, o) => S.scanRequest(req, Object.assign({ base: 'https://x.example/' }, o));
const types = (fs) => fs.map((f) => f.type).sort();

test('JSON anidado, urlencoded, texto y query se leen igual', () => {
  assert.deepEqual(types(scan({ url: 'https://x.example/a', body: { type: 'text', text: JSON.stringify({ a: { b: { clabe: CLABE } } }) } })), ['clabe']);
  assert.deepEqual(types(scan({ url: 'https://x.example/a', body: { type: 'text', text: 'beneficiario=Ana&clabe=' + CLABE } })), ['clabe']);
  assert.deepEqual(types(scan({ url: 'https://x.example/a?c=' + CLABE })), ['clabe']);
  assert.deepEqual(types(scan({ url: 'https://x.example/a', body: { type: 'text', text: 'Nueva víctima\nCLABE: ' + CLABE } })), ['clabe']);
  assert.deepEqual(types(scan({ url: 'https://x.example/a', body: { type: 'form', entries: [['clabe', CLABE]] } })), ['clabe']);
});

test('disfrazado: base64 y separadores se reconocen', () => {
  const b64 = Buffer.from(JSON.stringify({ clabe: CLABE })).toString('base64');
  const f = scan({ url: 'https://x.example/a', body: { type: 'text', text: 'd=' + b64 } });
  assert.deepEqual(types(f), ['clabe']);
  assert.ok(f[0].via.includes('base64'));
  assert.deepEqual(types(scan({ url: 'https://x.example/a', body: { type: 'text', text: JSON.stringify({ c: '072 000 123-456.789 013' }) } })), ['clabe']);
});

test('tarjeta en envíos de fondo: la llave decide; un ID de telemetría que pasa Luhn no es tarjeta', () => {
  const tel = { url: 'https://t.example/log', body: { type: 'text', text: JSON.stringify({ device_id: '5555555555554444', ts: 1764300000 }) } };
  assert.deepEqual(types(scan(tel)), [], 'sin contexto de tarjeta y sin que nadie la teclee');
  const cc = { url: 'https://t.example/pago', body: { type: 'text', text: 'cc=4242424242424242&token=1' } };
  assert.deepEqual(types(scan(cc)), ['card'], 'la llave «cc» lo dice');
  assert.deepEqual(types(scan(tel, { typedCard: (v) => v === '5555555555554444' })), ['card'], 'la persona la tecleó (solo lo sabe el content script)');
});

test('contraseñas rastreadas (solo el content script las conoce) y ruta con dígitos', () => {
  const r = { url: 'https://x.example/a', body: { type: 'text', text: 'x=mi-clave-secreta-9' } };
  assert.deepEqual(types(scan(r)), []);
  assert.deepEqual(types(scan(r, { taints: [{ type: 'password', value: 'mi-clave-secreta-9', detail: 'Contraseña' }] })), ['password']);
  assert.deepEqual(types(scan({ url: 'https://x.example/k/' + CLABE + '/ok' })), ['clabe']);
});

test('entradas raras no truenan', () => {
  for (const req of [{ url: 'no es url' }, { url: 'https://x.example/', body: {} }, { url: 'https://x.example/', body: { type: 'text', text: '' } }, { url: 'https://x.example/', body: { type: 'text', text: '{"a":' } }])
    assert.doesNotThrow(() => scan(req));
});
