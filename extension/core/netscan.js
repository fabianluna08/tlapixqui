/*
 * Lectura y escaneo del contenido de una petición de red (JSON, formularios, texto, URL).
 * Lo comparten el hook de la página (content/isolated.js) y la red de seguridad del service worker (background.js),
 * para que ambos reconozcan exactamente lo mismo. Funciones puras: no tocan el DOM ni la red.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  const D = NS.detectors;
  const N = NS.normalize;

  function flattenJSON(v, prefix, out) {
    if (out.length > 2000) return;
    if (v == null) return;
    if (typeof v === 'object') {
      if (Array.isArray(v)) v.forEach((x, i) => flattenJSON(x, prefix + '[' + i + ']', out));
      else for (const k of Object.keys(v)) flattenJSON(v[k], prefix ? prefix + '.' + k : k, out);
    } else out.push({ name: prefix, value: String(v) });
  }

  function fieldsFromText(text) {
    const t = text.trim();
    if (!t) return { fields: [], raw: '' };
    if ((t[0] === '{' || t[0] === '[')) {
      try { const out = []; flattenJSON(JSON.parse(t), '', out); return { fields: out, raw: '' }; } catch (_) { /* no es JSON */ }
    }
    if (/^[^=&\s]+=[^&]*(&[^=&\s]+=[^&]*)*$/.test(t) && t.length < 200000) {
      const out = [];
      for (const part of t.split('&')) {
        const i = part.indexOf('=');
        out.push({ name: N.safeDecodeURIComponent(part.slice(0, i)) || part.slice(0, i), value: N.safeDecodeURIComponent(part.slice(i + 1)) || part.slice(i + 1) });
      }
      return { fields: out, raw: '' };
    }
    return { fields: [{ name: 'cuerpo', value: t }], raw: t };
  }

  /** base: contra qué resolver una URL relativa (document.baseURI en la página; la propia URL en el service worker). */
  function fieldsFromUrl(u, base) {
    const out = [];
    try {
      const url = new URL(u, base);
      for (const [k, v] of url.searchParams) out.push({ name: k, value: v });
      if (url.hash.length > 1) out.push({ name: '#', value: N.safeDecodeURIComponent(url.hash.slice(1)) || url.hash.slice(1) });
      const path = N.safeDecodeURIComponent(url.pathname) || url.pathname;
      if (/\d{6}|[A-Z]{4}\d{6}/i.test(path)) out.push({ name: 'ruta', value: path.replace(/\//g, ' ') });
    } catch (_) { /* nada */ }
    return out;
  }

  /** req: { url, body: {type:'text', text} | {type:'form', entries:[[nombre, valor, tipo]]} } */
  function requestFields(req, base) {
    const fields = fieldsFromUrl(req.url, base);
    const b = req.body || {};
    if (b.type === 'text' && b.text) fields.push(...fieldsFromText(b.text).fields);
    else if (b.type === 'form' && b.entries) for (const [k, v, t] of b.entries) fields.push({ name: k, value: v, type: t === 'password' ? 'password' : undefined });
    return fields;
  }

  /**
   * Hallazgos de una petición. opts:
   *   base         para resolver la URL
   *   taints       contraseñas que la persona escribió en la página (solo las conoce el content script)
   *   typedCard    (valor) → ¿la persona tecleó esa tarjeta? (solo la conoce el content script)
   * Tarjeta en un envío de fondo: solo cuenta si la persona la escribió, si la llave o el texto hablan de tarjeta, o si
   * alguien la disfrazó (base64, URL, dígitos de ancho completo, espacios invisibles): un ID de telemetría no se esconde.
   */
  function scanRequest(req, opts) {
    opts = opts || {};
    const typedCard = opts.typedCard || (() => false);
    const fields = requestFields(req, opts.base);
    const b = req.body || {};
    const rawText = b.type === 'text' && b.text ? String(b.text) : '';
    const rawOf = new Map(fields.map((x) => [x.name, String(x.value == null ? '' : x.value)]));
    const disguised = (f) => f.via.length > 0 || f.fields.some((n) => /[０-９​-‍⁠﻿­]/.test(rawOf.get(n) || ''));
    return D.scanFields(fields, { taints: opts.taints || [] }).filter((f) => f.type !== 'card' || typedCard(f.value) || disguised(f) ||
      f.fields.some((n) => D.cardContext(n) || ((n === 'cuerpo' || n === 'ruta' || n === '#') && D.cardTextContext(rawText || req.url))) ||
      (!f.fields.length && D.cardTextContext(rawText)));
  }

  /**
   * Bloques que parecen cifrado u ofuscación: valores de 16+ caracteres en base64/base64url o hexadecimal, con al menos un
   * dígito (una palabra larga no lo es) y que no son un JWT ni un UUID (estructuras que se ven inocentes a simple vista).
   * Devuelve [{ name, bytes, kind }] con el tamaño que tendrían ya decodificados. NO intenta descifrar nada.
   * Por sí solo esto es MUY común (tokens, ids de sesión, CSRF): solo vale junto con el contexto que pone quien lo llama
   * (la página tiene un dato sensible escrito, y el destino es riesgoso).
   */
  const JWT = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const HEX = /^(?:[0-9a-fA-F]{2}){8,}$/;
  const B64 = /^[A-Za-z0-9+/_-]{16,}={0,2}$/;
  function opaqueCandidates(fields) {
    const out = [];
    for (const f of fields || []) {
      const v = f && f.value != null ? String(f.value).trim() : '';
      if (v.length < 16 || v.length > 8192) continue;
      if (JWT.test(v) || UUID.test(v) || !/[0-9]/.test(v) || /^[0-9]+$/.test(v)) continue;
      if (HEX.test(v)) { out.push({ name: f.name || '', bytes: v.length / 2, kind: 'hex' }); continue; }
      if (B64.test(v)) {
        const pad = v.endsWith('==') ? 2 : v.endsWith('=') ? 1 : 0;
        out.push({ name: f.name || '', bytes: Math.floor(((v.length - pad) * 3) / 4), kind: v.startsWith('U2FsdGVkX1') ? 'cryptojs' : 'base64' });
      }
    }
    return out;
  }

  NS.netscan = { flattenJSON, fieldsFromText, fieldsFromUrl, requestFields, scanRequest, opaqueCandidates };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.netscan;
})(typeof globalThis !== 'undefined' ? globalThis : this);
