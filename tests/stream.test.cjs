// Pruebas del flujo «un carácter por petición»: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const NS = require('../tools/lib/load-core.cjs').load();
const { stream: ST, decision: DEC, reputation: REP, policy: POL } = NS;

const POLICY = POL.merge({}, {});
const clabe = '072000123456789013';
function clock() { let t = 1e6; const c = () => t; c.adv = (ms) => { t += ms; }; return c; }
const run = (s, host, str, field = 'c') => { let last = null; for (const ch of str) last = s.feed(host, [{ name: field, value: ch }]); return last; };

test('flujo: la CLABE tecla por tecla se reconoce al 6.º carácter, no antes', () => {
  const s = ST.create(clock());
  assert.equal(run(s, 'x.example', clabe.slice(0, 5)), null);
  const hit = s.feed('x.example', [{ name: 'c', value: clabe[5] }]);
  assert.ok(hit);
  assert.equal(hit.field, 'c');
  assert.equal(hit.count, 6);
});

test('flujo: con un índice numérico al lado el campo del dato sigue siendo el que se detecta', () => {
  const s = ST.create(clock());
  let hit = null;
  for (const [i, ch] of [...clabe].entries()) hit = s.feed('x.example', [{ name: 'i', value: String(i) }, { name: 'c', value: ch }, { name: 'token', value: 'rtabc123' }]);
  assert.equal(hit.field, 'c', 'el contador i no cuenta');
});

test('flujo: contadores, banderas y repeticiones no son flujo', () => {
  for (const seq of ['012345678', '9876543', '010101010101', '000000000', 'abcdefg']) {
    assert.equal(run(ST.create(clock()), 'x.example', seq), null, seq);
  }
});

test('flujo: valores largos o separados por una pausa larga lo reinician', () => {
  const c = clock(); const s = ST.create(c);
  run(s, 'x.example', '40729');
  c.adv(20000);
  assert.equal(run(s, 'x.example', '1'), null, 'la pausa reinicia');
  const s2 = ST.create(clock());
  run(s2, 'x.example', '40729');
  s2.feed('x.example', [{ name: 'c', value: 'hola' }]);
  assert.equal(run(s2, 'x.example', '1'), null, 'un valor largo interrumpe');
});

test('flujo: es por host y por campo', () => {
  const s = ST.create(clock());
  for (const [i, ch] of [...'40729'].entries()) s.feed(i % 2 ? 'a.example' : 'b.example', [{ name: 'c', value: ch }]);
  assert.equal(s.feed('a.example', [{ name: 'c', value: '1' }]), null);
});

test('flujo: tras rechazarlo, el resto sale marcado como rechazado', () => {
  const s = ST.create(clock());
  const hit = run(s, 'x.example', clabe.slice(0, 6));
  assert.ok(hit && !hit.denied);
  s.deny('x.example');
  assert.equal(s.feed('x.example', [{ name: 'c', value: '7' }]).denied, true);
});

test('decisión: el mismo flujo pasa, avisa o bloquea según el destino', () => {
  const f = { type: 'stream', value: 'stream|h|c', label: 'Texto tecla por tecla', masked: '6 teclas', via: ['flujo'], fields: ['c'] };
  const at = (u) => DEC.decide([f], REP.evaluate(u, { policy: POLICY }), POLICY).action;
  assert.equal(at('https://www.google.com/collect'), 'pass', 'sitio popular');
  assert.equal(at('https://banorte-seguro.example/k'), 'block', 'imitación de banco');
  assert.notEqual(at('https://mi-sitio-nuevo.example/k'), 'block', 'desconocido no bloquea');
});

// ───────── correlación con las teclas reales ─────────
const mkKeys = (str, c, sensitive = true, gap = 100) => [...str].map((ch, i) => ({ ch, t: c() + i * gap, sensitive, used: false }));
/** simula: la persona teclea y la página manda cada tecla ~10 ms después. Devuelve la primera respuesta no nula. */
function typeAndLeak(s, clock, text, { sensitive = true, hostOf = () => 'x.example', fieldsOf = (ch, i) => [{ name: 'c', value: ch }, { name: 'n', value: String(i) }], gap = 100, pause = 0 } = {}) {
  const keys = [];
  let first = null, sentBefore = 0;
  for (const [i, ch] of [...text].entries()) {
    keys.push({ ch, t: clock(), sensitive, used: false });
    clock.adv(10);
    const hit = s.feedCorrelated(hostOf(i), fieldsOf(ch, i), keys);
    if (hit && !first) first = { at: i + 1, ...hit };
    if (!first) sentBefore++;
    clock.adv(gap + pause);
  }
  return { first, sentBefore };
}

test('correlación: en un campo sensible se reconoce a la 2.ª tecla (sale 1)', () => {
  const c = clock(); const s = ST.create(c);
  const { first, sentBefore } = typeAndLeak(s, c, clabe);
  assert.equal(first.at, 2);
  assert.equal(first.sensitive, true);
  assert.equal(first.correlated, true);
  assert.equal(sentBefore, 1, 'solo la 1.ª salió');
});

test('correlación: en un campo no sensible hace falta ver 4', () => {
  const c = clock(); const s = ST.create(c);
  const { first } = typeAndLeak(s, c, clabe, { sensitive: false });
  assert.equal(first.at, 4);
});

test('correlación: rotar el subdominio o el nombre del parámetro no evade', () => {
  let c = clock(); let s = ST.create(c);
  assert.equal(typeAndLeak(s, c, clabe, { hostOf: (i) => `k${i}.banorte-seguro.example` }).first.at, 2, 'subdominios');
  c = clock(); s = ST.create(c);
  assert.equal(typeAndLeak(s, c, clabe, { fieldsOf: (ch, i) => [{ name: 'f' + i, value: ch }] }).first.at, 2, 'nombres de parámetro');
  c = clock(); s = ST.create(c);
  assert.equal(typeAndLeak(s, c, clabe, { hostOf: (i) => `k${i}.evil.com.mx`, fieldsOf: (ch, i) => [{ name: 'q' + i, value: ch }] }).first.at, 2, 'ambas cosas, en .com.mx');
});

test('correlación: teclear despacio no evade (la ventana es por tecla, no entre peticiones)', () => {
  const c = clock(); const s = ST.create(c);
  const { first } = typeAndLeak(s, c, clabe, { pause: 60000 }); // un minuto entre teclas
  assert.equal(first.at, 2);
});

test('correlación: una petición que llega mucho después de la tecla no cuenta', () => {
  const c = clock(); const s = ST.create(c);
  const keys = mkKeys('07', c, true, 0);
  c.adv(ST.CORR.windowMs + 500);
  assert.equal(s.feedCorrelated('x.example', [{ name: 'c', value: '0' }], keys), null);
  assert.equal(keys.filter((k) => k.used).length, 0, 'no consumió nada');
});

test('correlación: cada petición consume una sola tecla (dos peticiones con el mismo carácter no cuentan doble)', () => {
  const c = clock(); const s = ST.create(c);
  const keys = [{ ch: '4', t: c(), sensitive: true, used: false }];
  assert.equal(s.feedCorrelated('x.example', [{ name: 'c', value: '4' }], keys), null);
  assert.equal(s.feedCorrelated('x.example', [{ name: 'c', value: '4' }], keys), null, 'la misma tecla no sirve dos veces');
});

test('correlación: lo que NO es copiar el teclado no dispara', () => {
  // 1) búsqueda con sugerencias: manda el prefijo completo, no un carácter
  let c = clock(); let s = ST.create(c); const keys = [];
  let hit = null;
  for (const [i, ch] of [...'banorte'].entries()) { keys.push({ ch, t: c(), sensitive: false, used: false }); c.adv(10); hit = s.feedCorrelated('x.example', [{ name: 'q', value: 'banorte'.slice(0, i + 1) }], keys) || hit; c.adv(90); }
  assert.equal(hit, null, 'prefijos de varios caracteres no son un carácter');
  // 2) valores de un carácter que no coinciden con lo tecleado (p. ej. paginación)
  c = clock(); s = ST.create(c);
  const k2 = mkKeys('072000', c, true);
  for (let i = 0; i < 6; i++) assert.equal(s.feedCorrelated('x.example', [{ name: 'page', value: String(8 - (i % 2)) }], k2), null);
  // 3) peticiones sin valores de un carácter ni cuentan ni rompen la cuenta
  c = clock(); s = ST.create(c);
  const k3 = mkKeys('0721', c, true);
  c.adv(400); // las teclas ya ocurrieron
  s.feedCorrelated('x.example', [{ name: 'c', value: '0' }], k3);
  assert.equal(s.feedCorrelated('x.example', [{ name: 'heartbeat', value: 'ok-alive' }], k3), null, 'latido: ignorado');
  assert.ok(s.feedCorrelated('x.example', [{ name: 'c', value: '7' }], k3), 'la cuenta siguió');
});

test('correlación: tras rechazarlo, el resto del sitio sale marcado como rechazado (también entre subdominios)', () => {
  const c = clock(); const s = ST.create(c);
  const { first } = typeAndLeak(s, c, clabe.slice(0, 2), { hostOf: () => 'k0.evil.com' });
  assert.ok(first && !first.denied);
  s.deny('k0.evil.com');
  const keys = [{ ch: '9', t: c(), sensitive: true, used: false }, { ch: '0', t: c(), sensitive: true, used: false }];
  const hit = s.feedCorrelated('k5.evil.com', [{ name: 'z', value: '9' }], keys) || s.feedCorrelated('k6.evil.com', [{ name: 'z', value: '0' }], keys);
  assert.equal(hit && hit.denied, true);
});

test('siteKey agrupa por dominio aproximado', () => {
  for (const [h, want] of [['k3.evil.com', 'evil.com'], ['a.b.evil.com', 'evil.com'], ['x.evil.com.mx', 'evil.com.mx'], ['c1.tienda.gob.mx', 'tienda.gob.mx'], ['127.0.0.1', '127.0.0.1'], ['localhost', 'localhost'], ['evil.com.', 'evil.com']])
    assert.equal(ST.siteKey(h), want, h);
});

test('correlación: una petición de un carácter que no coincide con lo tecleado reinicia la cuenta', () => {
  const c = clock(); const s = ST.create(c);
  const keys = mkKeys('072', c, true);
  c.adv(400);
  assert.equal(s.feedCorrelated('x.example', [{ name: 'c', value: '0' }], keys), null, 'coincide: cuenta 1');
  assert.equal(s.feedCorrelated('x.example', [{ name: 'c', value: '9' }], keys), null, 'no coincide con ninguna tecla: reinicia');
  assert.equal(s.feedCorrelated('x.example', [{ name: 'c', value: '7' }], keys), null, 'sin el reinicio esto sería la 2.ª coincidencia y dispararía');
  assert.ok(s.feedCorrelated('x.example', [{ name: 'c', value: '2' }], keys), 'dos coincidencias seguidas sí disparan');
});

test('cifrado: el mismo bloque opaco pasa, avisa o bloquea según el destino (acota los falsos positivos)', () => {
  const f = { type: 'cifrado', value: 'cifrado|h|p', label: 'Contenido cifrado por la página', masked: '18 bytes', via: ['opaco'], fields: ['p'] };
  const at = (u) => DEC.decide([f], REP.evaluate(u, { policy: POLICY }), POLICY);
  assert.equal(at('https://www.google.com/collect').action, 'pass', 'sitio popular: un token legítimo no estorba');
  assert.equal(at('https://mi-sitio-nuevo.example/k').action, 'pass', 'desconocido: 0.7 × 0.4 = 0.28, pasa');
  assert.equal(at('https://banorte-seguro.example/k').action, 'block', 'imitación de banco: se bloquea');
  assert.equal(at('https://banorte.com/transferir').action, 'pass', 'el banco de verdad no se toca');
});

test('un destino verificado no muestra el aviso verde por señales de patrón (teclas, cifrado), pero sí por un dato real', () => {
  const at = (f) => DEC.decide([f], REP.evaluate('https://banorte.com/transferir', { policy: POLICY }), POLICY);
  const base = { label: 'x', masked: '····', via: [], fields: [] };
  assert.equal(at({ ...base, type: 'stream', value: 's' }).showGreen, false);
  assert.equal(at({ ...base, type: 'cifrado', value: 'c' }).showGreen, false);
  const real = at({ ...base, type: 'clabe', value: clabe });
  assert.equal(real.action, 'pass');
  assert.equal(real.showGreen, true, 'un dato real a un destino verificado sí lo muestra, como siempre');
});
