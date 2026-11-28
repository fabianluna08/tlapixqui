// Pruebas del motor: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const url = require('node:url');
const NS = require('../tools/lib/load-core.cjs').load();
const { detectors: D, reputation: REP, decision: DEC, policy: POL, psl: PSL, normalize: N } = NS;

const POLICY = POL.merge({}, {});
const types = (fs) => fs.map((f) => f.type).sort();
const clabe = '032180000118359719'; // ejemplo público de Wikipedia, dígito de control válido

// Generador de CLABE sintética válida para un banco dado
function makeClabe(bank, plaza = '180', account = '00012345678') {
  const d17 = bank + plaza + account;
  return d17 + D.clabeCheckDigit(d17);
}
function makeCurp(c17) { return c17 + D.curpCheckDigit(c17); }

test('tarjeta: Luhn + marca', () => {
  for (const n of ['4242424242424242', '4111111111111111', '5555555555554444', '2223003122003222', '378282246310005', '4000056655665556'])
    assert.ok(D.checkCard(n), n);
  assert.equal(D.checkCard('4242424242424241'), null, 'Luhn inválido');
  assert.equal(D.checkCard('6011111111111117'), null, 'Discover no está en la lista de marcas');
  assert.equal(D.checkCard('0000000000000000'), null, 'todos iguales');
  assert.equal(D.checkCard('4242424242424'), null, '13 dígitos con Luhn inválido');
});

test('tarjeta en envíos de fondo: la llave dice si es tarjeta o un ID', () => {
  for (const n of ['cc', 'cc1', 'cardNumber', 'card_number', 'pago.tarjeta', 'numero-tarjeta', 'pan', 'creditCard'])
    assert.ok(D.cardContext(n), n);
  for (const n of ['device_id', 'item_id', 'aid', 'company', 'pantalla', 'ts', 'cuerpo', 'video.id', 'accent'])
    assert.equal(D.cardContext(n), false, n);
  assert.ok(D.cardTextContext('Nueva víctima\nTarjeta: 4242…'));
  assert.equal(D.cardTextContext('{"device_id":5412345678901234,"ts":1764300000}'), false);
});

test('CLABE: dígito 3-7-1 + catálogo de bancos', () => {
  const ok = D.checkClabe(clabe);
  assert.ok(ok);
  assert.equal(ok.bank, 'IXE');
  const banorte = makeClabe('072');
  assert.equal(D.checkClabe(banorte).detail, 'CLABE de Banorte');
  assert.equal(D.checkClabe(clabe.slice(0, 17) + ((+clabe[17] + 1) % 10)), null, 'dígito de control mal');
  const noBank = '999' + clabe.slice(3, 17);
  assert.equal(D.checkClabe('555' + '180' + '00012345678' + D.clabeCheckDigit('55518000012345678')), null, 'banco 555 no existe');
  assert.ok(noBank);
});

test('CURP: formato, fecha, entidad y dígito verificador', () => {
  assert.ok(D.checkCurp('GOMC850315HDFMNR07'), 'ejemplo publicado');
  const synthetic = makeCurp('PEXA800101HDFRRN0');
  assert.ok(D.checkCurp(synthetic));
  assert.equal(D.checkCurp(synthetic.slice(0, 17) + ((+synthetic[17] + 1) % 10)), null, 'DV mal');
  assert.equal(D.checkCurp(makeCurp('PEXA800231HDFRRN0')), null, '31 de febrero');
  assert.equal(D.checkCurp(makeCurp('PEXA800101HZZRRN0')), null, 'entidad ZZ');
  assert.ok(D.checkCurp(makeCurp('PEXA050101MJCRRNA')), 'nacida en 2005: diferenciador letra');
  assert.equal(D.checkCurp(makeCurp('PEXA000229MJCRRNA')) !== null, true, '29 feb 2000 sí existe');
});

test('RFC: dígito verificador (SAT970701NN3)', () => {
  assert.equal(D.rfcCheckDigit('SAT970701NN3'), '3');
  assert.ok(D.checkRfc('SAT970701NN3'));
  assert.equal(D.checkRfc('SAT970701NN4'), null);
  assert.equal(D.checkRfc('SAT971301NN3'), null, 'mes 13');
  // RFC de persona física sintético con DV calculado
  const base = 'PEXA800101AB';
  const rfc = base + D.rfcCheckDigit(base + '0');
  assert.ok(D.checkRfc(rfc), rfc);
});

test('normalización: separadores, ancho completo, invisibles, base64, URL-encoding', () => {
  assert.deepEqual(types(D.scanFields([{ name: 'x', value: '4242-4242 4242.4242' }])), ['card']);
  assert.deepEqual(types(D.scanText('tarjeta ４２４２４２４２４２４２４２４２')), ['card']);
  assert.deepEqual(types(D.scanText('4242​4242​4242​4242')), ['card']);
  const b64 = Buffer.from(JSON.stringify({ clabe })).toString('base64');
  const f = D.scanText('payload=' + b64);
  assert.equal(f[0].type, 'clabe');
  assert.deepEqual(f[0].via, ['base64']);
  assert.equal(D.scanText('c=' + encodeURIComponent('clabe: ' + clabe.replace(/(\d{3})/g, '$1 ')))[0].type, 'clabe');
  const doubleB64 = Buffer.from(Buffer.from('cc=4242424242424242').toString('base64')).toString('base64');
  assert.equal(D.scanText(doubleB64)[0].type, 'card', 'dos capas de base64');
});

test('campos divididos y ocultos', () => {
  const four = ['4242', '4242', '4242', '4242'].map((v, i) => ({ name: 'cc' + i, value: v }));
  const f = D.scanFields(four.concat([{ name: 'mm', value: '12' }, { name: 'cvv', value: '123' }]));
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].via, ['campos divididos']);
  const parts = [clabe.slice(0, 3), clabe.slice(3, 6), clabe.slice(6, 17), clabe.slice(17)];
  assert.equal(D.scanFields(parts.map((v) => ({ name: 'p', value: v })))[0].type, 'clabe');
  const hidden = D.scanFields([{ name: 'h', value: clabe, hidden: true }]);
  assert.deepEqual(hidden[0].via, ['campo oculto']);
});

test('sin falsos positivos en datos comunes', () => {
  const benign = ['55 1234 5678', '+52 442 123 4567', '2026-11-24', '76000', 'Calle 5 de Mayo 123, Querétaro',
    'Pedido #100045678912345', '1234567890123456', 'ABC123456789', 'Hola, mi número es 4421234567 y mi CP 76090',
    '0000000000000000', '123456789012345678', 'XAXX010101000', '1700000000000'];
  for (const b of benign) assert.deepEqual(D.scanText(b), [], b);
  // 20 mil números de 16 dígitos al azar: ~10% pasa Luhn, pero solo cuentan los que además tienen marca
  let hits = 0;
  for (let i = 0; i < 20000; i++) {
    let s = '';
    for (let j = 0; j < 16; j++) s += Math.floor(Math.random() * 10);
    if (D.checkCard(s)) hits++;
  }
  assert.ok(hits / 20000 < 0.04, 'tasa de coincidencia al azar ' + hits / 20000);
  // CLABE al azar con banco válido: el DV filtra 9 de cada 10
  let clabeHits = 0;
  for (let i = 0; i < 20000; i++) {
    let s = '072';
    for (let j = 0; j < 15; j++) s += Math.floor(Math.random() * 10);
    if (D.checkClabe(s)) clabeHits++;
  }
  assert.ok(Math.abs(clabeHits / 20000 - 0.1) < 0.02, 'CLABE ' + clabeHits / 20000);
});

test('PSL: eTLD+1 con sección privada, comodines y excepciones', () => {
  assert.equal(PSL.registrable('www.banorte.com'), 'banorte.com');
  assert.equal(PSL.registrable('pagos.sat.gob.mx'), 'sat.gob.mx');
  assert.equal(PSL.registrable('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(PSL.registrable('phish.github.io'), 'phish.github.io');
  assert.equal(PSL.registrable('github.io'), null);
  assert.equal(PSL.registrable('foo.bar.ck'), 'foo.bar.ck', 'comodín *.ck');
  assert.equal(PSL.registrable('www.ck'), 'www.ck', 'excepción !www.ck');
  assert.equal(PSL.registrable('192.168.1.10'), '192.168.1.10');
});

test('reputación: ejemplos del documento', () => {
  const r = (u) => REP.evaluate(u);
  assert.equal(r('https://banorte-seguro.example/x').signal.id, 'impersonation');
  assert.equal(r('https://banorte.com/x').risk, 0);
  assert.equal(r('https://qx7v2kz9plm4tb.example/').signal.id, 'dga');
  assert.equal(r('https://tienda-nueva.example/').risk, 0.4);
  assert.equal(r('https://banort3.com/').signal.id, 'impersonation');
  assert.equal(r('https://' + url.domainToASCII('bаnorte.com') + '/').signal.kind, 'homograph');
  assert.equal(r('https://banorte.com.secure-login.xyz/').signal.kind, 'subdomain');
  assert.equal(r('https://alguien.github.io/form').signal.id, 'hosting');
  assert.equal(r('https://docs.google.com/forms/d/e/1/formResponse').signal.id, 'hosting', 'hosting va antes que popularidad');
  assert.equal(r('https://www.google.com/search').signal.id, 'popular');
  assert.equal(r('https://api.stripe.com/v1/tokens').signal.id, 'processor');
  assert.equal(r('https://api.mercadopago.com/v1/card_tokens').risk, 0);
  assert.equal(r('https://tramites.imss.gob.mx/').risk, 0);
  assert.equal(r('https://banorte-seguro.netlify.app/').signal.id, 'impersonation', 'imitación en hosting gana por riesgo');
  assert.equal(r('https://sat-devoluciones.example/').signal.id, 'threat');
  assert.equal(r('http://203.0.113.9/post.php').signal.id, 'ip');
  assert.equal(r('http://10.0.0.5/app').signal.id, 'intranet');
  assert.equal(r('http://localhost:8080/').signal.id, 'local');
  const lab = r('http://banorte-seguro.example.localhost:8787/transferir');
  assert.equal(lab.lab, true);
  assert.equal(lab.display, 'banorte-seguro.example');
  assert.equal(lab.signal.id, 'impersonation');
});

test('reputación: el feed real de 392 mil dominios está empaquetado y responde', () => {
  assert.ok(NS.data.threatFeed && NS.data.threatFeed.n > 100000);
  const fs = require('fs');
  const path = require('path');
  const raw = [path.join(__dirname, '..', 'rawdata'), path.join(__dirname, '..', '..', 'rawdata')]
    .map((d) => path.join(d, 'phishing_db_active.txt')).find((f) => fs.existsSync(f));
  if (!raw) return; // sin datos crudos: npm run data
  const lines = fs.readFileSync(raw, 'utf8').split('\n').filter(Boolean);
  let miss = 0;
  for (let i = 0; i < lines.length; i += 997) {
    const h = lines[i].trim();
    const res = REP.evaluate('https://' + h + '/');
    if (res.signal.id !== 'threat') miss++;
  }
  assert.ok(miss <= 2, 'faltantes ' + miss);
  // tasa de falsos positivos del filtro de Bloom con dominios inventados
  let fp = 0;
  const bloom = NS.bloom.load(NS.data.threatFeed);
  for (let i = 0; i < 50000; i++) if (NS.bloom.has(bloom, 'zz' + i + 'noexiste.example')) fp++;
  assert.ok(fp <= 5, 'FP del Bloom ' + fp + '/50000');
});

test('reputación: canales de exfiltración de kits reales', () => {
  const r = (u) => REP.evaluate(u);
  assert.equal(r('https://api.telegram.org/bot123:ABC/sendMessage').signal.id, 'exfil');
  assert.notEqual(r('https://api.telegram.org/').signal.id, 'exfil', 'solo la ruta de bots');
  assert.equal(r('https://discord.com/api/webhooks/1/abc').signal.id, 'exfil');
  assert.equal(r('https://script.google.com/macros/s/x/exec').signal.id, 'exfil');
  assert.equal(r('https://formspree.io/f/abc').risk, 0.7, 'servicios de formularios pesan menos');
  assert.equal(r('http://api.telegram.org.localhost:8787/bot1:x/sendMessage').signal.id, 'exfil', 'alias de laboratorio');
  const f = D.scanFields([{ name: 'clabe', value: makeClabe('072') }]);
  assert.equal(DEC.decide(f, r('https://api.telegram.org/bot1:x/sendMessage'), POLICY).calc, 'CLABE 0.9 × canal de exfiltración 0.9 = 0.81');
});

test('hosting derivado del feed real y blogspot por país', () => {
  assert.equal(REP.evaluate('https://abc.duckdns.org/').signal.id, 'hosting');
  assert.equal(REP.evaluate('https://x.blogspot.fi/').signal.id, 'hosting');
  assert.equal(REP.evaluate('https://foo.webcindario.com/').signal.id, 'hosting');
});

test('typosquatting calibrado: sin falsos positivos conocidos', () => {
  for (const d of ['monninger-federn.de', 'tricard.com.br', 'hotelmexico.com', 'hotelcelaya.com', 'klarna.com', 'satellite.com'])
    assert.notEqual(REP.evaluate('https://' + d + '/').signal.id, 'impersonation', d);
  for (const d of ['bamorte.com', 'bnaorte.com', 'santanderr.com.mx', 'rnercadolibre.com.mx', 'banort3.com'])
    assert.equal(REP.evaluate('https://' + d + '/').signal.id, 'impersonation', d);
  assert.equal(REP.evaluate('https://mercadolibre.co.cr/').signal.id, 'verified');
});

test('política administrada: listas y modos', () => {
  const p = POL.merge({ mode: 'demo' }, { blockDomains: ['ejemplo-malo.mx'], allowDomains: ['intranet-banco.example'], thresholds: { block: 0.5 } });
  assert.equal(p.mode, 'demo');
  assert.deepEqual(p.managedKeys.sort(), ['allowDomains', 'blockDomains', 'thresholds']);
  assert.equal(REP.evaluate('https://x.ejemplo-malo.mx/', { policy: p }).signal.id, 'policyBlock');
  assert.equal(REP.evaluate('https://intranet-banco.example/', { policy: p }).risk, 0);
  const m = POL.merge({ mode: 'demo' }, { mode: 'enforce' });
  assert.equal(m.mode, 'enforce', 'lo administrado gana');
  assert.equal(POL.merge({ mode: 'hackeado' }, {}).mode, 'enforce', 'valores inválidos se ignoran');
});

test('decisión: números exactos del documento', () => {
  const f = D.scanFields([{ name: 'clabe', value: makeClabe('072') }]);
  const red = DEC.decide(f, REP.evaluate('https://banorte-seguro.example/'), POLICY);
  assert.equal(red.action, 'block');
  assert.equal(red.tag, 'XDP_DROP');
  assert.equal(red.calc, 'CLABE 0.9 × imitación 0.9 = 0.81');
  assert.equal(red.complianceLine, 'Dato protegido por LFPDPPP');
  const green = DEC.decide(f, REP.evaluate('https://banorte.com/'), POLICY);
  assert.equal(green.action, 'pass');
  assert.equal(green.calc, 'CLABE 0.9 × verificado 0.0 = 0');
  assert.equal(green.showGreen, true);
  const card = D.scanFields([{ name: 'cc', value: '4242 4242 4242 4242' }]);
  const amber = DEC.decide(card, REP.evaluate('https://tienda-nueva.example/'), POLICY);
  assert.equal(amber.action, 'warn');
  assert.equal(amber.tag, null);
  assert.equal(amber.calc, 'Tarjeta 1.0 × desconocido 0.4 = 0.40');
  assert.equal(amber.complianceLine, 'Dato protegido por PCI DSS');
  // fronteras: tarjeta × hosting 0.6 = 0.6 → bloquear; CLABE × hosting = 0.54 → avisar
  assert.equal(DEC.decide(card, REP.evaluate('https://x.github.io/'), POLICY).action, 'block');
  assert.equal(DEC.decide(f, REP.evaluate('https://x.github.io/'), POLICY).action, 'warn');
  // un pase a un sitio popular no muestra verde (no está verificado)
  assert.equal(DEC.decide(card, REP.evaluate('https://google.com/'), POLICY).showGreen, false);
  // contraseña: pasa en un sitio desconocido, se bloquea en una imitación
  const pw = [{ type: 'password', value: 'hunter22', label: 'Contraseña', masked: '····er22' }];
  assert.equal(DEC.decide(pw, REP.evaluate('https://tienda-nueva.example/'), POLICY).action, 'pass');
  assert.equal(DEC.decide(pw, REP.evaluate('https://banorte-seguro.example/'), POLICY).action, 'block');
});

// NSS sintético: 10 dígitos + dígito Luhn
function makeNss(d10) {
  for (let c = 0; c <= 9; c++) if (D.luhn(d10 + c)) return d10 + c;
}

test('NSS: Luhn + contexto (sin contexto no cuenta)', () => {
  const nss = makeNss('1234567890');
  assert.ok(D.checkNss(nss));
  assert.equal(D.checkNss(nss.slice(0, 10) + ((+nss[10] + 1) % 10)), null, 'DV mal');
  assert.equal(D.checkNss('00000000000'), null, 'todos iguales');
  assert.deepEqual(types(D.scanFields([{ name: 'nss', value: nss }])), ['nss'], 'campo llamado nss');
  assert.deepEqual(types(D.scanFields([{ name: 'numeroSeguroSocial', value: nss }])), ['nss'], 'camelCase');
  assert.deepEqual(types(D.scanFields([{ name: 'userNss', value: nss }])), ['nss'], 'camelCase corto');
  assert.deepEqual(D.scanFields([{ name: 'business', value: nss }]), [], '«nss» dentro de otra palabra no cuenta');
  assert.deepEqual(D.scanFields([{ name: 'telefono', value: nss }]), [], 'sin contexto no es NSS');
  assert.deepEqual(types(D.scanText('Mi NSS es ' + nss.replace(/(\d{2})(\d{2})(\d{2})(\d{4})(\d)/, '$1-$2-$3-$4-$5'))), ['nss'], 'texto con guiones');
  assert.deepEqual(D.scanText('mi celular 4421234567 y pedido ' + nss), [], 'número suelto sin contexto');
});

test('Clave de elector (INE): formato, fecha y entidad', () => {
  assert.ok(D.checkIne('GOMZMR80031509H400'));
  assert.equal(D.checkIne('GOMZMR80023109H400'), null, '31 de febrero');
  assert.equal(D.checkIne('GOMZMR80031533H400'), null, 'entidad 33');
  assert.equal(D.checkIne('GOMZMR80031509X400'), null, 'sexo X');
  assert.deepEqual(types(D.scanFields([{ name: 'x', value: 'gomzmr80031509h400' }])), ['ine'], 'minúsculas');
  assert.deepEqual(types(D.scanText('clave: GOMZMR80031509H400.')), ['ine']);
  assert.equal(D.checkValue('GOMC850315HDFMNR07').type, 'curp', 'una CURP sigue siendo CURP');
});

test('listas personales: bloquear gana, confiar da riesgo 0, el admin las puede apagar', () => {
  const p = POL.merge({ myAllow: ['tienda-nueva.example'], myBlock: ['raro.example'] }, {});
  const allow = REP.evaluate('https://www.tienda-nueva.example/', { policy: p });
  assert.equal(allow.risk, 0);
  assert.equal(allow.signal.chip, 'Sitio de confianza');
  assert.equal(allow.signal.short, 'de confianza');
  const block = REP.evaluate('https://raro.example/', { policy: p });
  assert.equal(block.signal.id, 'policyBlock');
  assert.equal(block.signal.chip, 'Bloqueado por ti');
  const pw = [{ type: 'password', value: 'hunter22', label: 'Contraseña', masked: '····er22' }];
  assert.equal(DEC.decide(pw, block, p).action, 'block', 'policyBlock siempre bloquea');
  const off = POL.merge({ myAllow: ['tienda-nueva.example'] }, { allowPersonalLists: false });
  assert.equal(REP.evaluate('https://tienda-nueva.example/', { policy: off }).risk, 0.4, 'apagadas por política');
  const managedTries = POL.merge({}, { myAllow: ['banorte-seguro.example'] });
  assert.deepEqual(managedTries.myAllow, [], 'la política administrada no escribe listas personales');
  assert.equal(POL.cleanDomain('https://www.Banorte.com:443/x?y'), 'www.banorte.com');
  assert.equal(POL.cleanDomain('no es dominio'), '');
});

test('aviso antes de escribir: solo donde el envío sería bloqueo', () => {
  const r = (u) => REP.evaluate(u);
  assert.equal(DEC.preflight('card', r('https://banorte-seguro.example/'), POLICY).warn, true, 'tarjeta en imitación');
  assert.equal(DEC.preflight('password', r('https://banorte-seguro.example/'), POLICY).calc, 'Contraseña 0.7 × imitación 0.9 = 0.63');
  assert.equal(DEC.preflight('card', r('https://tienda-nueva.example/'), POLICY).warn, false, 'desconocido: no estorbar');
  assert.equal(DEC.preflight('password', r('https://banorte.com/'), POLICY).warn, false, 'verificado');
  assert.equal(DEC.preflight('card', r('https://banorte-seguro.example/'), POL.merge({ preWarn: false }, {})).warn, false, 'apagado');
  assert.equal(DEC.preflight('card', r('https://banorte-seguro.example/'), POL.merge({ mode: 'monitor' }, {})).warn, false, 'modo sombra');
  assert.equal(DEC.preflight('nss', r('https://qx7v2kz9plm4tb.example/'), POLICY).warn, false, 'NSS 0.7 × DGA 0.7 = 0.49: ámbar, no se avisa antes');
  assert.equal(DEC.preflight('clabe', r('https://qx7v2kz9plm4tb.example/'), POLICY).warn, true, 'CLABE 0.9 × DGA 0.7 = 0.63');
});

test('dominio oficial sin cifrar (DNS envenenado / Wi-Fi público): no se trata como verificado', () => {
  const clabeF = D.scanFields([{ name: 'clabe', value: makeClabe('072') }]);
  const card = D.scanFields([{ name: 'cc', value: '4242 4242 4242 4242' }]);
  const plain = REP.evaluate('http://banorte.com/transferir');
  assert.equal(plain.signal.id, 'insecureOfficial');
  assert.equal(plain.verified, false);
  assert.equal(DEC.decide(clabeF, plain, POLICY).action, 'block', 'CLABE 0.9 × 0.7 = 0.63');
  assert.equal(DEC.decide(card, plain, POLICY).action, 'block');
  assert.equal(REP.evaluate('http://www.sat.gob.mx/pago').signal.id, 'insecureOfficial', 'gobierno');
  assert.equal(REP.evaluate('http://api.stripe.com/v1').signal.id, 'insecureOfficial', 'procesador de pagos');
  assert.equal(REP.evaluate('https://banorte.com/transferir').risk, 0, 'con https sigue verificado');
  assert.equal(REP.evaluate('http://banorte.com.localhost:8787/transferir').risk, 0, 'el laboratorio (127.0.0.1) no cuenta');
});

test('DGA: el dominio de la demo dispara, los nombres largos reales no', () => {
  assert.equal(NS.dga.classify('qx7v2kz9plm4tb').dga, true);
  for (const l of ['wirelessaccountmanagement', 'correosdemexico', 'bancodelbienestar', 'mercadolibre', 'universidadqueretaro', 'farmaciasguadalajara'])
    assert.equal(NS.dga.classify(l).dga, false, l);
  assert.equal(NS.dga.classify('kz9q').dga, false, 'muy corto: no aplica');
});
