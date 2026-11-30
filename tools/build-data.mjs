#!/usr/bin/env node
/*
 * Compila los datos de reputación que van empaquetados en la extensión.
 *
 *   node tools/build-data.mjs --raw ../rawdata            # usa archivos ya descargados
 *   node tools/build-data.mjs --raw ./rawdata --fetch      # los descarga primero (necesita internet)
 *
 * Entradas (en --raw):
 *   public_suffix_list.dat     Public Suffix List
 *   openphish_feed.txt         OpenPhish Community Feed: solo para `npm run eval` (sus términos prohíben redistribuirlo; no se empaqueta)
 *   phishing_db_active.txt     Phishing.Database, dominios activos (MIT)
 *   tranco.csv | top10k_alexa.txt   lista de popularidad (rank,dominio o un dominio por línea)
 *
 * Higiene del feed: nunca se mete a la lista negra un dominio popular, oficial o de hosting
 * solo porque alguien hospedó ahí un phishing. Se guarda el hostname exacto en su lugar.
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const EXT = path.join(__dirname, '..', 'extension');
const DATA = path.join(EXT, 'data');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i === -1 ? def : args[i + 1];
};
const RAW = path.resolve(opt('--raw', path.join(__dirname, '..', 'rawdata')));
const TOP_N = +opt('--top', 10000);
const BLOOM_P = +opt('--bloom-p', 1e-5);

const SOURCES = {
  psl: ['public_suffix_list.dat', 'https://publicsuffix.org/list/public_suffix_list.dat'],
  openphish: ['openphish_feed.txt', 'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt'],
  phishdb: ['phishing_db_active.txt', 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE.txt'],
  tranco: ['tranco.csv', 'https://tranco-list.eu/top-1m.csv.zip'],
  // Respaldo de popularidad si Tranco no responde, y dataset para recalibrar el DGA (npm run dga / eval)
  alexa: ['top10k_alexa.txt', 'https://raw.githubusercontent.com/zer0h/top-1000000-domains/master/top-10000-domains'],
  dga: ['dga_domains_full.csv', 'https://raw.githubusercontent.com/chrmor/DGA_domains_dataset/master/dga_domains_full.csv'],
};

// ───────────── descarga opcional ─────────────
function unzipFirstEntry(buf) {
  // ZIP mínimo: primer «local file header» (0x04034b50), deflate o almacenado.
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('no es zip');
  const method = buf.readUInt16LE(8);
  const compSize = buf.readUInt32LE(18);
  const nameLen = buf.readUInt16LE(26);
  const extraLen = buf.readUInt16LE(28);
  const start = 30 + nameLen + extraLen;
  const data = buf.subarray(start, compSize ? start + compSize : undefined);
  return method === 0 ? data : zlib.inflateRawSync(data);
}

async function fetchAll() {
  fs.mkdirSync(RAW, { recursive: true });
  for (const [key, [file, src]] of Object.entries(SOURCES)) {
    process.stdout.write(`descargando ${key}… `);
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      let buf = Buffer.from(await res.arrayBuffer());
      if (src.endsWith('.zip')) buf = unzipFirstEntry(buf);
      fs.writeFileSync(path.join(RAW, file), buf);
      console.log(`${(buf.length / 1024).toFixed(0)} KB`);
    } catch (e) {
      console.log('falló (' + e.message + '), se usará lo que haya en --raw');
    }
  }
}

function readRaw(name, required = true) {
  const p = path.join(RAW, name);
  if (!fs.existsSync(p)) {
    if (required) throw new Error('Falta ' + p + ' (usa --fetch o descárgalo a mano)');
    return null;
  }
  return fs.readFileSync(p, 'utf8');
}

function mtimeISO(name) {
  const p = path.join(RAW, name);
  return fs.existsSync(p) ? fs.statSync(p).mtime.toISOString() : null;
}

function writeData(file, varName, value, header) {
  const body = `/* ${header} — generado por tools/build-data.mjs, no editar a mano */\n` +
    `(function (root) { 'use strict'; root.DNSShield.data.${varName} = ${JSON.stringify(value)}; })(typeof globalThis !== 'undefined' ? globalThis : this);\n`;
  fs.writeFileSync(path.join(DATA, file), body);
  return body.length;
}

// ───────────── principal ─────────────
if (args.includes('--fetch')) await fetchAll();

// 1) Public Suffix List → punycode, ambas secciones
const pslText = readRaw(SOURCES.psl[0]);
const rules = [];
for (let line of pslText.split('\n')) {
  line = line.trim();
  if (!line || line.startsWith('//')) continue;
  const rule = line.split(/\s/)[0];
  const prefix = rule.startsWith('!') ? '!' : rule.startsWith('*.') ? '*.' : '';
  const bare = rule.slice(prefix.length);
  const ascii = url.domainToASCII(bare) || bare;
  rules.push(prefix + ascii.toLowerCase());
}
const pslSize = writeData('psl-data.js', 'psl', rules.join(','), `Public Suffix List (${rules.length} reglas, ${mtimeISO(SOURCES.psl[0])})`);
console.log(`PSL: ${rules.length} reglas (${(pslSize / 1024).toFixed(0)} KB)`);

// Cargar el motor con la PSL recién compilada
const { load } = require('./lib/load-core.cjs');
const NS = load({ coreOnly: true });
require(path.join(EXT, 'data/psl-data.js'));
NS.psl._reset();

const hostingSuffixes = NS.data.userHosting.filter((h) => h.indexOf('/') === -1);
const onHosting = (host) => hostingSuffixes.some((s) => host === s || host.endsWith('.' + s));
const officialSet = new Set(NS.data.brands.flatMap((b) => b.domains));
const processorSet = new Set(Object.keys(NS.data.paymentProcessors));
const restricted = Object.keys(NS.data.restrictedSuffixes);

// 2) Popularidad
let popularSource = null;
let popularRaw = readRaw(SOURCES.tranco[0], false);
if (popularRaw) popularSource = 'Tranco';
else {
  popularRaw = readRaw('top10k_alexa.txt', false);
  popularSource = popularRaw ? 'Alexa top-10k (instantánea histórica; regenerar con Tranco)' : null;
}
const popular = [];
const popularSet = new Set();
// Tranco también se contamina: `googll.store` llegó al puesto 2334. Un candidato que ya está en la base de
// phishing y es casi idéntico (1 letra) a un dominio mejor posicionado se descarta: sería un imitador
// tratado como «sitio conocido». Los legítimos con phishing hospedado (amazon.ie) no se tocan.
const phishRaw = new Set((readRaw(SOURCES.phishdb[0], false) || '').split('\n').map((l) => l.trim().toLowerCase()));
function osa(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const officialLabels = new Set(NS.data.brands.flatMap((b) => b.domains.map((d) => d.split('.')[0])));
const popularLabels = [];
const popularLookalikes = [];
function lookalikeOfPopular(reg) {
  const label = reg.split('.')[0];
  if (label.length < 6 || !phishRaw.has(reg) || officialLabels.has(label)) return null;
  const near = popularLabels.find((o) => o !== label && Math.abs(o.length - label.length) <= 1 && osa(o, label) <= 1);
  return near || null;
}
if (popularRaw) {
  for (const line of popularRaw.split('\n')) {
    const d = line.trim().split(',').pop().toLowerCase();
    if (!d) continue;
    const reg = NS.psl.registrable(url.domainToASCII(d) || d);
    if (!reg || popularSet.has(reg) || onHosting(reg)) continue;
    if (!/^[a-z0-9][a-z0-9.-]*$/.test(reg)) continue; // basura de la fuente (p. ej. «_wildcard_.ph»): no es un hostname válido
    const imitated = lookalikeOfPopular(reg);
    if (imitated) { popularLookalikes.push(`${reg}≈${imitated}`); continue; }
    popularSet.add(reg);
    popular.push(reg);
    if (popularLabels.length < 1000) popularLabels.push(reg.split('.')[0]);
    if (popular.length >= TOP_N) break;
  }
}
const popSize = writeData('popular.js', 'popular', { source: popularSource, date: mtimeISO(SOURCES.tranco[0]) || mtimeISO('top10k_alexa.txt'), list: popular.join(',') }, `Dominios populares (${popular.length})`);
console.log(`Populares: ${popular.length} de ${popularSource} (${(popSize / 1024).toFixed(0)} KB)`);
if (popularLookalikes.length) console.log(`  imitadores fuera de «populares»: ${popularLookalikes.join(', ')}`);

// 3) Higiene común para feeds
const stats = { total: 0, kept: 0, hostOnly: 0, excluded: 0, invalid: 0, excludedExamples: [] };
function hygiene(host) {
  host = host.toLowerCase().replace(/\.$/, '');
  if (!host || host.indexOf('.') === -1) { stats.invalid++; return null; }
  const ascii = url.domainToASCII(host);
  if (!ascii) { stats.invalid++; return null; }
  const reg = NS.psl.registrable(ascii);
  if (!reg) { stats.invalid++; return null; }
  const protectedReg = popularSet.has(reg) || officialSet.has(reg) || processorSet.has(reg) ||
    restricted.some((s) => reg.endsWith('.' + s)) || hostingSuffixes.includes(reg);
  if (protectedReg) {
    if (ascii === reg || hostingSuffixes.includes(ascii)) {
      stats.excluded++;
      if (stats.excludedExamples.length < 12) stats.excludedExamples.push(ascii);
      return null;
    }
    stats.hostOnly++;
  }
  stats.kept++;
  return ascii;
}

// 4) OpenPhish NO se empaqueta: sus términos prohíben redistribuir el feed («distribute»,
//    «make available to any third party») y el uso comercial (openphish.com/terms.html).
//    Se sigue descargando a rawdata/ (que nunca se publica) solo para medir en privado con
//    `npm run eval`. Para empaquetarlo haría falta su permiso por escrito.
const opCount = (readRaw(SOURCES.openphish[0], false) || '').split('\n').filter((l) => l.trim()).length;
console.log(`OpenPhish: ${opCount} URLs en rawdata/ (solo evaluación privada; no se empaqueta)`);

// 5) Phishing.Database → filtro de Bloom
Object.assign(stats, { total: 0, kept: 0, hostOnly: 0, excluded: 0, invalid: 0, excludedExamples: [] });
const pdText = readRaw(SOURCES.phishdb[0], false) || '';
const pdHosts = [];
const seen = new Set();
for (const line of pdText.split('\n')) {
  const d = line.trim();
  if (!d || d.startsWith('#')) continue;
  stats.total++;
  const h = hygiene(d);
  if (h && !seen.has(h)) { seen.add(h); pdHosts.push(h); }
}
let feedSize = 0;
if (pdHosts.length) {
  const f = NS.bloom.create(pdHosts.length, BLOOM_P);
  for (const h of pdHosts) NS.bloom.add(f, h);
  feedSize = writeData('threats-feed.js', 'threatFeed', {
    source: 'Phishing.Database (dominios activos)', license: 'MIT', date: mtimeISO(SOURCES.phishdb[0]),
    n: pdHosts.length, p: BLOOM_P, m: f.m, k: f.k, bits: NS.bloom.toBase64(f.bits),
  }, `Filtro de Bloom con ${pdHosts.length} dominios`);
} else {
  feedSize = writeData('threats-feed.js', 'threatFeed', null, 'Sin feed');
}
console.log(`Phishing.Database: ${stats.total} entradas → ${pdHosts.length} en el filtro (${(feedSize / 1024).toFixed(0)} KB)`);
console.log(`  higiene: ${stats.hostOnly} solo por hostname, ${stats.excluded} excluidas por ser populares/oficiales/hosting, ${stats.invalid} inválidas`);
console.log(`  ejemplos excluidos: ${stats.excludedExamples.join(', ')}`);

fs.writeFileSync(path.join(__dirname, '..', 'docs', 'data-build-report.json'), JSON.stringify({
  builtAt: new Date().toISOString(), psl: rules.length, popular: { n: popular.length, source: popularSource },
  openphish: { packaged: false, evalOnlyUrls: opCount, reason: 'Términos de OpenPhish: sin redistribución ni uso comercial' },
  phishingDatabase: { n: pdHosts.length, stats, bloomP: BLOOM_P, kb: Math.round(feedSize / 1024) },
}, null, 2));
