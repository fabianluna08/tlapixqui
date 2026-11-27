/*
 * ¿Parece generado por algoritmo (DGA)?
 *
 * La entropía de Shannon sola engaña: una etiqueta de 10 letras no puede pasar de log2(10)=3.3
 * bits, y un dominio legítimo largo («wirelessaccountmanagement») llega a 3.7. Por eso:
 *   1. solo se aplica a etiquetas de 10+ caracteres,
 *   2. se combina con un modelo de bigramas entrenado con dominios legítimos: «¿estas letras
 *      forman sílabas?». Las cadenas aleatorias usan pares que casi nunca aparecen (qx, 7v, kz),
 *   3. y con dígitos/consonantes seguidas para explicar la decisión en una frase.
 * Umbrales calibrados con 337 mil dominios DGA de 25 familias y 337 mil legítimos
 * (tools/calibrate-dga.cjs). Nunca se aplica a dominios de la lista de confianza.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  const ALPHA = '^$abcdefghijklmnopqrstuvwxyz0123456789';
  const IDX = {};
  for (let i = 0; i < ALPHA.length; i++) IDX[ALPHA[i]] = i;

  let MODEL = null;
  function model() {
    if (MODEL) return MODEL;
    const m = NS.data.dgaModel;
    if (!m) return null;
    MODEL = { logp: m.logp, n: ALPHA.length, t: m.thresholds };
    return MODEL;
  }

  function entropy(s) {
    const c = {};
    for (const ch of s) c[ch] = (c[ch] || 0) + 1;
    let h = 0;
    for (const k in c) { const p = c[k] / s.length; h -= p * Math.log2(p); }
    return h;
  }

  function features(label) {
    const s = String(label || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const len = s.length;
    const digits = (s.match(/[0-9]/g) || []).length;
    let run = 0, maxRun = 0, switches = 0;
    for (let i = 0; i < len; i++) {
      if (/[bcdfghjklmnpqrstvwxz]/.test(s[i])) { run++; if (run > maxRun) maxRun = run; } else run = 0;
      if (i && /[0-9]/.test(s[i]) !== /[0-9]/.test(s[i - 1])) switches++;
    }
    const f = { s, len, entropy: entropy(s), digitRatio: len ? digits / len : 0, maxConsonantRun: maxRun, switches, avgLogP: null, rarePairs: 0, pairs: 0 };
    const M = model();
    if (M && len) {
      const seq = '^' + s + '$';
      let sum = 0;
      for (let i = 1; i < seq.length; i++) {
        const lp = M.logp[IDX[seq[i - 1]] * M.n + IDX[seq[i]]];
        sum += lp;
        f.pairs++;
        if (lp < M.t.rarePair) f.rarePairs++;
      }
      f.avgLogP = sum / f.pairs;
    }
    return f;
  }

  /** { dga: boolean, f: rasgos, reason: frase para el aviso } */
  function classify(label) {
    if (/^xn--/i.test(String(label || ''))) return { dga: false, f: features(''), skipped: 'punycode' };
    const f = features(label);
    const M = model();
    const t = (M && M.t) || { minLen: 10, maxAvgLogP: -3.2, entropyHigh: 3.8, digitHigh: 0.25, rarePair: -6 };
    if (f.len < t.minLen) return { dga: false, f };
    const byModel = f.avgLogP !== null && f.avgLogP <= t.maxAvgLogP;
    const byMix = f.entropy >= t.entropyHigh && f.digitRatio >= t.digitHigh && f.switches >= 3;
    if (!byModel && !byMix) return { dga: false, f };
    const bits = f.entropy.toFixed(1);
    let reason = `«${f.s}» parece generado por algoritmo: ${bits} bits de entropía`;
    if (f.pairs && f.rarePairs) reason += ` y ${f.rarePairs} de ${f.pairs} pares de caracteres que casi nunca aparecen en dominios reales`;
    else if (f.digitRatio >= 0.2) reason += ` y ${Math.round(f.digitRatio * 100)}% de dígitos`;
    return { dga: true, f, reason, byModel, byMix };
  }

  NS.dga = { features, classify, entropy, ALPHA, _reset: () => { MODEL = null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.dga;
})(typeof globalThis !== 'undefined' ? globalThis : this);
