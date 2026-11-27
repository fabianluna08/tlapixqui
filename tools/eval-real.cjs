#!/usr/bin/env node
/*
 * Evaluación contra datos reales, sin tocar ningún sitio: solo nombres de dominio.
 *
 *   node tools/eval-real.cjs [ruta/a/rawdata]
 *
 * Pregunta 1: ¿cuánto phishing real detectan las heurísticas SIN las listas? (las listas dan 100%
 *             por definición; lo interesante es el phishing de mañana que ninguna lista conoce).
 * Pregunta 2: ¿cuántos dominios legítimos marcamos por error?
 * Pregunta 3: ¿qué haría la extensión con una CLABE o una tarjeta en cada caso?
 */
const fs = require('fs');
const path = require('path');
const { load, EXT } = require('./lib/load-core.cjs');
const NS = load();
const RAW = process.argv[2] || path.join(__dirname, '..', '..', 'rawdata');
const OUT = path.join(__dirname, '..', 'docs');

const POLICY = NS.policy.merge({}, {});
const pct = (a, b) => (b ? (100 * a / b) : 0);
const f1 = (x) => x.toFixed(1) + '%';

// Desactivar listas → solo heurísticas
const saved = { s: NS.data.threatsSample, o: NS.data.threatsOpenPhish, f: NS.data.threatFeed };
function listsOff() { NS.data.threatsSample = null; NS.data.threatsOpenPhish = null; NS.data.threatFeed = null; NS.reputation._reset(); }
function listsOn() { NS.data.threatsSample = saved.s; NS.data.threatsOpenPhish = saved.o; NS.data.threatFeed = saved.f; NS.reputation._reset(); }

const CLABE = [{ type: 'clabe', label: 'CLABE', masked: '····9013' }];
const CARD = [{ type: 'card', label: 'Tarjeta', masked: '····4242' }];

function summarize(urls) {
  const bySignal = {};
  const actions = { clabe: { block: 0, warn: 0, pass: 0 }, card: { block: 0, warn: 0, pass: 0 } };
  const examples = {};
  let specific = 0;
  for (const u of urls) {
    const rep = NS.reputation.evaluate(u, { policy: POLICY });
    const id = rep.signal.id + (rep.signal.kind ? ':' + rep.signal.kind : '');
    bySignal[id] = (bySignal[id] || 0) + 1;
    if (!examples[id]) examples[id] = [];
    if (examples[id].length < 4) examples[id].push(rep.display);
    if (rep.risk > 0.4) specific++;
    actions.clabe[NS.decision.decide(CLABE, rep, POLICY).action]++;
    actions.card[NS.decision.decide(CARD, rep, POLICY).action]++;
  }
  return { n: urls.length, bySignal, actions, examples, specific };
}

function sample(arr, n, seed = 7) {
  if (arr.length <= n) return arr.slice();
  let s = seed;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  const out = [];
  const used = new Set();
  while (out.length < n) { const i = Math.floor(rnd() * arr.length); if (!used.has(i)) { used.add(i); out.push(arr[i]); } }
  return out;
}

const report = { at: new Date().toISOString(), sources: {} };

// ───── Phishing real ─────
const openphish = fs.readFileSync(path.join(RAW, 'openphish_feed.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
const pdb = fs.readFileSync(path.join(RAW, 'phishing_db_active.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const pdbSample = sample(pdb, 30000).map((d) => 'https://' + d + '/');

listsOff();
report.openphishNoLists = summarize(openphish);
// Los términos de OpenPhish prohíben redistribuir su feed: en el reporte publicado van solo totales.
report.openphishNoLists.examples = {};
report.phishdbNoLists = summarize(pdbSample);

// Phishing dirigido a marcas mexicanas (por nombre), del feed completo
const tokens = NS.data.brands.flatMap((b) => (b.tokens || []).concat(b.short || []).map((t) => ({ t, b: b.name })));
const mxRe = new RegExp('(^|[^a-z])(' + tokens.filter((x) => x.t.length >= 4).map((x) => x.t).join('|') + ')', 'i');
const mx = pdb.filter((d) => mxRe.test(d));
report.mexicoTargeted = summarize(mx.map((d) => 'https://' + d + '/'));
report.mexicoTargeted.sample = sample(mx, 25);
listsOn();
report.withListsSample = summarize(sample(pdb, 5000, 11).map((d) => 'https://' + d + '/'));

// ───── Legítimos ─────
const dgaCsv = fs.readFileSync(path.join(RAW, 'dga_domains_full.csv'), 'utf8').trim().split('\n');
const legit = dgaCsv.filter((l) => l.startsWith('legit,')).map((l) => l.split(',')[2]);
const legitSample = sample(legit, 40000, 5).map((d) => 'https://' + d + '/');
listsOff();
report.legitNoLists = summarize(legitSample);
const popular = NS.data.popular.list.split(',');
report.popularNoLists = summarize(popular.map((d) => 'https://' + d + '/'));
listsOn();
report.legitWithLists = summarize(legitSample);

// Falsos positivos «fuertes»: legítimo marcado como amenaza/imitación/DGA (los que bloquearían una CLABE)
function strongFP(sum) {
  const strong = Object.entries(sum.bySignal).filter(([k]) => /^(impersonation|dga|threat|ip)/.test(k)).reduce((a, [, v]) => a + v, 0);
  return { strong, rate: pct(strong, sum.n) };
}
report.fp = { legitNoLists: strongFP(report.legitNoLists), legitWithLists: strongFP(report.legitWithLists), popular: strongFP(report.popularNoLists) };

// ───── DGA: entropía sola vs. bigramas, al mismo FPR ─────
const cal = JSON.parse(fs.readFileSync(path.join(OUT, 'dga-calibration.json'), 'utf8'));
{
  const sld = (d) => { const p = NS.psl.parse(d); return p.registrable ? p.registrable.slice(0, p.registrable.length - p.suffix.length - 1) : null; };
  const legitL = [];
  const dgaL = [];
  for (const line of dgaCsv) {
    const [cls, , dom] = line.split(',');
    const l = sld(dom);
    if (!l || /^xn--/.test(l)) continue;
    const s = l.replace(/[^a-z0-9]/g, '');
    if (s.length < 10) { if (cls === 'dga') dgaL.push(null); continue; }
    (cls === 'legit' ? legitL : dgaL).push(NS.dga.entropy(s));
  }
  const sorted = legitL.slice().sort((a, b) => b - a);
  const thr = sorted[Math.floor(cal.fprLongLabels * sorted.length)];
  const tpr = dgaL.filter((h) => h !== null && h >= thr).length / dgaL.length;
  report.dga = { ...cal, entropyOnlyThreshold: +thr.toFixed(2), entropyOnlyTpr: +tpr.toFixed(4) };
}

// ───── Higiene de feeds y Bloom ─────
report.dataBuild = JSON.parse(fs.readFileSync(path.join(OUT, 'data-build-report.json'), 'utf8'));
{
  const bloom = NS.bloom.load(NS.data.threatFeed);
  let fp = 0;
  const N = 1000000;
  for (let i = 0; i < N; i++) if (NS.bloom.has(bloom, 'q' + i.toString(36) + '-prueba.example')) fp++;
  report.bloom = { n: NS.data.threatFeed.n, kb: Math.round(bloom.bits.length / 1024), k: bloom.k, measuredFp: fp / N, targetFp: NS.data.threatFeed.p };
}

fs.writeFileSync(path.join(OUT, 'eval-report.json'), JSON.stringify(report, null, 2));

// ───── Markdown ─────
const SIG = {
  'impersonation:contains': 'Imita marca (contiene el nombre)', 'impersonation:typo': 'Imita marca (typo)',
  'impersonation:homograph': 'Homógrafo', 'impersonation:mixed-script': 'Mezcla alfabetos', 'impersonation:subdomain': 'Marca en subdominio',
  dga: 'DGA', hosting: 'Hosting de usuarios', ip: 'IP directa', idn: 'Punycode', insecure: 'Sin cifrar', unknown: 'Desconocido',
  popular: 'Popular', verified: 'Verificado', processor: 'Procesador de pagos', gov: 'Gobierno', threat: 'Lista de amenazas', local: 'Local', intranet: 'Red interna',
};
function table(sum) {
  const rows = Object.entries(sum.bySignal).sort((a, b) => b[1] - a[1]);
  return '| Señal que decidió | Dominios | % | Ejemplos |\n|---|---:|---:|---|\n' +
    rows.map(([k, v]) => `| ${SIG[k] || k} | ${v.toLocaleString('es-MX')} | ${f1(pct(v, sum.n))} | ${(sum.examples[k] || []).slice(0, 3).map((e) => '`' + e + '`').join(', ') || '—'} |`).join('\n');
}
function actions(sum) {
  const a = sum.actions;
  return `| Dato | Bloquear | Avisar | Pasar |\n|---|---:|---:|---:|\n` +
    `| CLABE (0.9) | ${f1(pct(a.clabe.block, sum.n))} | ${f1(pct(a.clabe.warn, sum.n))} | ${f1(pct(a.clabe.pass, sum.n))} |\n` +
    `| Tarjeta (1.0) | ${f1(pct(a.card.block, sum.n))} | ${f1(pct(a.card.warn, sum.n))} | ${f1(pct(a.card.pass, sum.n))} |`;
}

const fams = Object.entries(report.dga.families).sort((a, b) => b[1] - a[1]);
const md = `# Evaluación contra datos reales

Generado por \`tools/eval-real.cjs\` el ${new Date().toLocaleDateString('es-MX', { dateStyle: 'long' })}. Ninguna prueba visitó un sitio: se evalúan nombres de dominio con el mismo motor que corre en la extensión.

## Resumen

- **Phishing real que ninguna lista conoce:** sin usar las listas, las heurísticas marcan con una señal concreta (imitación, DGA, hosting de usuarios, IP, punycode, http) el **${f1(pct(report.phishdbNoLists.specific, report.phishdbNoLists.n))}** de una muestra de ${report.phishdbNoLists.n.toLocaleString('es-MX')} dominios de Phishing.Database y el **${f1(pct(report.openphishNoLists.specific, report.openphishNoLists.n))}** de las ${report.openphishNoLists.n} URLs de OpenPhish. El resto cae en «desconocido» (0.4), que con una tarjeta pide confirmación: nunca pasa en silencio.
- **Phishing contra marcas mexicanas:** de ${report.mexicoTargeted.n.toLocaleString('es-MX')} dominios del feed que usan el nombre de una marca de nuestra lista, sin listas bloquearíamos una CLABE en el **${f1(pct(report.mexicoTargeted.actions.clabe.block, report.mexicoTargeted.n))}**.
- **Falsos positivos fuertes** (un dominio legítimo marcado como imitación, DGA o IP; con una CLABE se bloquearía): **${f1(report.fp.legitNoLists.rate)}** de ${report.legitNoLists.n.toLocaleString('es-MX')} dominios legítimos al azar y **${f1(report.fp.popular.rate)}** de los ${report.popularNoLists.n.toLocaleString('es-MX')} más populares.
- **DGA:** detecta el **${f1(report.dga.tprOverall * 100)}** de 25 familias de malware con **${f1(report.dga.fprAllLegit * 100)}** de falsos positivos. La entropía sola, con la misma tasa de error, detectaría el ${f1(report.dga.entropyOnlyTpr * 100)}.
- **Lista empaquetada:** ${report.bloom.n.toLocaleString('es-MX')} dominios en ${report.bloom.kb.toLocaleString('es-MX')} KB (filtro de Bloom). Falsos positivos medidos: ${(report.bloom.measuredFp * 100).toFixed(4)}% (objetivo ${(report.bloom.targetFp * 100).toFixed(4)}%).

## 1. Phishing.Database sin listas (muestra de ${report.phishdbNoLists.n.toLocaleString('es-MX')})

${table(report.phishdbNoLists)}

Qué haría la extensión:

${actions(report.phishdbNoLists)}

## 2. OpenPhish sin listas (${report.openphishNoLists.n} URLs)

${table(report.openphishNoLists)}

${actions(report.openphishNoLists)}

## 3. Phishing que usa marcas mexicanas (${report.mexicoTargeted.n.toLocaleString('es-MX')} dominios, sin listas)

${table(report.mexicoTargeted)}

${actions(report.mexicoTargeted)}

Muestra: ${report.mexicoTargeted.sample.slice(0, 15).map((d) => '`' + d + '`').join(', ')}

## 4. Dominios legítimos (muestra de ${report.legitNoLists.n.toLocaleString('es-MX')}, sin listas)

${table(report.legitNoLists)}

${actions(report.legitNoLists)}

Con listas activas, la tasa de falsos positivos fuertes es ${f1(report.fp.legitWithLists.rate)}: hay dominios del ranking de popularidad que de verdad aparecen en feeds de phishing (sitios comprometidos).

## 5. Los ${report.popularNoLists.n.toLocaleString('es-MX')} dominios más populares

${table(report.popularNoLists)}

## 6. DGA por familia

| Familia | Detección |
|---|---:|
${fams.map(([f, v]) => `| ${f} | ${f1(v * 100)} |`).join('\n')}

Las familias de diccionario (gozi, matsnu, suppobox, nymaim) arman dominios con palabras reales: por diseño no se ven aleatorios. Las de etiquetas cortas (conficker, pushdo, simda, kraken, vawtrak) quedan bajo el mínimo de 10 caracteres. Para esas está la lista.

## 7. Higiene de los feeds

De ${report.dataBuild.phishingDatabase.stats.total.toLocaleString('es-MX')} entradas de Phishing.Database, ${report.dataBuild.phishingDatabase.stats.excluded} se excluyeron por ser dominios populares, oficiales o de hosting (por ejemplo ${report.dataBuild.phishingDatabase.stats.excludedExamples.slice(0, 6).map((e) => '`' + e + '`').join(', ')}), y ${report.dataBuild.phishingDatabase.stats.hostOnly.toLocaleString('es-MX')} se guardaron solo como hostname exacto para no castigar a todo el dominio.

## Cómo leer estos números

- «Desconocido» no es un fallo: un dominio sin señales recibe 0.4, así que una tarjeta pide confirmación y una CLABE (0.36) también.
- La muestra legítima viene del ranking de Alexa del dataset DGA: es tráfico real, pero con sesgo hacia sitios en inglés.
- Ninguna de estas cifras usa la lista para evaluar la propia lista, salvo donde se indica «con listas».
`;
fs.writeFileSync(path.join(OUT, 'evaluacion.md'), md);
console.log(md.split('## 1.')[0]);
