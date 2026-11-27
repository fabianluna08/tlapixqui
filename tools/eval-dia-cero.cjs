#!/usr/bin/env node
/*
 * Phishing de día cero: ¿qué detecta Tlapixqui de un dominio que NINGUNA lista empaquetada conoce?
 *
 *   node tools/eval-dia-cero.cjs [--fetch] [ruta/a/rawdata]
 *
 *   --fetch  baja las listas (solo texto, de raw.githubusercontent.com y api.github.com) a rawdata/.
 *            Nunca se visita ni se resuelve ningún dominio de phishing: se analizan como cadenas.
 *
 * Fuentes (Phishing.Database, MIT):
 *   1. Phishing-Database/Phishing.Database: phishing-domains-NEW-today.txt y NEW-last-hour.txt.
 *      Se bajan y se reporta su frescura (último commit que los tocó). Si están viejos o vacíos, no
 *      representan «hoy».
 *   2. Phishing-Database/phishing (repositorio central de altas): additions/permanent/*.list.
 *      Muestra principal = lo que se agregó entre BASE (último commit antes de que el feed ACTIVE que
 *      empaquetamos dejara de actualizarse) y HEAD (hoy). Eso es el phishing que llegó a la base
 *      después de la instantánea empaquetada.
 *   Luego se quita todo lo que ya estaba en la lista empaquetada (filtro de Bloom, como reputation.js).
 *
 * Falsos positivos: .mx/.com.mx de la lista de popularidad empaquetada + dominios oficiales de marcas,
 * y rawdata/tranco.csv si existe.
 */
const fs = require('fs');
const path = require('path');
const { load } = require('./lib/load-core.cjs');
const NS = load();

const args = process.argv.slice(2);
const FETCH = args.includes('--fetch');
const RAW = args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'rawdata');
const OUT = path.join(__dirname, '..', 'docs');
const ADD = path.join(RAW, 'pdb-additions');

const POLICY = NS.policy.merge({}, {});
const pct = (a, b) => (b ? (100 * a / b) : 0);
const f1 = (x) => x.toFixed(1) + '%';
const nf = (x) => x.toLocaleString('es-MX');

// Hallazgos reales del detector (no objetos a mano): CLABE sintética de Banorte y tarjeta de prueba.
const CLABE = NS.detectors.scanFields([{ name: 'clabe', value: '072000123456789013' }]);
const CARD = NS.detectors.scanFields([{ name: 'tarjeta', value: '4242 4242 4242 4242' }]);
if (!CLABE.length || CLABE[0].type !== 'clabe' || !CARD.length || CARD[0].type !== 'card') throw new Error('Los detectores no reconocieron los datos de prueba');

const MAIN_REPO = 'Phishing-Database/Phishing.Database';
const ADD_REPO = 'Phishing-Database/phishing';
const NEW_FILES = ['phishing-domains-NEW-today.txt', 'phishing-domains-NEW-last-hour.txt'];
const ADD_FILES = ['domains.list', 'domains.wildcard.list', 'links.list'];

// ───── Descarga (solo texto, solo GitHub) ─────
async function gh(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'tlapixqui-eval', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.json();
}
async function rawText(repo, ref, file) {
  const url = `https://raw.githubusercontent.com/${repo}/${ref}/${file}`;
  const r = await fetch(url, { headers: { 'User-Agent': 'tlapixqui-eval' } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.text();
}
async function fetchAll() {
  fs.mkdirSync(ADD, { recursive: true });
  const meta = { downloadedAt: new Date().toISOString(), feedDate: NS.data.threatFeed.date, newFiles: {} };
  for (const f of NEW_FILES) {
    fs.writeFileSync(path.join(RAW, f), await rawText(MAIN_REPO, 'master', f));
    const c = await gh(`https://api.github.com/repos/${MAIN_REPO}/commits?path=${f}&per_page=1`);
    meta.newFiles[f] = { lastCommit: c[0] ? c[0].commit.committer.date : null };
  }
  const mainHead = await gh(`https://api.github.com/repos/${MAIN_REPO}/commits?path=phishing-domains-ACTIVE.txt&per_page=1`);
  meta.activeLastCommit = mainHead[0].commit.committer.date;
  // BASE: último commit del repositorio de altas antes de que ACTIVE dejara de cambiar.
  const base = await gh(`https://api.github.com/repos/${ADD_REPO}/commits?per_page=1&until=${meta.activeLastCommit}`);
  const head = await gh(`https://api.github.com/repos/${ADD_REPO}/commits/master`);
  meta.base = { sha: base[0].sha, date: base[0].commit.committer.date };
  meta.head = { sha: head.sha, date: head.commit.committer.date };
  for (const [tag, ref] of [['base', meta.base.sha], ['head', meta.head.sha]]) {
    for (const f of ADD_FILES) fs.writeFileSync(path.join(ADD, `${tag}-${f}.txt`), await rawText(ADD_REPO, ref, 'additions/permanent/' + f));
  }
  // Contraste (opcional): feed público de OpenPhish de hoy. Sus términos prohíben redistribuirlo:
  // se queda en rawdata/ y en el reporte van solo totales, como en tools/eval-real.cjs.
  try {
    fs.writeFileSync(path.join(RAW, 'openphish_today.txt'), await rawText('openphish/public_feed', 'main', 'feed.txt'));
    const c = await gh('https://api.github.com/repos/openphish/public_feed/commits?per_page=1');
    meta.openphish = { lastCommit: c[0] ? c[0].commit.committer.date : null };
  } catch (e) { meta.openphish = { error: String(e.message || e) }; }
  fs.writeFileSync(path.join(ADD, 'refs.json'), JSON.stringify(meta, null, 2));
  return meta;
}

// ───── Lectura ─────
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#')) : []);
function hostOf(entry) {
  let s = entry.replace(/^\*\./, '');
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(s)) { try { s = new URL(s).hostname; } catch (_) { return null; } }
  s = s.split('/')[0].replace(/\.$/, '');
  return /^[a-z0-9._[\]:-]+$/.test(s) && s.includes('.') ? s : null;
}
function hostSet(file) { const out = new Set(); for (const l of lines(file)) { const h = hostOf(l); if (h) out.add(h); } return out; }

// ───── Lista empaquetada: misma cadena de sufijos que reputation.js ─────
const BLOOM = NS.bloom.load(NS.data.threatFeed);
const SAMPLE_HOSTS = new Set((NS.data.threatsSample && NS.data.threatsSample.hosts) || []);
function inPackagedList(host) {
  const p = NS.psl.parse(host);
  const reg = p.ip ? host : p.registrable || host;
  let h = host;
  while (h && h.length >= reg.length) {
    if (NS.bloom.has(BLOOM, h) || SAMPLE_HOSTS.has(h)) return true;
    const dot = h.indexOf('.');
    if (dot === -1) break;
    h = h.slice(dot + 1);
  }
  return false;
}

// ───── Listas apagadas → solo heurísticas ─────
function listsOff() { NS.data.threatsSample = null; NS.data.threatsOpenPhish = null; NS.data.threatFeed = null; NS.reputation._reset(); }

function summarize(hosts) {
  const bySignal = {};
  const examples = {};
  const actions = { clabe: { block: 0, warn: 0, pass: 0 }, card: { block: 0, warn: 0, pass: 0 } };
  let specific = 0;
  let strong = 0;
  const strongList = [];
  for (const h of hosts) {
    const rep = NS.reputation.evaluate(/^https?:\/\//.test(h) ? h : 'https://' + h + '/', { policy: POLICY });
    const id = rep.signal.id + (rep.signal.kind ? ':' + rep.signal.kind : '');
    bySignal[id] = (bySignal[id] || 0) + 1;
    (examples[id] = examples[id] || []).length < 3 && examples[id].push(h);
    if (rep.risk > 0.4) specific++;
    if (rep.risk >= 0.6) { strong++; strongList.push({ host: h, signal: id, reason: rep.signal.reason }); }
    actions.clabe[NS.decision.decide(CLABE, rep, POLICY).action]++;
    actions.card[NS.decision.decide(CARD, rep, POLICY).action]++;
  }
  return { n: hosts.length, bySignal, examples, actions, specific, strong, strongList };
}

// Marcas mexicanas por nombre, con los tokens de data/brands.js y la misma distinción que el motor:
//   tokens: subcadena al inicio o después de un separador (banorteseguro, mi-banorte)
//   short:  solo como palabra completa (bbva-mx sí; amazonaws.com o klarna no)
// (tools/eval-real.cjs trata los short como subcadena: ahí «amazonaws» contaba como Amazon.)
const longTokens = NS.data.brands.flatMap((b) => b.tokens || []);
const shortTokens = NS.data.brands.flatMap((b) => b.short || []);
const mxRe = new RegExp('(^|[^a-z])(' + longTokens.join('|') + ')', 'i');
const mxShortRe = new RegExp('(^|[^a-z])(' + shortTokens.join('|') + ')($|[^a-z])', 'i');
const isMx = (h) => mxRe.test(h) || mxShortRe.test(h);

(async () => {
  let meta;
  if (FETCH) meta = await fetchAll();
  else if (fs.existsSync(path.join(ADD, 'refs.json'))) meta = JSON.parse(fs.readFileSync(path.join(ADD, 'refs.json'), 'utf8').replace(/^﻿/, ''));
  else { console.error('Faltan datos: corre con --fetch'); process.exit(2); }

  const report = { at: new Date().toISOString(), meta, feed: { date: NS.data.threatFeed.date, n: NS.data.threatFeed.n } };

  // OpenPhish de hoy: URLs cuyo host no está en la lista empaquetada (antes de apagar listas)
  const opFile = path.join(RAW, 'openphish_today.txt');
  const opUrls = lines(opFile).filter((u) => /^https?:\/\//.test(u));
  const opFresh = opUrls.filter((u) => { const h = hostOf(u); return h && !inPackagedList(h); });

  // 1) Archivos NEW del repositorio principal
  report.newFiles = {};
  for (const f of NEW_FILES) {
    const hs = [...hostSet(path.join(RAW, f))];
    report.newFiles[f] = { n: hs.length, inList: hs.filter(inPackagedList).length, lastCommit: meta.newFiles && meta.newFiles[f] ? meta.newFiles[f].lastCommit : null, hosts: hs };
  }

  // 2) Altas entre BASE y HEAD, por archivo
  const src = {};
  const all = new Set();
  for (const f of ADD_FILES) {
    const before = hostSet(path.join(ADD, `base-${f}.txt`));
    const after = hostSet(path.join(ADD, `head-${f}.txt`));
    const added = [...after].filter((h) => !before.has(h));
    src[f] = { base: before.size, head: after.size, added: added.length };
    for (const h of added) all.add(h);
  }
  // también los NEW-today del repo principal, aunque sean pocos
  for (const f of NEW_FILES) for (const h of report.newFiles[f].hosts) all.add(h);
  const candidates = [...all].sort();
  const already = candidates.filter(inPackagedList);
  const fresh = candidates.filter((h) => !inPackagedList(h));
  report.additions = { sources: src, candidates: candidates.length, alreadyInList: already.length, alreadyExamples: already.slice(0, 10), fresh: fresh.length };

  // 3) Sin listas
  listsOff();
  report.fresh = summarize(fresh);
  const mx = fresh.filter(isMx);
  report.mexico = summarize(mx);
  report.mexico.hosts = mx;
  if (opUrls.length) {
    report.openphish = summarize(opFresh);
    report.openphish.total = opUrls.length;
    report.openphish.hosts = new Set(opFresh.map(hostOf)).size;
    const opMx = opFresh.filter((u) => isMx(hostOf(u)));
    report.openphishMx = summarize(opMx);
    // Sin ejemplos ni dominios: los términos de OpenPhish prohíben redistribuir el feed.
    for (const s of [report.openphish, report.openphishMx]) { s.examples = {}; s.strongList = []; }
  }
  // Referencia (NO es día cero): el subconjunto de marcas mexicanas del feed completo en tools/eval-real.cjs
  try { report.evalReal = JSON.parse(fs.readFileSync(path.join(OUT, 'eval-report.json'), 'utf8')).mexicoTargeted; } catch (_) { report.evalReal = null; }

  // 5) Legítimos mexicanos
  const popular = NS.data.popular.list.split(',');
  const popMx = popular.filter((d) => /\.mx$/.test(d));
  const official = [...new Set(NS.data.brands.flatMap((b) => b.domains))];
  report.legitPopularMx = summarize(popMx);
  report.legitOfficial = summarize(official);
  const tranco = path.join(RAW, 'tranco.csv');
  report.trancoAvailable = fs.existsSync(tranco);
  if (report.trancoAvailable) {
    const t = lines(tranco).map((l) => l.split(',').pop()).filter((d) => /\.mx$/.test(d) && !popMx.includes(d));
    report.legitTrancoMx = summarize(t);
  }

  fs.writeFileSync(path.join(OUT, 'eval-dia-cero.json'), JSON.stringify(report, null, 2));

  // ───── Markdown ─────
  const SIG = {
    'impersonation:contains': 'Imita marca (contiene el nombre)', 'impersonation:typo': 'Imita marca (typo)',
    'impersonation:homograph': 'Homógrafo', 'impersonation:mixed-script': 'Mezcla alfabetos', 'impersonation:subdomain': 'Marca en subdominio',
    dga: 'DGA', hosting: 'Hosting de usuarios', ip: 'IP directa', idn: 'Punycode', insecure: 'Sin cifrar', unknown: 'Desconocido', exfil: 'Canal de exfiltración',
    popular: 'Popular', verified: 'Verificado', processor: 'Procesador de pagos', gov: 'Gobierno', threat: 'Lista de amenazas', local: 'Local', intranet: 'Red interna',
  };
  const table = (sum) => '| Señal que decidió | Riesgo | Dominios | % | Ejemplos |\n|---|---:|---:|---:|---|\n' +
    Object.entries(sum.bySignal).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
      `| ${SIG[k] || k} | ${NS.reputation.RISK[k.split(':')[0]]} | ${nf(v)} | ${f1(pct(v, sum.n))} | ${(sum.examples[k] || []).map((e) => '`' + e + '`').join(', ') || '—'} |`).join('\n');
  const opSection = (R) => {
    const O = R.openphish;
    if (!O) return 'No se descargó el feed de OpenPhish (`rawdata/openphish_today.txt`).';
    const OM = R.openphishMx;
    return `Feed público de OpenPhish (último commit ${when(meta.openphish && meta.openphish.lastCommit)}): ${nf(O.total)} URLs; ${nf(O.n)} (${nf(O.hosts)} hosts) no estaban en la lista empaquetada. Sus términos prohíben redistribuirlo: aquí van **solo totales**, sin ejemplos.

${table(O)}

${actions(O)}

URLs de OpenPhish que usan el nombre de una marca mexicana: **${nf(OM.n)}**${OM.n ? ` → CLABE bloquear ${f1(pct(OM.actions.clabe.block, OM.n))} · avisar ${f1(pct(OM.actions.clabe.warn, OM.n))}` : ''}.`;
  };
  const actions = (sum) => `| Dato | Bloquear | Avisar | Pasar |\n|---|---:|---:|---:|\n` +
    `| CLABE (0.9) | ${f1(pct(sum.actions.clabe.block, sum.n))} | ${f1(pct(sum.actions.clabe.warn, sum.n))} | ${f1(pct(sum.actions.clabe.pass, sum.n))} |\n` +
    `| Tarjeta (1.0) | ${f1(pct(sum.actions.card.block, sum.n))} | ${f1(pct(sum.actions.card.warn, sum.n))} | ${f1(pct(sum.actions.card.pass, sum.n))} |`;
  const when = (iso) => (iso ? new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short', hour12: false }) + ' h CDMX' : '—');
  // Intervalo de Wilson al 95 %
  const wilson = (k, n) => { if (!n) return '—'; const z = 1.96; const p = k / n; const d = 1 + z * z / n; const c = (p + z * z / (2 * n)) / d; const h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return `IC 95 %: ${f1(100 * Math.max(0, c - h))}–${f1(100 * Math.min(1, c + h))}`; };
  const R = report;
  const F = R.fresh;
  const M = R.mexico;
  const nt = R.newFiles['phishing-domains-NEW-today.txt'];
  const nh = R.newFiles['phishing-domains-NEW-last-hour.txt'];
  const md = `# Phishing de día cero: solo heurísticas

Generado por \`tools/eval-dia-cero.cjs\`. Descarga: **${when(meta.downloadedAt)}** (\`${meta.downloadedAt}\`). Lista empaquetada en la extensión: ${nf(R.feed.n)} dominios, compilada el ${when(R.feed.date)}.
Ningún dominio de phishing se visitó ni se resolvió: se evalúan como texto con el mismo motor que corre en Chrome, con **todas las listas apagadas**.

## Resumen

- **Muestra:** ${nf(F.n)} dominios de phishing que entraron a Phishing.Database después de la instantánea empaquetada y que la lista empaquetada no conoce.
- **Con señal concreta** (riesgo > 0.4: imitación, DGA, IP, hosting de usuarios, http): **${f1(pct(F.specific, F.n))}** (${nf(F.specific)} de ${nf(F.n)}; ${wilson(F.specific, F.n)}).
- **CLABE:** bloquear ${f1(pct(F.actions.clabe.block, F.n))} · avisar ${f1(pct(F.actions.clabe.warn, F.n))} · pasar ${f1(pct(F.actions.clabe.pass, F.n))}. **Tarjeta:** bloquear ${f1(pct(F.actions.card.block, F.n))} · avisar ${f1(pct(F.actions.card.warn, F.n))} · pasar ${f1(pct(F.actions.card.pass, F.n))}.
- **Imitan marcas mexicanas:** ${nf(M.n)} de ${nf(F.n)} (${f1(pct(M.n, F.n))}).${M.n ? ` En ese subconjunto la CLABE se bloquea en el **${f1(pct(M.actions.clabe.block, M.n))}** (${wilson(M.actions.clabe.block, M.n)}).` : ''}${M.n < 30 ? ` **Con ${M.n} casos no hay cifra de día cero para marcas mexicanas que se pueda presentar.**` : ''}
${R.openphish ? `- **Contraste, OpenPhish de hoy** (URLs completas, ${nf(R.openphish.n)} fuera de la lista empaquetada): señal concreta en **${f1(pct(R.openphish.specific, R.openphish.n))}** (${wilson(R.openphish.specific, R.openphish.n)}); CLABE bloqueada ${f1(pct(R.openphish.actions.clabe.block, R.openphish.n))}, tarjeta bloqueada ${f1(pct(R.openphish.actions.card.block, R.openphish.n))}; con marca mexicana: ${nf(R.openphishMx.n)}.\n` : ''}- **Falsos positivos fuertes** (riesgo ≥ 0.6) en legítimos mexicanos: ${f1(pct(R.legitPopularMx.strong, R.legitPopularMx.n))} de ${nf(R.legitPopularMx.n)} \`.mx\` populares; CLABE bloqueada en ${f1(pct(R.legitPopularMx.actions.clabe.block, R.legitPopularMx.n))}.

## 1. De dónde salen los dominios «nuevos»

| Archivo | Dominios | Ya en la lista empaquetada | Último commit que lo cambió |
|---|---:|---:|---|
| \`${MAIN_REPO}/phishing-domains-NEW-today.txt\` | ${nt.n} | ${nt.inList} | ${when(nt.lastCommit)} |
| \`${MAIN_REPO}/phishing-domains-NEW-last-hour.txt\` | ${nh.n} | ${nh.inList} | ${when(nh.lastCommit)} |

El archivo de «altas de hoy» del repositorio principal no es de hoy, y el feed \`phishing-domains-ACTIVE.txt\` que empaquetamos dejó de cambiar el ${when(meta.activeLastCommit)}: la lista «compilada el 25 de noviembre» es en realidad una instantánea de esa fecha. Por eso la muestra principal sale del repositorio central de altas, **\`${ADD_REPO}\`** (\`additions/permanent/\`): todo lo agregado entre el commit [\`${meta.base.sha.slice(0, 8)}\`](https://github.com/${ADD_REPO}/commit/${meta.base.sha}) (${when(meta.base.date)}, el último antes de que ACTIVE se congelara) y [\`${meta.head.sha.slice(0, 8)}\`](https://github.com/${ADD_REPO}/commit/${meta.head.sha}) (${when(meta.head.date)}).

| Archivo de altas | En BASE | En HEAD | Agregados |
|---|---:|---:|---:|
${Object.entries(R.additions.sources).map(([f, s]) => `| \`${f}\` (hosts) | ${nf(s.base)} | ${nf(s.head)} | ${nf(s.added)} |`).join('\n')}

Candidatos (unión de hosts, más los de NEW-today): **${nf(R.additions.candidates)}**. Ya estaban en la lista empaquetada (filtro de Bloom con la misma cadena de sufijos que \`reputation.js\`): **${nf(R.additions.alreadyInList)}**. Quedan **${nf(R.additions.fresh)}** verdaderamente nuevos para Tlapixqui.

## 2. Phishing nuevo, sin listas (${nf(F.n)} dominios)

${table(F)}

Qué haría la extensión:

${actions(F)}

Por qué la CLABE casi nunca se bloquea aquí: hosting de usuarios da 0.9 × 0.6 = 0.54 (avisar) y solo DGA (0.63) o imitación (0.81) llegan a 0.6.${F.bySignal.popular ? ` Lo marcado «Popular» es ruido del feed (un CDN legítimo que venía en \`links.list\`).` : ''}

## 3. Subconjunto que imita marcas mexicanas (${nf(M.n)} dominios)

Filtro por nombre con los tokens de \`extension/data/brands.js\` y la misma distinción que el motor: \`tokens\` como subcadena (al inicio o tras un separador) y \`short\` (bbva, hsbc, sat, oxxo, amazon…) solo como palabra completa, para no contar \`amazonaws.com\` como Amazon.

${M.n ? table(M) + '\n\n' + actions(M) + '\n\nTodos: ' + M.hosts.map((h) => '`' + h + '`').join(', ') : 'Ningún dominio nuevo usa el nombre de una marca mexicana de la lista.'}

${R.evalReal ? `**Referencia, no es día cero:** en \`docs/evaluacion.md\` (\`tools/eval-real.cjs\`), los ${nf(R.evalReal.n)} dominios con marca mexicana de *todo* el feed de Phishing.Database, evaluados también sin listas, dan CLABE bloqueada en ${f1(pct(R.evalReal.actions.clabe.block, R.evalReal.n))}. Ese conjunto es phishing «viejo» (ya en listas) y su filtro cuenta los nombres cortos como subcadena (\`amazonaws\` entra como Amazon), así que no sustituye la cifra de día cero.` : ''}

## 3b. Contraste: OpenPhish de hoy, solo heurísticas

${opSection(R)}

## 4. Falsos positivos en dominios mexicanos legítimos

| Muestra | Dominios | Riesgo ≥ 0.6 | CLABE bloqueada | CLABE avisar |
|---|---:|---:|---:|---:|
| \`.mx\` de la lista de popularidad empaquetada | ${nf(R.legitPopularMx.n)} | ${f1(pct(R.legitPopularMx.strong, R.legitPopularMx.n))} | ${f1(pct(R.legitPopularMx.actions.clabe.block, R.legitPopularMx.n))} | ${f1(pct(R.legitPopularMx.actions.clabe.warn, R.legitPopularMx.n))} |
| Dominios oficiales de las ${NS.data.brands.length} marcas | ${nf(R.legitOfficial.n)} | ${f1(pct(R.legitOfficial.strong, R.legitOfficial.n))} | ${f1(pct(R.legitOfficial.actions.clabe.block, R.legitOfficial.n))} | ${f1(pct(R.legitOfficial.actions.clabe.warn, R.legitOfficial.n))} |
${R.legitTrancoMx ? `| \`.mx\` de Tranco fuera de los populares | ${nf(R.legitTrancoMx.n)} | ${f1(pct(R.legitTrancoMx.strong, R.legitTrancoMx.n))} | ${f1(pct(R.legitTrancoMx.actions.clabe.block, R.legitTrancoMx.n))} | ${f1(pct(R.legitTrancoMx.actions.clabe.warn, R.legitTrancoMx.n))} |\n` : ''}
${R.trancoAvailable ? '' : 'No hay `rawdata/tranco.csv` en esta máquina, así que no se midió la cola larga de sitios mexicanos.\n'}
${R.legitPopularMx.strongList.length ? 'Marcados con riesgo ≥ 0.6: ' + R.legitPopularMx.strongList.map((s) => `\`${s.host}\` (${SIG[s.signal] || s.signal})`).join(', ') + '.' : ''}

**Sesgo:** esta muestra es fácil. Los populares reciben riesgo 0.1 por estar en la lista de popularidad, y los oficiales reciben 0 por definición (son la lista de marcas). Mide que las reglas no se disparen contra sitios conocidos, no la tasa de error en tiendas, despachos o municipios pequeños, que son los que caen en «desconocido» (0.4 → la CLABE pide confirmación).

## Limitaciones

- **«Nuevo» es relativo a Phishing.Database, no al mundo.** Que un dominio entre hoy a esta base no prueba que Safe Browsing o un antivirus no lo conocieran antes. No medimos a ningún competidor directamente.
- **No es «hoy» en sentido estricto.** El archivo NEW-today del repositorio principal está congelado; la muestra cubre las altas de ${when(meta.base.date)} a ${when(meta.head.date)}. Varios son reportes manuales de «falso negativo» (campañas contra carteras cripto y cooperativas de EE. UU.), no un flujo automático representativo.
- **Las marcas que conoce el motor son mexicanas.** Un dominio que imita a Ledger, Trezor o Navy Federal queda en «desconocido»: por diseño, no por error de medición. El porcentaje global no es el del público objetivo.
- **Solo el nombre.** No se mira el contenido de la página, el certificado ni la edad del dominio, que en la extensión tampoco se usan.
- **Muestra chica.** ${nf(F.n)} dominios nuevos${M.n ? ` y ${nf(M.n)} con marca mexicana` : ''}: los intervalos de confianza son amplios.
- **«Desconocido» no es dejar pasar:** con 0.4, la tarjeta (0.40) y la CLABE (0.36) piden confirmación. Pero tampoco es bloquear.
`;
  fs.writeFileSync(path.join(OUT, 'eval-dia-cero.md'), md);
  console.log(md.split('## 1.')[0]);
  console.log('Señales (nuevos):', F.bySignal);
  console.log('Marcas MX:', M.n, M.bySignal);
})().catch((e) => { console.error(e); process.exit(1); });
