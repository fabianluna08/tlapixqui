#!/usr/bin/env node
/*
 * Genera el par de llaves ECDSA P-256 con el que se firma la lista diaria.
 *
 *   node tools/gen-update-key.mjs                   → llave «k1»
 *   node tools/gen-update-key.mjs --kid k2 --add    → agrega una segunda llave pública (rotación) sin quitar la anterior
 *
 * - La llave PÚBLICA se escribe en extension/core/update-key.js (va en el repositorio y en la extensión).
 * - La llave PRIVADA se escribe fuera del repositorio (por defecto ~/.config/tlapixqui/update-<kid>.jwk, modo 600)
 *   y NUNCA debe subirse. Para el workflow de GitHub va como secreto UPDATE_SIGNING_KEY.
 *
 * Rotación: publicar una versión de la extensión que traiga k1 y k2; cuando casi todos la tengan, empezar a firmar
 * con k2; más adelante retirar k1. Una llave nueva que la extensión no conoce se rechaza, por diseño.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { webcrypto as crypto } from 'node:crypto';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'extension', 'core', 'update-key.js');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i === -1 ? d : args[i + 1]; };
const kid = opt('--kid', 'k1');
const add = args.includes('--add');
const privPath = path.resolve(opt('--private', path.join(os.homedir(), '.config', 'tlapixqui', `update-${kid}.jwk`)));

if (!/^[a-z0-9-]{1,20}$/.test(kid)) { console.error('--kid debe ser minúsculas, números o guiones (máx. 20)'); process.exit(1); }
if (fs.existsSync(privPath) && !args.includes('--force')) { console.error(`Ya existe ${privPath}. No se sobrescribe sin --force (perderías la capacidad de firmar con esa llave).`); process.exit(1); }

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
const pubClean = { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y };

fs.mkdirSync(path.dirname(privPath), { recursive: true, mode: 0o700 });
fs.writeFileSync(privPath, JSON.stringify(priv), { mode: 0o600 });

let keys = [];
if (add && fs.existsSync(OUT)) {
  const m = fs.readFileSync(OUT, 'utf8').match(/NS\.updateKeys = (\[[\s\S]*?\]);\n/);
  if (m) keys = JSON.parse(m[1]);
}
keys = keys.filter((k) => k.kid !== kid).concat([{ kid, jwk: pubClean }]);
fs.writeFileSync(OUT, `/*
 * Llaves PÚBLICAS con las que la extensión verifica la lista diaria (ECDSA P-256).
 * Generado por tools/gen-update-key.mjs. La llave privada NO está en el repositorio.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  NS.updateKeys = ${JSON.stringify(keys, null, 2)};
})(typeof globalThis !== 'undefined' ? globalThis : this);
`);
console.log(`Llave pública «${kid}» → ${path.relative(process.cwd(), OUT)}`);
console.log(`Llave PRIVADA → ${privPath} (modo 600). No la subas al repositorio.`);
console.log('Para el workflow:  gh secret set UPDATE_SIGNING_KEY < ' + privPath);
