/*
 * Normalización: deshacer los trucos baratos antes de detectar.
 *
 *  - «4242-4242 4242.4242»          → separadores fuera
 *  - «４２４２…» (dígitos de ancho completo) → NFKC
 *  - «4242​4242…» (caracteres invisibles) → fuera
 *  - %34%32%34%32… (URL-encoding)    → decodeURIComponent
 *  - NDI0MjQyNDI0MjQyNDI0Mg== (base64) → atob, hasta 2 capas
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  // Caracteres de ancho cero, marcas de dirección y BOM: no se ven pero rompen regex.
  const INVISIBLE = /[­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ]/g;
  // Separadores que la gente (o el kit) mete entre dígitos.
  const DIGIT_SEPARATORS = /[\s  -   　\-‐-―−.·_/\\]/g;

  function fold(s) {
    if (typeof s !== 'string') s = s == null ? '' : String(s);
    let out = s;
    try { out = out.normalize('NFKC'); } catch (_) { /* motores viejos */ }
    return out.replace(INVISIBLE, '');
  }

  /** Quita separadores; útil para números de tarjeta y CLABE escritos «bonitos». */
  function compact(s) {
    return fold(s).replace(DIGIT_SEPARATORS, '');
  }

  function upperCompact(s) {
    return compact(s).toUpperCase();
  }

  function isAllDigits(s) {
    return s.length > 0 && /^[0-9]+$/.test(s);
  }

  function safeDecodeURIComponent(s) {
    try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (_) { return null; }
  }

  const atobImpl = typeof root.atob === 'function'
    ? (b) => root.atob(b)
    : (b) => Buffer.from(b, 'base64').toString('binary');

  function tryBase64(token) {
    let t = token.replace(/-/g, '+').replace(/_/g, '/');
    if (t.length % 4 === 1) return null;
    while (t.length % 4) t += '=';
    try {
      const bin = atobImpl(t);
      // Solo nos interesa si el resultado es texto imprimible.
      let printable = 0;
      for (let i = 0; i < bin.length; i++) {
        const c = bin.charCodeAt(i);
        if ((c >= 32 && c < 127) || c === 9 || c === 10 || c === 13) printable++;
      }
      if (bin.length === 0 || printable / bin.length < 0.9) return null;
      return bin;
    } catch (_) {
      return null;
    }
  }

  const B64_TOKEN = /[A-Za-z0-9+/_-]{16,}={0,2}/g;

  /**
   * Devuelve las «capas» de un texto: el original y lo que sale de decodificarlo
   * (URL-encoding y base64), hasta `depth` niveles. Cada capa se escanea aparte.
   */
  function decodeLayers(s, depth) {
    if (depth == null) depth = 2;
    const seen = new Set();
    const layers = [];
    const queue = [{ text: fold(s), via: [] }];
    while (queue.length) {
      const { text, via } = queue.shift();
      if (!text || seen.has(text) || layers.length > 24) continue;
      seen.add(text);
      layers.push({ text, via });
      if (via.length >= depth) continue;
      if (/%[0-9A-Fa-f]{2}/.test(text)) {
        const d = safeDecodeURIComponent(text);
        if (d && d !== text) queue.push({ text: fold(d), via: via.concat('url') });
      }
      const tokens = text.match(B64_TOKEN);
      if (tokens) {
        for (const tok of tokens.slice(0, 16)) {
          if (/^[0-9]+$/.test(tok)) continue; // un número largo no es base64
          const d = tryBase64(tok);
          if (d && d !== tok) queue.push({ text: fold(d), via: via.concat('base64') });
        }
      }
    }
    return layers;
  }

  /** Enmascara dejando solo los últimos 4 caracteres visibles. */
  function mask(value) {
    const v = String(value || '');
    return '····' + v.slice(-4);
  }

  NS.normalize = { fold, compact, upperCompact, isAllDigits, decodeLayers, tryBase64, mask, safeDecodeURIComponent };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.normalize;
})(typeof globalThis !== 'undefined' ? globalThis : this);
