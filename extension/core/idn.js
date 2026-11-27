/*
 * Punycode (RFC 3492) y «esqueleto» anti-homógrafos.
 *
 * xn--bnorte-6ve.com se ve como «bаnorte.com» con una «а» cirílica. El esqueleto mapea
 * cada carácter parecido a su gemelo latino (а→a, о→o, 0→o, 3→e, rn→m…) para comparar
 * contra las marcas como lo haría un ojo humano.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  // ───────────── Punycode: solo decodificar, es lo único que necesitamos ─────────────
  const BASE = 36, TMIN = 1, TMAX = 26, SKEW = 38, DAMP = 700, INITIAL_BIAS = 72, INITIAL_N = 128;

  function adapt(delta, numPoints, firstTime) {
    let k = 0;
    delta = firstTime ? Math.floor(delta / DAMP) : delta >> 1;
    delta += Math.floor(delta / numPoints);
    for (; delta > ((BASE - TMIN) * TMAX) >> 1; k += BASE) delta = Math.floor(delta / (BASE - TMIN));
    return Math.floor(k + ((BASE - TMIN + 1) * delta) / (delta + SKEW));
  }

  function basicToDigit(cp) {
    if (cp - 48 < 10) return cp - 22;
    if (cp - 65 < 26) return cp - 65;
    if (cp - 97 < 26) return cp - 97;
    return BASE;
  }

  function decodeLabel(input) {
    const output = [];
    let i = 0, n = INITIAL_N, bias = INITIAL_BIAS;
    let basic = input.lastIndexOf('-');
    if (basic < 0) basic = 0;
    for (let j = 0; j < basic; ++j) {
      if (input.charCodeAt(j) >= 0x80) throw new RangeError('not-basic');
      output.push(input.charCodeAt(j));
    }
    for (let index = basic > 0 ? basic + 1 : 0; index < input.length;) {
      const oldi = i;
      for (let w = 1, k = BASE; ; k += BASE) {
        if (index >= input.length) throw new RangeError('invalid-input');
        const digit = basicToDigit(input.charCodeAt(index++));
        if (digit >= BASE) throw new RangeError('invalid-input');
        i += digit * w;
        const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
        if (digit < t) break;
        w *= BASE - t;
      }
      const out = output.length + 1;
      bias = adapt(i - oldi, out, oldi === 0);
      n += Math.floor(i / out);
      i %= out;
      output.splice(i++, 0, n);
    }
    return String.fromCodePoint.apply(null, output);
  }

  function toUnicode(hostname) {
    return String(hostname || '').split('.').map((l) => {
      if (!/^xn--/i.test(l)) return l;
      try { return decodeLabel(l.slice(4).toLowerCase()); } catch (_) { return l; }
    }).join('.');
  }

  // ───────────── Confusables (subconjunto útil de Unicode TR39) ─────────────
  const CONFUSABLE = {
    // cirílico
    'а': 'a', 'в': 'b', 'с': 'c', 'ԁ': 'd', 'е': 'e', 'ё': 'e', 'һ': 'h', 'і': 'i', 'ї': 'i', 'ј': 'j',
    'к': 'k', 'ӏ': 'l', 'м': 'm', 'п': 'n', 'о': 'o', 'р': 'p', 'ԛ': 'q', 'г': 'r', 'ѕ': 's', 'т': 't',
    'ц': 'u', 'ѵ': 'v', 'ԝ': 'w', 'х': 'x', 'у': 'y', 'з': '3', 'ь': 'b', 'ы': 'bl', 'ң': 'h', 'ҝ': 'k',
    // griego
    'α': 'a', 'β': 'b', 'ϲ': 'c', 'δ': 'd', 'ε': 'e', 'η': 'n', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o',
    'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'γ': 'y', 'ω': 'w', 'μ': 'u',
    // latín extendido que el NFD no separa
    'ı': 'i', 'ł': 'l', 'ø': 'o', 'đ': 'd', 'ħ': 'h', 'ŀ': 'l', 'ɡ': 'g', 'ɑ': 'a', 'ʟ': 'l', 'ɩ': 'i',
    'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ƅ': 'b', 'ɴ': 'n', 'ʀ': 'r', 'ꜱ': 's', 'ᴠ': 'v', 'ᴡ': 'w',
    // «leet» y dígitos que pasan por letras
    '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's',
  };

  function skeleton(s) {
    let out = '';
    const decomposed = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    for (const ch of decomposed) out += CONFUSABLE[ch] !== undefined ? CONFUSABLE[ch] : ch;
    // secuencias que el ojo funde
    return out.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/[-_.]/g, '');
  }

  /** Alfabetos presentes en una etiqueta: { latin, cyrillic, greek, other } */
  function scripts(label) {
    const s = { latin: false, cyrillic: false, greek: false, other: false };
    for (const ch of label) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) { if (/[a-z]/i.test(ch)) s.latin = true; continue; }
      if ((cp >= 0x00C0 && cp <= 0x024F) || (cp >= 0x1E00 && cp <= 0x1EFF)) s.latin = true;
      else if (cp >= 0x0400 && cp <= 0x052F) s.cyrillic = true;
      else if (cp >= 0x0370 && cp <= 0x03FF) s.greek = true;
      else s.other = true;
    }
    return s;
  }

  NS.idn = { toUnicode, decodeLabel, skeleton, scripts, CONFUSABLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.idn;
})(typeof globalThis !== 'undefined' ? globalThis : this);
