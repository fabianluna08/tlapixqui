#!/usr/bin/env node
/*
 * Tlapixqui contra los competidores, con los mismos dominios: VirusTotal reporta qué marca cada motor
 * (Google Safe Browsing, Kaspersky, BitDefender, ESET, Netcraft…) y aquí se compara con lo que decide
 * Tlapixqui sin internet, con y sin sus listas.
 *
 *   node tools/vt-compare.cjs <archivo-de-dominios> [--max 60] [--label nombre]
 *
 * Clave: se lee de %USERPROFILE%\.vt_api_key (o de VT_API_KEY). Nunca se imprime ni se guarda en resultados.
 * Plan gratuito: 4 consultas por minuto → se espera 15.5 s entre consultas.
 * Solo se consultan nombres de dominio a la API de VirusTotal; no se visita ningún sitio.
 * Correr de nuevo con el mismo --label otro día compara contra la corrida anterior (¿quién llegó tarde?).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');

const ROOT = path.join(__dirname, '..');
const NS = require('./lib/load-core.cjs').load();
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i === -1 ? d : args[i + 1]; };
const FILE = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
const MAX = +opt('--max', 60);
const LABEL = opt('--label', 'muestra');
const OUTDIR = path.join(ROOT, 'rawdata', 'vt');
fs.mkdirSync(OUTDIR, { recursive: true });

function apiKey() {
  const f = path.join(os.homedir(), '.vt_api_key');
  const k = (process.env.VT_API_KEY || (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')).trim();
  if (!/^[0-9a-f]{64}$/i.test(k)) { console.error('Falta la clave de VirusTotal en ~/.vt_api_key'); process.exit(1); }
  return k;
}
const KEY = apiKey();

function vtDomain(domain) {
  return new Promise((resolve) => {
    const req = https.get({ host: 'www.virustotal.com', path: '/api/v3/domains/' + encodeURIComponent(domain), headers: { 'x-apikey': KEY, accept: 'application/json' }, timeout: 30000 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        if (res.statusCode === 404) return resolve({ status: 'no-en-vt' });
        if (res.statusCode === 429) return resolve({ status: 'cuota' });
        if (res.statusCode !== 200) return resolve({ status: 'error-' + res.statusCode });
        try {
          const a = JSON.parse(body).data.attributes;
          const engines = {};
          for (const [name, r] of Object.entries(a.last_analysis_results || {})) {
            engines[name] = r.category === 'malicious' || r.category === 'suspicious' || r.result === 'phishing' || r.result === 'malicious';
          }
          resolve({ status: 'ok', engines, stats: a.last_analysis_stats, analyzedAt: a.last_analysis_date ? new Date(a.last_analysis_date * 1000).toISOString() : null, created: a.creation_date ? new Date(a.creation_date * 1000).toISOString() : null });
        } catch (e) { resolve({ status: 'json' }); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 'timeout' }); });
    req.on('error', () => resolve({ status: 'red' }));
  });
}

const saved = { s: NS.data.threatsSample, f: NS.data.threatFeed };
function tlapixqui(domain, lists) {
  NS.data.threatsSample = lists ? saved.s : null;
  NS.data.threatFeed = lists ? saved.f : null;
  NS.reputation._reset();
  const rep = NS.reputation.evaluate('https://' + domain + '/');
  return { signal: rep.signal.id, risk: rep.risk, flagged: rep.risk >= 0.6 };
}

(async () => {
  if (!FILE || !fs.existsSync(FILE)) { console.error('Uso: node tools/vt-compare.cjs <archivo-de-dominios> [--max 60] [--label nombre]'); process.exit(1); }
  const domains = [...new Set(fs.readFileSync(FILE, 'utf8').split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#')))].slice(0, MAX);
  console.log(`${domains.length} dominios · ~${Math.ceil(domains.length * 15.5 / 60)} min por el límite del plan gratuito`);
  const rows = [];
  for (const [i, d] of domains.entries()) {
    let vt = await vtDomain(d);
    if (vt.status === 'cuota') { await new Promise((r) => setTimeout(r, 61000)); vt = await vtDomain(d); }
    const row = { domain: d, vt, tlxNoLists: tlapixqui(d, false), tlxShipped: tlapixqui(d, true) };
    rows.push(row);
    const n = vt.engines ? Object.values(vt.engines).filter(Boolean).length : 0;
    console.log(`${String(i + 1).padStart(3)} ${d.padEnd(45)} VT:${vt.status === 'ok' ? n + ' motores' : vt.status}  Tlapixqui:${row.tlxNoLists.signal}`);
    if (i < domains.length - 1) await new Promise((r) => setTimeout(r, 15500));
  }
  NS.data.threatsSample = saved.s; NS.data.threatFeed = saved.f; NS.reputation._reset();

  const stamp = new Date().toISOString();
  const out = path.join(OUTDIR, `${LABEL}-${stamp.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(out, JSON.stringify({ at: stamp, label: LABEL, source: path.basename(FILE), rows }, null, 2));
  console.log('Resultados crudos: ' + path.relative(ROOT, out));
})();
