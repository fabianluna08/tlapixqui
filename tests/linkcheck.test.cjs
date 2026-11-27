// Pruebas de la revisión de enlaces de la PWA: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const NS = require('../tools/lib/load-core.cjs').load();
require('../pwa/linkcheck.js');
const L = NS.linkcheck;

const hrefs = (t) => L.extractLinks(t).map((l) => l.href);

test('extrae enlaces de un SMS, con y sin https://', () => {
  assert.deepEqual(hrefs('Verifica en https://bbva-mx-seguridad.com/login antes de 24h.'), ['https://bbva-mx-seguridad.com/login']);
  assert.deepEqual(hrefs('paga en correos-mx-paquete.top/rastreo.'), ['https://correos-mx-paquete.top/rastreo']);
  assert.deepEqual(hrefs('entra a www.sat.gob.mx, es oficial'), ['https://www.sat.gob.mx/']);
  assert.deepEqual(hrefs('(ver https://banorte.com/x)'), ['https://banorte.com/x'], 'paréntesis final fuera');
  assert.equal(hrefs('a https://x.com y https://x.com').length, 1, 'sin duplicados');
});

test('no confunde correos, archivos ni abreviaturas con enlaces', () => {
  assert.deepEqual(hrefs('Escríbeme a juan@gmail.com, el archivo.pdf va adjunto. Sr.Juan'), []);
  assert.deepEqual(hrefs('versión 1.2.3 lista'), []);
});

test('veredictos: imitación, oficial, acortador, IP y trampa con @', () => {
  const v = (u) => L.check(u);
  assert.equal(v('https://bbva-mx-seguridad.com/login').verdict, 'danger');
  assert.equal(v('http://citibanamex.com.secure-login.xyz/').verdict, 'danger');
  assert.equal(v('https://sat-devoluciones.example/').verdict, 'danger', 'lista de amenazas');
  assert.equal(v('https://www.sat.gob.mx/').verdict, 'safe');
  assert.equal(v('https://www.bbva.mx/').verdict, 'safe');
  assert.equal(v('https://www.google.com/').verdict, 'ok', 'popular no es oficial');
  const short = v('https://bit.ly/3xYz');
  assert.equal(short.verdict, 'caution', 'bit.ly es popular pero esconde el destino');
  assert.equal(short.title, 'ENLACE ACORTADO');
  assert.equal(v('http://203.0.113.9/pago.php').verdict, 'suspicious');
  const at = v('https://bbva.mx@bbva-verifica.xyz/login');
  assert.equal(at.verdict, 'danger');
  assert.equal(at.registrable, 'bbva-verifica.xyz');
  assert.match(at.notes[0], /empieza con «bbva\.mx»/);
  const atUnknown = v('https://www.sat.gob.mx@tienda-nueva.example/');
  assert.equal(atUnknown.verdict, 'suspicious', 'la trampa con @ sube a sospechoso aunque el destino sea desconocido');
});

test('mensaje completo: el más riesgoso primero y frases de presión', () => {
  const r = L.checkText('Pago en www.mercadolibre.com.mx o en http://203.0.113.9/pago.php, urgente');
  assert.equal(r.links.length, 2);
  assert.equal(r.worst, 'suspicious');
  assert.equal(r.links[0].host, '203.0.113.9');
  assert.equal(r.messageNotes.length, 1);
  assert.equal(L.checkText('Correos: tu paquete está retenido, paga en correos-mx-paquete.top').messageNotes.length, 1);
  assert.deepEqual(L.checkText('Entra a https://bbva.mx@bbva-verifica.xyz/login').messageNotes, [], '«verifica» dentro del dominio no cuenta como frase');
  assert.deepEqual(L.checkText('Hola, nos vemos mañana').links, []);
});
