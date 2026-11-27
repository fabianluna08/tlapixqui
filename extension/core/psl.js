/*
 * Dominio registrable (eTLD+1) con la Public Suffix List, incluida la sección privada
 * (github.io, netlify.app, web.app…), que es la que separa a cada usuario de un hosting.
 *
 *   www.banorte.com            → banorte.com
 *   pagos.sat.gob.mx           → sat.gob.mx
 *   banorte-seguro.netlify.app → banorte-seguro.netlify.app
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  let RULES = null;

  function load() {
    if (RULES) return RULES;
    const raw = (NS.data.psl || '').split(',');
    RULES = { normal: new Set(), wild: new Set(), except: new Set() };
    for (const r of raw) {
      if (!r) continue;
      if (r[0] === '!') RULES.except.add(r.slice(1));
      else if (r.startsWith('*.')) RULES.wild.add(r.slice(2));
      else RULES.normal.add(r);
    }
    return RULES;
  }

  function isIPv4(h) {
    return /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(h) && h.split('.').every((o) => +o <= 255);
  }
  function isIP(h) {
    return isIPv4(h) || h.indexOf(':') !== -1 || /^\[.*\]$/.test(h);
  }

  /** Devuelve { suffix, registrable, labels } para un hostname ya en ASCII (punycode). */
  function parse(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
    if (!host) return { host, suffix: '', registrable: null, ip: false };
    if (isIP(host)) return { host, suffix: '', registrable: host, ip: true };
    const R = load();
    const labels = host.split('.');
    let suffixLen = 1; // regla por defecto «*»
    for (let i = 0; i < labels.length; i++) {
      const cand = labels.slice(i).join('.');
      const n = labels.length - i;
      if (R.except.has(cand)) { suffixLen = n - 1; break; }
      if (R.normal.has(cand) && n > suffixLen) suffixLen = n;
      const parent = labels.slice(i + 1).join('.');
      if (i + 1 < labels.length && R.wild.has(parent) && n > suffixLen) suffixLen = n;
    }
    const suffix = labels.slice(labels.length - suffixLen).join('.');
    const registrable = labels.length > suffixLen ? labels.slice(labels.length - suffixLen - 1).join('.') : null;
    return { host, suffix, registrable, ip: false, labels };
  }

  function registrable(hostname) {
    return parse(hostname).registrable;
  }

  NS.psl = { parse, registrable, isIP, isIPv4, _reset: () => { RULES = null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.psl;
})(typeof globalThis !== 'undefined' ? globalThis : this);
