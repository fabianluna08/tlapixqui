/*
 * Filtro de Bloom: 392 mil dominios de phishing en ~1 MB, sin red y sin backend.
 * Hash doble (Kirsch–Mitzenmacher) sobre FNV-1a de 32 bits con dos semillas.
 * Un «sí» es «probablemente está» (falso positivo configurable); un «no» es seguro.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  function fnv1a(str, seed) {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    // avalancha final (murmur3 fmix32) para repartir mejor los bits bajos
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  function create(n, p) {
    const m = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
    const k = Math.max(1, Math.round((m / n) * Math.LN2));
    return { m, k, bits: new Uint8Array(Math.ceil(m / 8)) };
  }

  function positions(f, s) {
    const h1 = fnv1a(s, 0x811c9dc5);
    const h2 = fnv1a(s, 0x01000193) | 1;
    const out = new Array(f.k);
    for (let i = 0; i < f.k; i++) out[i] = (h1 + Math.imul(i, h2)) >>> 0;
    return out.map((x) => x % f.m);
  }

  function add(f, s) {
    for (const p of positions(f, s)) f.bits[p >> 3] |= 1 << (p & 7);
  }

  function has(f, s) {
    for (const p of positions(f, s)) if (!(f.bits[p >> 3] & (1 << (p & 7)))) return false;
    return true;
  }

  function toBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  function fromBase64(b64) {
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function load(packed) {
    return { m: packed.m, k: packed.k, bits: fromBase64(packed.bits), n: packed.n, p: packed.p };
  }

  NS.bloom = { create, add, has, load, toBase64, fromBase64, fnv1a };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.bloom;
})(typeof globalThis !== 'undefined' ? globalThis : this);
