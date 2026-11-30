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
