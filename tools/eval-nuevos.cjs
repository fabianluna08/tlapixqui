#!/usr/bin/env node
/*
 * La prueba más honesta: phishing que NACIÓ DESPUÉS de empaquetar la extensión.
 *
 *   Día 0:  npm run data            (empaqueta las listas de hoy)
 *           cp rawdata/phishing_db_active.txt rawdata/feed-dia0.txt
 *   Día N:  curl -o rawdata/feed-diaN.txt https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE.txt
 *           node tools/eval-nuevos.cjs rawdata/feed-dia0.txt rawdata/feed-diaN.txt
 *
 * Evalúa SOLO los dominios que aparecen en el feed nuevo y no estaban en el viejo, con la extensión
 * tal como se empaquetó el día 0. Eso es «el phishing de mañana que ninguna lista conocía».
 */
const fs = require('fs');
const path = require('path');
const NS = require('./lib/load-core.cjs').load();

const [oldFile, newFile] = process.argv.slice(2);
if (!oldFile || !newFile) { console.error('Uso: node tools/eval-nuevos.cjs feed-viejo.txt feed-nuevo.txt'); process.exit(2); }
const read = (f) => new Set(fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#')));
const old = read(oldFile);
const fresh = [...read(newFile)].filter((d) => !old.has(d));
const policy = NS.policy.merge({}, {});
const by = {};
const act = { clabe: { block: 0, warn: 0, pass: 0 }, card: { block: 0, warn: 0, pass: 0 } };
for (const d of fresh) {
  const rep = NS.reputation.evaluate('https://' + d + '/', { policy });
  const k = rep.signal.id + (rep.signal.kind ? ':' + rep.signal.kind : '');
  by[k] = (by[k] || 0) + 1;
  act.clabe[NS.decision.decide([{ type: 'clabe' }], rep, policy).action]++;
  act.card[NS.decision.decide([{ type: 'card' }], rep, policy).action]++;
}
const p = (x) => (100 * x / (fresh.length || 1)).toFixed(1) + '%';
console.log(`Dominios nuevos (no estaban el día 0): ${fresh.length}`);
for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(28)} ${String(v).padStart(7)}  ${p(v)}`);
console.log(`CLABE   → bloquear ${p(act.clabe.block)} · avisar ${p(act.clabe.warn)} · pasar ${p(act.clabe.pass)}`);
console.log(`Tarjeta → bloquear ${p(act.card.block)} · avisar ${p(act.card.warn)} · pasar ${p(act.card.pass)}`);
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'eval-nuevos.json'), JSON.stringify({ at: new Date().toISOString(), n: fresh.length, bySignal: by, actions: act }, null, 2));
