#!/usr/bin/env node
/*
 * Entrena el modelo de bigramas y calibra el detector DGA con datos reales.
 *
 *   node tools/calibrate-dga.cjs ../rawdata [--fpr 0.005]
 *
 * Metodología (para que nadie diga que hicimos trampa):
 *   - Dataset: Cucchiarelli et al. 2021 — 25 familias DGA (netlab 360) + dominios Alexa.
 *   - El modelo se entrena SOLO con 70% de los legítimos. Las familias DGA nunca se ven.
 *   - El umbral se elige SOLO con el 30% legítimo restante, para una tasa de falsos positivos
 *     objetivo. Después se mide la detección por familia, una sola vez.
 */
const fs = require('fs');
const path = require('path');
const { load, EXT } = require('./lib/load-core.cjs');
const NS = load({ coreOnly: true });
require(path.join(EXT, 'data', 'psl-data.js'));
require(path.join(EXT, 'core', 'dga.js'));
NS.psl._reset();

const RAW = process.argv[2] || path.join(__dirname, '..', '..', 'rawdata');
const fprIdx = process.argv.indexOf('--fpr');
const TARGET_FPR = fprIdx === -1 ? 0.005 : +process.argv[fprIdx + 1];
const MIN_LEN = 10;

const lines = fs.readFileSync(path.join(RAW, 'dga_domains_full.csv'), 'utf8').trim().split('\n');
function sld(domain) {
  const p = NS.psl.parse(domain);
  if (!p.registrable) return null;
  return p.registrable.slice(0, p.registrable.length - p.suffix.length - 1);
}

// PRNG determinista para que el split sea reproducible
let seed = 20261124;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);

const legit = [];
const dga = [];
for (const line of lines) {
  const [cls, fam, dom] = line.split(',');
  const l = sld(dom);
  if (!l) continue;
  (cls === 'legit' ? legit : dga).push({ fam, s: l, dom });
}
for (let i = legit.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [legit[i], legit[j]] = [legit[j], legit[i]]; }
const cut = Math.floor(legit.length * 0.7);
const train = legit.slice(0, cut);
const holdout = legit.slice(cut);

// ───── entrenar bigramas ─────
const A = NS.dga.ALPHA;
const n = A.length;
const idx = {};
for (let i = 0; i < n; i++) idx[A[i]] = i;
const counts = new Float64Array(n * n);
const rowTot = new Float64Array(n);
// popularidad ≈ frecuencia: los dominios de la lista no se repiten, así que cada uno pesa 1
for (const { s: raw } of train) {
  if (/^xn--/.test(raw)) continue;
  const s = raw.replace(/[^a-z0-9]/g, '');
  const seq = '^' + s + '$';
  for (let i = 1; i < seq.length; i++) { counts[idx[seq[i - 1]] * n + idx[seq[i]]]++; rowTot[idx[seq[i - 1]]]++; }
}
const K = 0.5;
const logp = new Array(n * n);
for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
  logp[a * n + b] = +Math.log((counts[a * n + b] + K) / (rowTot[a] + K * n)).toFixed(2);
}

const RARE = -6; // P(b|a) < 0.25 %
NS.data.dgaModel = { logp, thresholds: { minLen: MIN_LEN, maxAvgLogP: -99, entropyHigh: 3.8, digitHigh: 0.25, rarePair: RARE } };
NS.dga._reset();

// ───── elegir umbral con legítimos de validación ─────
const hl = holdout.filter((r) => !/^xn--/.test(r.s) && r.s.replace(/[^a-z0-9]/g, '').length >= MIN_LEN).map((r) => ({ ...r, f: NS.dga.features(r.s) }));
const sorted = hl.map((r) => r.f.avgLogP).sort((a, b) => a - b);
let thr = sorted[Math.floor(TARGET_FPR * sorted.length)];
thr = Math.floor(thr * 100) / 100;
NS.data.dgaModel.thresholds.maxAvgLogP = thr;
NS.dga._reset();

const isDga = (s) => NS.dga.classify(s).dga;
const fpAll = holdout.filter((r) => isDga(r.s));
const fprLen = fpAll.length / hl.length;
const fprAll = fpAll.length / holdout.length;

// ───── medir por familia (una sola vez) ─────
const fams = {};
for (const r of dga) (fams[r.fam] = fams[r.fam] || { n: 0, hit: 0, ex: [] }).n++;
for (const r of dga) if (isDga(r.s)) { fams[r.fam].hit++; if (fams[r.fam].ex.length < 2) fams[r.fam].ex.push(r.s); }
const famRows = Object.entries(fams).map(([fam, v]) => ({ fam, tpr: v.hit / v.n, n: v.n, ex: v.ex })).sort((a, b) => b.tpr - a.tpr);
const totalHit = famRows.reduce((s, r) => s + r.tpr * r.n, 0);

// demo + sitios mexicanos conocidos
const probes = ['qx7v2kz9plm4tb', 'banorteseguro', 'mercadolibre', 'correosdemexico', 'bancodelbienestar', 'spinbyoxxo', 'wirelessaccountmanagement', 'xngmq37wp1b28jqz4b'];

console.log(`Modelo: ${train.length} etiquetas legítimas de entrenamiento, ${n}×${n} bigramas`);
console.log(`Umbral avgLogP ≤ ${thr} (objetivo FPR ${(TARGET_FPR * 100).toFixed(1)}% en etiquetas de ${MIN_LEN}+)`);
console.log(`Falsos positivos en validación: ${fpAll.length}/${hl.length} etiquetas largas (${(fprLen * 100).toFixed(2)}%), ${(fprAll * 100).toFixed(2)}% de todos los legítimos`);
console.log(`Ejemplos FP: ${fpAll.slice(0, 12).map((r) => r.dom).join(', ')}`);
console.log(`Detección global DGA: ${(totalHit / dga.length * 100).toFixed(1)}%`);
for (const r of famRows) console.log(`  ${r.fam.padEnd(13)} ${(r.tpr * 100).toFixed(1).padStart(5)}%  ${r.ex.join(' ')}`);
for (const p of probes) { const c = NS.dga.classify(p); console.log(`  probe ${p.padEnd(26)} → ${c.dga ? 'DGA' : 'no'} H=${c.f.entropy.toFixed(2)} avgLogP=${c.f.avgLogP && c.f.avgLogP.toFixed(2)} raros=${c.f.rarePairs}/${c.f.pairs}`); }

const out = {
  logp,
  thresholds: NS.data.dgaModel.thresholds,
  calibration: {
    dataset: 'Cucchiarelli et al. 2021 (25 familias DGA de netlab 360 + Alexa)',
    trainLegit: train.length, holdoutLegit: holdout.length, targetFpr: TARGET_FPR,
    fprLongLabels: +fprLen.toFixed(4), fprAllLegit: +fprAll.toFixed(4),
    tprOverall: +(totalHit / dga.length).toFixed(4),
    families: Object.fromEntries(famRows.map((r) => [r.fam, +r.tpr.toFixed(3)])),
  },
};
const body = `/* Modelo DGA de bigramas — generado por tools/calibrate-dga.cjs, no editar a mano */\n` +
  `(function (root) { 'use strict'; root.DNSShield.data.dgaModel = ${JSON.stringify(out)}; })(typeof globalThis !== 'undefined' ? globalThis : this);\n`;
fs.writeFileSync(path.join(EXT, 'data', 'dga-model.js'), body);
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'dga-calibration.json'), JSON.stringify(out.calibration, null, 2));
console.log(`Escrito data/dga-model.js (${(body.length / 1024).toFixed(1)} KB)`);
