// Actualización firmada de listas: núcleo (core/update.js). node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto: wc } = require('node:crypto');
const NS = require('../tools/lib/load-core.cjs').load();
const U = NS.update;

// ───────── ayudas ─────────
async function newKey() {
  const pair = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = await wc.subtle.exportKey('jwk', pair.publicKey);
  return { priv: pair.privateKey, jwk: { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y } };
}
function feedWith(domains, n) {
  const f = NS.bloom.create(Math.max(n || domains.length, 1000), 1e-5);
  for (const d of domains) NS.bloom.add(f, d);
  const total = Math.max(n || domains.length, 1000);
  return { source: 'Prueba', license: 'MIT', date: '2026-12-01T00:00:00.000Z', n: total, p: 1e-5, m: f.m, k: f.k, bits: NS.bloom.toBase64(f.bits) };
}
const popular = (extra) => ({ source: 'Prueba', date: '2026-12-01T00:00:00.000Z', list: Array.from({ length: 1200 }, (_, i) => `sitio${i}.com`).concat(extra || []).join(',') });
const payloadOf = (over) => Object.assign({ v: 1, builtAt: '2026-12-01T06:00:00.000Z', threatFeed: feedWith(['solo-en-la-actualizacion.example']), popular: popular(['popular-nuevo.com']) }, over);
async function sign(payload, key, kid = 'k1', tamper) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const sig = Buffer.from(await wc.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.priv, Buffer.from(text, 'utf8'))).toString('base64');
  return JSON.stringify({ v: 1, kid, payload: tamper ? tamper(text) : text, sig });
}
const NOW = Date.parse('2026-12-01T12:00:00.000Z');
const codeOf = async (p) => { try { await p; return null; } catch (e) { return e.code || 'sin-código:' + e.message; } };

test('un paquete bien firmado se acepta y cambia lo que el motor sabe', async () => {
  const key = await newKey();
  const env = await sign(payloadOf(), key);
  const before = NS.reputation.evaluate('https://solo-en-la-actualizacion.example/', {});
  assert.notEqual(before.signal.id, 'threat', 'antes de actualizar no está en ninguna lista');
  const { payload, kid } = await U.verifyEnvelope(env, { keys: [{ kid: 'k1', jwk: key.jwk }], now: NOW });
  assert.equal(kid, 'k1');
  const saved = { feed: NS.data.threatFeed, pop: NS.data.popular };
  try {
    U.apply(payload);
    assert.equal(NS.reputation.evaluate('https://solo-en-la-actualizacion.example/', {}).signal.id, 'threat');
    assert.equal(NS.reputation.evaluate('https://popular-nuevo.com/', {}).signal.id, 'popular');
  } finally {
    NS.data.threatFeed = saved.feed; NS.data.popular = saved.pop; NS.reputation._reset();
  }
});

test('si cambia un solo byte del contenido, la firma no coincide', async () => {
  const key = await newKey();
  const env = await sign(payloadOf(), key, 'k1', (t) => t.replace('Prueba', 'Pruebb'));
  assert.equal(await codeOf(U.verifyEnvelope(env, { keys: [{ kid: 'k1', jwk: key.jwk }], now: NOW })), 'firma');
});

test('firmado con otra llave (mismo nombre de llave) se rechaza', async () => {
  const real = await newKey(); const atacante = await newKey();
  const env = await sign(payloadOf(), atacante, 'k1');
  assert.equal(await codeOf(U.verifyEnvelope(env, { keys: [{ kid: 'k1', jwk: real.jwk }], now: NOW })), 'firma');
});

test('una llave que la extensión no conoce se rechaza', async () => {
  const key = await newKey();
  const env = await sign(payloadOf(), key, 'k9');
  assert.equal(await codeOf(U.verifyEnvelope(env, { keys: [{ kid: 'k1', jwk: key.jwk }], now: NOW })), 'llave');
});

test('rotación: con dos llaves empaquetadas, firma cualquiera de las dos', async () => {
  const k1 = await newKey(); const k2 = await newKey();
  const keys = [{ kid: 'k1', jwk: k1.jwk }, { kid: 'k2', jwk: k2.jwk }];
  assert.equal((await U.verifyEnvelope(await sign(payloadOf(), k2, 'k2'), { keys, now: NOW })).kid, 'k2');
  assert.equal((await U.verifyEnvelope(await sign(payloadOf(), k1, 'k1'), { keys, now: NOW })).kid, 'k1');
});

test('no se puede volver a un paquete más viejo (aunque esté bien firmado)', async () => {
  const key = await newKey(); const keys = [{ kid: 'k1', jwk: key.jwk }];
  const viejo = await sign(payloadOf({ builtAt: '2026-11-20T06:00:00.000Z' }), key);
  assert.equal(await codeOf(U.verifyEnvelope(viejo, { keys, now: NOW, minBuiltAt: '2026-11-25T00:00:00.000Z' })), 'rollback');
  const igual = await sign(payloadOf({ builtAt: '2026-11-25T00:00:00.000Z' }), key);
  assert.equal(await codeOf(U.verifyEnvelope(igual, { keys, now: NOW, minBuiltAt: '2026-11-25T00:00:00.000Z' })), 'rollback', 'el mismo no cuenta como más nuevo');
  const nuevo = await sign(payloadOf({ builtAt: '2026-11-26T00:00:00.000Z' }), key);
  assert.equal(await codeOf(U.verifyEnvelope(nuevo, { keys, now: NOW, minBuiltAt: '2026-11-25T00:00:00.000Z' })), null);
});

test('un paquete fechado en el futuro se rechaza', async () => {
  const key = await newKey();
  const env = await sign(payloadOf({ builtAt: '2027-06-01T00:00:00.000Z' }), key);
  assert.equal(await codeOf(U.verifyEnvelope(env, { keys: [{ kid: 'k1', jwk: key.jwk }], now: NOW })), 'futuro');
});

test('formato: aunque esté firmado, un paquete mal armado se rechaza', async () => {
  const key = await newKey(); const keys = [{ kid: 'k1', jwk: key.jwk }];
  const f = feedWith(['x.example']);
  const casos = {
    'filtro cuyo tamaño no coincide con m': payloadOf({ threatFeed: Object.assign({}, f, { m: f.m + 8000 }) }),
    'k fuera de rango': payloadOf({ threatFeed: Object.assign({}, f, { k: 99 }) }),
    'bits no es base64': payloadOf({ threatFeed: Object.assign({}, f, { bits: '¡no es base64!' }) }),
    'n absurdo': payloadOf({ threatFeed: Object.assign({}, f, { n: 1e12 }) }),
    'populares con un valor raro': payloadOf({ popular: popular(['</script>.com']) }),
    'muy pocos populares': payloadOf({ popular: { list: 'a.com,b.com' } }),
    'sin populares': payloadOf({ popular: undefined }),
    'versión desconocida': payloadOf({ v: 2 }),
  };
  for (const [nombre, p] of Object.entries(casos)) {
    assert.equal(await codeOf(U.verifyEnvelope(await sign(p, key), { keys, now: NOW })), 'formato', nombre);
  }
});

test('una lista con menos de la mitad de dominios que la actual se rechaza (origen roto o envenenado)', async () => {
  const key = await newKey(); const keys = [{ kid: 'k1', jwk: key.jwk }];
  const chica = await sign(payloadOf({ threatFeed: feedWith(['x.example'], 2000) }), key);
  assert.equal(await codeOf(U.verifyEnvelope(chica, { keys, now: NOW, current: { n: 10000 } })), 'formato');
  assert.equal(await codeOf(U.verifyEnvelope(chica, { keys, now: NOW, current: { n: 3000 } })), null);
});

test('sobres rotos o enormes se rechazan sin tronar', async () => {
  const key = await newKey(); const keys = [{ kid: 'k1', jwk: key.jwk }];
  for (const [nombre, texto, code] of [
    ['no es JSON', '<html>', 'sobre'], ['vacío', '{}', 'sobre'], ['null', 'null', 'sobre'],
    ['firma mal formada', JSON.stringify({ v: 1, kid: 'k1', payload: '{}', sig: '***' }), 'firma'],
    ['enorme', 'x'.repeat(9 * 1024 * 1024), 'tamaño'],
  ]) assert.equal(await codeOf(U.verifyEnvelope(texto, { keys, now: NOW })), code, nombre);
});

test('la llave empaquetada de verdad es una llave P-256 válida', async () => {
  assert.ok(Array.isArray(NS.updateKeys) && NS.updateKeys.length >= 1);
  for (const k of NS.updateKeys) {
    assert.match(k.kid, /^[a-z0-9-]+$/);
    assert.equal(k.jwk.d, undefined, 'JAMÁS debe venir la parte privada');
    await wc.subtle.importKey('jwk', k.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  }
});

// ───────── descarga ─────────
const resp = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (k) => headers[k.toLowerCase()] || null }, text: async () => body });

test('descarga: 304 no baja nada; 200 devuelve el texto y el etag', async () => {
  let visto;
  const f304 = async (u, o) => { visto = o; return resp(304, ''); };
  assert.deepEqual(await U.fetchEnvelope(f304, 'https://x/y', '"abc"'), { status: 'sin-cambios' });
  assert.equal(visto.headers['If-None-Match'], '"abc"');
  assert.equal(visto.credentials, 'omit', 'sin cookies');
  assert.equal(visto.referrerPolicy, 'no-referrer', 'sin referer');
  assert.equal(visto.redirect, 'error', 'sin redirecciones');
  const r = await U.fetchEnvelope(async () => resp(200, '{"a":1}', { etag: '"v2"' }), 'https://x/y', null);
  assert.deepEqual(r, { status: 'nuevo', text: '{"a":1}', etag: '"v2"' });
});

test('descarga: errores HTTP, de red y respuestas gigantes se reportan como error', async () => {
  assert.equal(await codeOf(U.fetchEnvelope(async () => resp(500, ''), 'https://x/y')), 'red');
  assert.equal(await codeOf(U.fetchEnvelope(async () => { throw new TypeError('Failed to fetch'); }, 'https://x/y')), 'red');
  assert.equal(await codeOf(U.fetchEnvelope(async () => resp(200, 'x', { 'content-length': String(50 * 1024 * 1024) }), 'https://x/y')), 'tamaño');
});
