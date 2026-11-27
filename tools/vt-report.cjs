#!/usr/bin/env node
/*
 * Resume la última corrida de tools/vt-compare.cjs en docs/competencia-vt.md.
 *   node tools/vt-report.cjs [--label dia-cero]
 * Si hay una corrida anterior con la misma etiqueta, muestra cuántos dominios marcó cada motor después (retraso).
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'rawdata', 'vt');
const args = process.argv.slice(2);
const LABEL = args.includes('--label') ? args[args.indexOf('--label') + 1] : 'dia-cero';
const runs = fs.readdirSync(DIR).filter((f) => f.startsWith(LABEL + '-') && f.endsWith('.json')).sort();
if (!runs.length) { console.error('No hay corridas con la etiqueta ' + LABEL); process.exit(1); }
const load = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const cur = load(runs[runs.length - 1]);
const prev = runs.length > 1 ? load(runs[runs.length - 2]) : null;

const rows = cur.rows;
const n = rows.length;
const inVt = rows.filter((r) => r.vt.status === 'ok');
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '—');
const flaggedBy = (r) => (r.vt.engines ? Object.entries(r.vt.engines).filter(([, v]) => v).map(([k]) => k) : []);

// Tasa por motor: sobre los dominios que VirusTotal conoce (si no está en VT, ningún motor tiene dato)
const engines = {};
for (const r of inVt) for (const [k, v] of Object.entries(r.vt.engines)) { engines[k] = engines[k] || { hit: 0, seen: 0 }; engines[k].seen++; if (v) engines[k].hit++; }
const ranked = Object.entries(engines).filter(([, e]) => e.hit > 0).sort((a, b) => b[1].hit - a[1].hit);
const NAMED = ['Google Safebrowsing', 'Kaspersky', 'BitDefender', 'ESET', 'Netcraft', 'Fortinet', 'Sophos', 'Avira', 'Webroot', 'Forcepoint ThreatSeeker', 'Phishtank', 'OpenPhish', 'Trustwave', 'G-Data', 'Emsisoft'];

const anyEngine = rows.filter((r) => flaggedBy(r).length > 0).length;
const tlxStrong = rows.filter((r) => r.tlxNoLists.risk >= 0.6).length;
const tlxSignal = rows.filter((r) => r.tlxNoLists.risk > 0.4).length;
const tlxCardBlock = tlxStrong; // tarjeta 1.0 × riesgo ≥ 0.6 → bloquear
const tlxClabeBlock = rows.filter((r) => 0.9 * r.tlxNoLists.risk + 1e-9 >= 0.6).length;
// En los reportes de DOMINIO de VirusTotal, Google Safe Browsing puede no venir (se consulta sobre URLs completas).
// Sin el motor en el resultado no hay dato: no se cuenta como «no lo marca».
const gRows = rows.filter((r) => r.vt.engines && 'Google Safebrowsing' in r.vt.engines);
const g = (r) => r.vt.engines && r.vt.engines['Google Safebrowsing'];
const googleHit = gRows.filter(g).length;
const tlxNotGoogle = gRows.filter((r) => r.tlxNoLists.risk >= 0.6 && !g(r));
const googleNotTlx = gRows.filter((r) => g(r) && r.tlxNoLists.risk < 0.6);
const gCell = (x) => (gRows.length ? `${x} de ${gRows.length} | ${pct(x, gRows.length)}` : 'sin dato | —');
const missedByAll = rows.filter((r) => flaggedBy(r).length === 0);
const missedByAllTlx = missedByAll.filter((r) => r.tlxNoLists.risk >= 0.6);
const bySignal = {};
for (const r of rows) bySignal[r.tlxNoLists.signal] = (bySignal[r.tlxNoLists.signal] || 0) + 1;

let md = `# Tlapixqui contra los competidores en VirusTotal

Corrida: ${cur.at} · ${n} dominios al azar (semilla 7) de ${cur.source} · etiqueta \`${cur.label}\`.

**Qué se mide.** Los mismos dominios de phishing, que Phishing.Database agregó entre el 2 de octubre y el 25 de
noviembre de 2026 y que **no** estaban en la lista empaquetada de Tlapixqui. VirusTotal reporta qué marca hoy cada
motor (Google Safe Browsing, Kaspersky, BitDefender…). Tlapixqui se evalúa **sin internet y sin listas**, solo con
heurísticas, que es su situación con un dominio que no conoce.

**Ojo, no es una carrera justa a favor de nadie:** los competidores llevan hasta 8 semanas viendo estos dominios
(sus listas se actualizan); Tlapixqui los ve por primera vez. Y un motor que «no marca» puede ser porque nunca lo
analizó. Solo se consultaron nombres de dominio a la API de VirusTotal; no se visitó ningún sitio.

## Resumen

| | Dominios | % |
|---|---:|---:|
| VirusTotal los conoce | ${inVt.length} | ${pct(inVt.length, n)} |
| Al menos un motor los marca hoy | ${anyEngine} | ${pct(anyEngine, n)} |
| **Google Safe Browsing** los marca hoy | ${gCell(googleHit)} |
| Tlapixqui, sin listas: señal concreta (riesgo > 0.4) | ${tlxSignal} | ${pct(tlxSignal, n)} |
| Tlapixqui, sin listas: bloquearía una tarjeta (riesgo ≥ 0.6) | ${tlxCardBlock} | ${pct(tlxCardBlock, n)} |
| Tlapixqui, sin listas: bloquearía una CLABE | ${tlxClabeBlock} | ${pct(tlxClabeBlock, n)} |
| Tlapixqui, sin listas: dejaría pasar una tarjeta en silencio (riesgo < 0.3) | ${rows.filter((r) => r.tlxNoLists.risk < 0.3).length} | ${pct(rows.filter((r) => r.tlxNoLists.risk < 0.3).length, n)} |
| Ningún motor los marca, pero Tlapixqui bloquearía una tarjeta | ${missedByAllTlx.length} | ${pct(missedByAllTlx.length, n)} |
| Tlapixqui bloquearía una tarjeta y Google Safe Browsing no los marca | ${gCell(tlxNotGoogle.length)} |
| Google Safe Browsing los marca y Tlapixqui no bloquearía | ${gCell(googleNotTlx.length)} |

Señal que decidió en Tlapixqui: ${Object.entries(bySignal).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}.

## Detección por motor (sobre los ${inVt.length} que VirusTotal conoce)

| Motor | Marca | % |
|---|---:|---:|
${ranked.slice(0, 15).map(([k, e]) => `| ${k} | ${e.hit} | ${pct(e.hit, e.seen)} |`).join('\n')}

Motores conocidos que no aparecen arriba: ${NAMED.filter((k) => !ranked.slice(0, 15).some(([r]) => r === k)).map((k) => `${k} ${engines[k] ? pct(engines[k].hit, engines[k].seen) : 'sin dato'}`).join(' · ')}.
`;

if (prev) {
  const before = new Map(prev.rows.map((r) => [r.domain, new Set(flaggedBy(r))]));
  const late = {};
  for (const r of rows) for (const e of flaggedBy(r)) if (before.has(r.domain) && !before.get(r.domain).has(e)) late[e] = (late[e] || 0) + 1;
  md += `\n## Retraso: comparado con la corrida anterior (${prev.at})\n\nMarcas nuevas desde entonces, por motor (dominios que antes no marcaba y ahora sí): ${Object.entries(late).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} +${v}`).join(' · ') || 'ninguna'}.\n`;
}

md += `\n## Limitaciones\n\n${gRows.length ? '' : '- **Google Safe Browsing no aparece en los reportes de dominio de VirusTotal** (se consulta sobre URLs completas), así que este experimento no dice nada de Google. Para medirlo hace falta la API de Safe Browsing o consultas por URL.\n'}- ${n} dominios: el margen de error es amplio (±${(98 / Math.sqrt(n)).toFixed(0)} puntos aprox.).\n- La muestra viene de un feed internacional (carteras cripto, servicios de EE. UU.); casi no hay marcas mexicanas, que es donde Tlapixqui tiene ventaja.\n- VirusTotal muestra el último análisis de cada dominio, no cuándo lo marcó cada motor por primera vez.\n- Tlapixqui decide con el dato además del dominio: este experimento solo compara la parte del destino.\n\nReproducir: \`node tools/vt-compare.cjs rawdata/vt/muestra-dia-cero.txt --label dia-cero\` (clave en ~/.vt_api_key) y \`node tools/vt-report.cjs\`.\n`;
fs.writeFileSync(path.join(ROOT, 'docs', 'competencia-vt.md'), md);
console.log(md);
