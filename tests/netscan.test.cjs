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

// ───────── bloques opacos (cifrado u ofuscación) ─────────
const op = (value, name = 'p') => S.opaqueCandidates([{ name, value }]);
const xor = (txt, k = 0x5a) => Buffer.from([...txt].map((c) => c.charCodeAt(0) ^ k)).toString('base64');

test('opaco: reconoce lo que sale de un XOR, AES, hex y CryptoJS, con su tamaño ya decodificado', () => {
  const x = op(xor(CLABE));
  assert.equal(x.length, 1);
  assert.equal(x[0].bytes, 18, 'un XOR conserva el largo: 18 bytes');
  assert.equal(x[0].kind, 'base64');
  const aes = require('node:crypto').randomBytes(46).toString('base64');
  assert.equal(op(aes)[0].bytes, 46);
  assert.deepEqual(op(require('node:crypto').randomBytes(24).toString('hex'))[0], { name: 'p', bytes: 24, kind: 'hex' });
  const cj = 'U2FsdGVkX1+' + require('node:crypto').randomBytes(30).toString('base64').replace(/[=]/g, '');
  assert.equal(op(cj)[0].kind, 'cryptojs');
  assert.equal(op(Buffer.from(CLABE).toString('base64').replace(/=+$/, ''))[0].bytes, 18, 'sin relleno también');
});

test('opaco: lo que parece inocente a simple vista no cuenta', () => {
  const noes = {
    jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk',
    uuid: '123e4567-e89b-12d3-a456-426614174000',
    'palabra larga': 'internacionalizacionabcdefg',
    'solo números': '12345678901234567890',
    corto: 'aB3dE5gH7jK9',
    'con espacios': 'hola esto es un texto normal con 12 numeros',
    vacío: '',
  };
  for (const [n, v] of Object.entries(noes)) assert.deepEqual(op(v), [], n);
  assert.deepEqual(S.opaqueCandidates(null), []);
  assert.deepEqual(S.opaqueCandidates([{ name: 'x' }, null]), []);
});
