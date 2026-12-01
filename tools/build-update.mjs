#!/usr/bin/env node
/*
 * Construye y firma el paquete de actualización de listas a partir de lo que dejó `build-data`.
 *
 *   node tools/build-data.mjs --raw ./rawdata --fetch      (regenera extension/data/*.js)
 *   UPDATE_SIGNING_KEY='{"kty":"EC",…}' node tools/build-update.mjs [--out dist/lista] [--kid k1] [--previous lista-anterior.json]
 *
 * Salida: <out>/lista.json (el sobre firmado) y <out>/lista-info.json (resumen público, sin la lista).
 * --previous: el sobre publicado antes. Se niega a publicar si la lista nueva tiene menos de la mitad de dominios
 * (origen roto o envenenado) o si no es más nueva. Es la misma regla que aplica la extensión, pero antes de publicar.
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i === -1 ? d : args[i + 1]; };
const OUT = path.resolve(opt('--out', path.join(ROOT, 'dist', 'lista')));
const KID = opt('--kid', 'k1');
const fail = (m) => { console.error('✘ ' + m); process.exit(1); };

const NS = require('./lib/load-core.cjs').load({ coreOnly: true });
for (const f of ['threats-feed.js', 'popular.js']) require(path.join(ROOT, 'extension', 'data', f));
const feed = NS.data.threatFeed;
const pop = NS.data.popular;
if (!feed || !pop) fail('Faltan extension/data/threats-feed.js o popular.js: corre antes tools/build-data.mjs');

let keyJson = process.env.UPDATE_SIGNING_KEY;
if (!keyJson && opt('--key')) keyJson = fs.readFileSync(opt('--key'), 'utf8');
if (!keyJson) fail('Falta la llave privada: variable UPDATE_SIGNING_KEY o --key <archivo>');
let jwk;
try { jwk = JSON.parse(keyJson); } catch (_) { fail('La llave privada no es JSON (JWK)'); }

const builtAt = new Date().toISOString();
const payload = { v: 1, builtAt, threatFeed: feed, popular: pop };

// Reglas de publicación (mismas que aplica la extensión al recibir)
if (opt('--previous') && fs.existsSync(opt('--previous'))) {
  try {
    const prev = JSON.parse(JSON.parse(fs.readFileSync(opt('--previous'), 'utf8')).payload);
    if (prev.threatFeed && feed.n < prev.threatFeed.n * NS.update.LIMITS.feedMinFraction) fail(`La lista nueva (${feed.n}) tiene menos de la mitad de la anterior (${prev.threatFeed.n}). No se publica.`);
    if (prev.builtAt && !(Date.parse(builtAt) > Date.parse(prev.builtAt))) fail('La lista nueva no es más reciente que la anterior.');
  } catch (e) { console.warn('⚠ No pude leer --previous; se publica sin esa comprobación: ' + e.message); }
}
// Debe pasar el mismo validador que usa la extensión
try { NS.update.validatePayload(JSON.parse(JSON.stringify(payload))); } catch (e) { fail('El paquete no pasa la validación de la extensión: ' + e.message); }

const text = JSON.stringify(payload);
const key = await crypto.webcrypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
const sig = Buffer.from(await crypto.webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(text, 'utf8'))).toString('base64');
const envelope = JSON.stringify({ v: 1, kid: KID, payload: text, sig });

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'lista.json'), envelope);
fs.writeFileSync(path.join(OUT, 'lista-info.json'), JSON.stringify({
  builtAt, kid: KID, domains: feed.n, popular: pop.list.split(',').length, bytes: Buffer.byteLength(envelope),
  sha256: crypto.createHash('sha256').update(envelope).digest('hex'),
}, null, 2) + '\n');
console.log(`✔ ${path.relative(process.cwd(), path.join(OUT, 'lista.json'))}: ${feed.n} dominios, ${(Buffer.byteLength(envelope) / 1048576).toFixed(2)} MB, firmado con «${KID}»`);
