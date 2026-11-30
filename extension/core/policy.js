/*
 * Política: valores por defecto ← ajustes locales (popup) ← política administrada (GPO/Intune).
 * Lo que fija el administrador en chrome.storage.managed gana siempre y la persona no lo puede cambiar.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  const DEFAULTS = {
    mode: 'enforce',               // enforce | monitor (modo sombra: mide, no detiene) | demo (nunca envía nada)
    thresholds: { block: 0.6, warn: 0.3 },
    sensitivity: { card: 1.0, clabe: 0.9, curp: 0.7, rfc: 0.6, password: 0.7, nss: 0.7, ine: 0.7 },
    types: { card: true, clabe: true, curp: true, rfc: true, password: true, nss: true, ine: true },
    allowDomains: [],
    blockDomains: [],
    myAllow: [],                   // listas personales (popup); el administrador puede apagarlas
    myBlock: [],
    allowPersonalLists: true,
    allowOverride: true,           // ¿se puede «Enviar de todos modos» en un bloqueo?
    hookNetwork: true,             // nivel 2: fetch, XHR, sendBeacon, form.submit(), WebSocket
    preWarn: true,                 // aviso antes de escribir en un campo sensible de un sitio riesgoso
    counters: true,                // contador local, solo totales
    showGreen: true,
    networkNet: true,              // red de seguridad en el service worker (webRequest): detecta lo que el hook no vio
    autoUpdate: true,              // descargar cada día la lista pública de amenazas (firmada); sin esto, solo rige la empaquetada
  };

  const ENUMS = { mode: ['enforce', 'monitor', 'demo'] };

  function clamp01(x, def) {
    const n = Number(x);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : def;
  }

  function sanitize(p) {
    const out = {};
    if (!p || typeof p !== 'object') return out;
    if (ENUMS.mode.indexOf(p.mode) !== -1) out.mode = p.mode;
    if (p.thresholds && typeof p.thresholds === 'object') {
      out.thresholds = {};
      if ('block' in p.thresholds) out.thresholds.block = clamp01(p.thresholds.block, DEFAULTS.thresholds.block);
      if ('warn' in p.thresholds) out.thresholds.warn = clamp01(p.thresholds.warn, DEFAULTS.thresholds.warn);
    }
    for (const k of ['sensitivity', 'types']) {
      if (p[k] && typeof p[k] === 'object') {
        out[k] = {};
        for (const t of Object.keys(DEFAULTS[k])) {
          if (t in p[k]) out[k][t] = k === 'types' ? !!p[k][t] : clamp01(p[k][t], DEFAULTS[k][t]);
        }
      }
    }
    for (const k of ['allowDomains', 'blockDomains', 'myAllow', 'myBlock']) {
      if (Array.isArray(p[k])) out[k] = p[k].filter((d) => typeof d === 'string' && d.length < 254).slice(0, 5000);
    }
    for (const k of ['allowOverride', 'hookNetwork', 'counters', 'showGreen', 'preWarn', 'allowPersonalLists', 'autoUpdate', 'networkNet']) if (typeof p[k] === 'boolean') out[k] = p[k];
    return out;
  }

  /** «https://www.Banorte.com/x» → «www.banorte.com». Devuelve '' si no parece dominio. */
  function cleanDomain(s) {
    let d = String(s || '').trim().toLowerCase();
    d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^\*\./, '').replace(/\.$/, '');
    return /^[a-z0-9¡-￿-]+(\.[a-z0-9¡-￿-]+)+$/.test(d) && d.length < 254 ? d : '';
  }

  function merge(local, managed) {
    const l = sanitize(local);
    const m = sanitize(managed);
    const res = JSON.parse(JSON.stringify(DEFAULTS));
    for (const src of [l, m]) {
      for (const [k, v] of Object.entries(src)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(res[k], v);
        else res[k] = v;
      }
    }
    if (res.thresholds.warn > res.thresholds.block) res.thresholds.warn = res.thresholds.block;
    // Las listas personales solo vienen de lo local; el administrador no las escribe, solo las apaga.
    res.myAllow = l.myAllow || [];
    res.myBlock = l.myBlock || [];
    if (!res.allowPersonalLists) { res.myAllow = []; res.myBlock = []; }
    res.managedKeys = Object.keys(m);
    return res;
  }

  NS.policy = { DEFAULTS, sanitize, merge, cleanDomain };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.policy;
})(typeof globalThis !== 'undefined' ? globalThis : this);
