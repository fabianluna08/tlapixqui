#!/usr/bin/env node
/*
 * Baja kits REALES de phishing desde urlscan.io para reproducirlos con tools/replay-kit.mjs.
 * No visita ningún sitio de phishing: urlscan.io ya los visitó y guardó el DOM y las respuestas.
 *
 *   URLSCAN_API_KEY=... node tools/urlscan-kits.mjs \
 *     --query 'page.domain:*banorte* AND NOT page.domain:banorte.com AND date:>now-30d' \
 *     --max 20 --out kits-reales [--con-scripts]
 *
 * Consultas útiles (sintaxis ElasticSearch de urlscan):
 *   task.source:phishtank AND page.country:MX
 *   page.domain:(*bbva* OR *banamex* OR *santander*) AND NOT page.apexDomain:(bbva.mx OR banamex.com)
 *   page.title:"devolución" AND page.domain:*sat*
 *
 * --con-scripts: también baja los JS/CSS que el kit cargó (por hash) y los registra en
 * meta.json → assets, para que el replay los sirva sin tocar la red.
 *
 * Revisa los términos de uso de urlscan.io y respeta sus cuotas (este script espera entre llamadas).
 * Hecho sin acceso a urlscan.io desde el entorno donde se escribió: pruébenlo con --max 2 primero.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i === -1 ? d : args[i + 1]; };
const KEY = process.env.URLSCAN_API_KEY;
const query = opt('--query', null);
const max = +opt('--max', 10);
const out = path.resolve(opt('--out', 'kits-reales'));
const withScripts = args.includes('--con-scripts');
if (!KEY || !query) {
  console.error('Uso: URLSCAN_API_KEY=... node tools/urlscan-kits.mjs --query "<consulta>" [--max 10] [--out kits-reales] [--con-scripts]');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, as = 'json') {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { 'API-Key': KEY }, redirect: 'follow' });
    if (res.status === 429) { await sleep(2000 * 2 ** attempt); continue; }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return as === 'json' ? res.json() : as === 'text' ? res.text() : Buffer.from(await res.arrayBuffer());
  }
  throw new Error('demasiados 429: baja --max o espera');
}

const search = await get(`https://urlscan.io/api/v1/search/?q=${encodeURIComponent(query)}&size=${Math.min(max, 100)}`);
const results = (search.results || []).slice(0, max);
console.log(`${results.length} escaneos encontrados`);
fs.mkdirSync(out, { recursive: true });

for (const r of results) {
  const uuid = r.task && r.task.uuid || r._id;
  const pageUrl = (r.page && r.page.url) || (r.task && r.task.url);
  if (!uuid || !pageUrl) continue;
  const dir = path.join(out, uuid);
  fs.mkdirSync(dir, { recursive: true });
  try {
    const dom = await get(`https://urlscan.io/dom/${uuid}/`, 'text');
    fs.writeFileSync(path.join(dir, 'index.html'), dom);
    const meta = { url: pageUrl, uuid, time: r.task && r.task.time, fuente: 'urlscan.io', assets: {} };
    if (withScripts) {
      await sleep(1200);
      const full = await get(`https://urlscan.io/api/v1/result/${uuid}/`);
      fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
      for (const rq of (full.data && full.data.requests) || []) {
        const resp = rq.response && rq.response.response;
        const hash = rq.response && rq.response.hash;
        const type = rq.request && rq.request.type;
        if (!hash || !resp || !['Script', 'Stylesheet', 'XHR', 'Fetch'].includes(type)) continue;
        try {
          const body = await get(`https://urlscan.io/responses/${hash}/`, 'buffer');
          fs.writeFileSync(path.join(dir, 'assets', hash), body);
          meta.assets[resp.url] = 'assets/' + hash;
          await sleep(400);
        } catch (_) { /* respuesta no disponible */ }
      }
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
    console.log(`  ✔ ${uuid}  ${pageUrl.slice(0, 90)}`);
  } catch (e) {
    console.log(`  ✘ ${uuid}  ${e.message}`);
  }
  await sleep(1500);
}
console.log(`\nListo. Reprodúcelos con:  node tools/replay-kit.mjs ${path.relative(process.cwd(), out)}`);
