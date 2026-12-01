/*
 * Detectores de datos sensibles mexicanos.
 *
 * Regla de oro: el regex solo propone candidatos; la matemática decide.
 *   Tarjeta → Luhn + prefijo de marca (Visa, Mastercard, Amex)
 *   CLABE   → dígito de control con pesos 3-7-1 + clave de banco del catálogo de Banxico
 *   CURP    → formato oficial + fecha real + entidad válida + dígito verificador (mód 10)
 *   RFC     → formato + fecha real + dígito verificador (mód 11)
 *   NSS     → 11 dígitos + Luhn (dígito verificador del IMSS) + contexto («NSS», «seguro social», «IMSS»)
 *   INE     → clave de elector: 6 letras + fecha real + entidad 01-32 + sexo H/M + 3 dígitos
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  const N = NS.normalize;

  const LABELS = { card: 'Tarjeta', clabe: 'CLABE', curp: 'CURP', rfc: 'RFC', password: 'Contraseña', nss: 'NSS', ine: 'Clave de elector', stream: 'Texto tecla por tecla', cifrado: 'Contenido cifrado por la página' };
  const SENSITIVITY = { card: 1.0, clabe: 0.9, curp: 0.7, rfc: 0.6, password: 0.7, nss: 0.7, ine: 0.7, stream: 0.7, cifrado: 0.7 };
  const COMPLIANCE = { card: 'PCI DSS', clabe: 'LFPDPPP', curp: 'LFPDPPP', rfc: 'LFPDPPP', password: 'LFPDPPP', nss: 'LFPDPPP', ine: 'LFPDPPP' };

  // ───────────────────────── Tarjeta ─────────────────────────
  function luhn(d) {
    let sum = 0;
    let dbl = false;
    for (let i = d.length - 1; i >= 0; i--) {
      let n = d.charCodeAt(i) - 48;
      if (n < 0 || n > 9) return false;
      if (dbl) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
      dbl = !dbl;
    }
    return sum % 10 === 0;
  }

  function cardBrand(d) {
    const len = d.length;
    if (d[0] === '4' && (len === 13 || len === 16 || len === 19)) return 'Visa';
    const p2 = +d.slice(0, 2);
    const p4 = +d.slice(0, 4);
    if (len === 16 && ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720))) return 'Mastercard';
    if (len === 15 && (p2 === 34 || p2 === 37)) return 'Amex';
    return null;
  }

  function checkCard(d) {
    if (!/^\d{13,19}$/.test(d)) return null;
    if (/^(\d)\1+$/.test(d)) return null; // 0000… pasa Luhn pero no es tarjeta
    const brand = cardBrand(d);
    if (!brand || !luhn(d)) return null;
    return { type: 'card', value: d, detail: brand };
  }

  // ───────────────────────── CLABE ─────────────────────────
  const CLABE_W = [3, 7, 1];
  function clabeCheckDigit(d17) {
    let s = 0;
    for (let i = 0; i < 17; i++) s += ((d17.charCodeAt(i) - 48) * CLABE_W[i % 3]) % 10;
    return (10 - (s % 10)) % 10;
  }

  function checkClabe(d) {
    if (!/^\d{18}$/.test(d)) return null;
    if (clabeCheckDigit(d) !== d.charCodeAt(17) - 48) return null;
    const bank = (NS.data.clabeBanks || {})[d.slice(0, 3)];
    if (!bank) return null; // dígito válido pero banco inexistente: 1 de cada 10 números al azar pasaría
    return { type: 'clabe', value: d, detail: 'CLABE de ' + bank, bank };
  }

  // ───────────────────────── Fechas ─────────────────────────
  function validDate(yyyy, mm, dd) {
    if (mm < 1 || mm > 12 || dd < 1) return false;
    const dim = [31, (yyyy % 4 === 0 && (yyyy % 100 !== 0 || yyyy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return dd <= dim[mm - 1];
  }

  // ───────────────────────── CURP ─────────────────────────
  const CURP_RE = /^([A-Z][AEIOUX][A-Z]{2})(\d{2})(\d{2})(\d{2})([HMX])(AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)([B-DF-HJ-NP-TV-Z]{3})([A-Z0-9])(\d)$/;
  const CURP_DICT = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

  function curpCheckDigit(c17) {
    let s = 0;
    for (let i = 0; i < 17; i++) s += CURP_DICT.indexOf(c17[i]) * (18 - i);
    return (10 - (s % 10)) % 10;
  }

  function checkCurp(c, opts) {
    const m = CURP_RE.exec(c);
    if (!m) return null;
    const yy = +m[2], mm = +m[3], dd = +m[4];
    const century = /\d/.test(m[8]) ? 1900 : 2000; // diferenciador: dígito <2000, letra ≥2000
    if (!validDate(century + yy, mm, dd)) return null;
    if (!(opts && opts.formatOnly) && curpCheckDigit(c.slice(0, 17)) !== +m[9]) return null;
    return { type: 'curp', value: c, detail: 'CURP' };
  }

  // ───────────────────────── RFC ─────────────────────────
  const RFC_RE = /^([A-ZÑ&]{3,4})(\d{2})(\d{2})(\d{2})([A-Z0-9]{2})([0-9A])$/;
  const RFC_DICT = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ';

  function rfcCheckDigit(rfc) {
    const base = (rfc.length === 12 ? ' ' + rfc : rfc).slice(0, 12); // moral → se rellena con espacio
    let s = 0;
    for (let i = 0; i < 12; i++) s += RFC_DICT.indexOf(base[i]) * (13 - i);
    const r = s % 11;
    if (r === 0) return '0';
    return 11 - r === 10 ? 'A' : String(11 - r);
  }

  function checkRfc(r, opts) {
    if (r.length !== 12 && r.length !== 13) return null;
    const m = RFC_RE.exec(r);
    if (!m) return null;
    if (m[1].length !== r.length - 9) return null;
    const yy = +m[2], mm = +m[3], dd = +m[4];
    if (!validDate(2000 + yy, mm, dd) && !validDate(1900 + yy, mm, dd)) return null;
    if (!(opts && opts.formatOnly) && rfcCheckDigit(r) !== m[6]) return null;
    return { type: 'rfc', value: r, detail: r.length === 12 ? 'RFC de persona moral' : 'RFC de persona física' };
  }

  // ───────────────────────── NSS (IMSS) ─────────────────────────
  // 11 dígitos: subdelegación (2) + año de alta (2) + año de nacimiento (2) + consecutivo (4) + DV (Luhn).
  // Luhn deja pasar 1 de cada 10 números al azar, así que solo cuenta con contexto: el nombre del
  // campo o una palabra cercana en el texto («NSS», «seguro social», «IMSS»).
  const NSS_CONTEXT = /(^|[^a-z])(nss|imss)([^a-z]|$)|seguro[\s_.-]*social|afiliaci[oó]n/i;

  function checkNss(d) {
    if (!/^\d{11}$/.test(d)) return null;
    if (/^(\d)\1+$/.test(d)) return null;
    if (!luhn(d)) return null;
    return { type: 'nss', value: d, detail: 'Número de Seguridad Social (IMSS)' };
  }

  // ───────────────────────── Clave de elector (INE) ─────────────────────────
  const INE_RE = /^([A-Z]{6})(\d{2})(\d{2})(\d{2})(0[1-9]|[12]\d|3[0-2])([HM])(\d{3})$/;

  function checkIne(c) {
    const m = INE_RE.exec(c);
    if (!m) return null;
    const yy = +m[2], mm = +m[3], dd = +m[4];
    if (!validDate(1900 + yy, mm, dd) && !validDate(2000 + yy, mm, dd)) return null;
    return { type: 'ine', value: c, detail: 'Clave de elector (INE)' };
  }

  // ───────────────────────── Texto libre ─────────────────────────
  const CURP_SCAN = /(?<![A-Z0-9Ñ])[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d(?![A-Z0-9Ñ])/g;
  const RFC_SCAN = /(?<![A-Z0-9Ñ&])[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{2}[0-9A](?![A-Z0-9Ñ&])/g;
  const INE_SCAN = /(?<![A-Z0-9Ñ])[A-Z]{6}\d{8}[HM]\d{3}(?![A-Z0-9Ñ])/g;
  const NSS_SCAN = /(nss|imss|seguro\s*social|afiliaci[oó]n)[^0-9]{0,30}((?:\d[\s.-]?){10}\d)(?!\d)/gi;

  /**
   * Dado un arreglo de partes de dígitos contiguas, elige combinaciones válidas que no se
   * traslapen. Para cada inicio prefiere 16 dígitos, luego 15, luego la más larga.
   */
  function pickFromParts(parts, validate, maxPart) {
    const found = [];
    let i = 0;
    while (i < parts.length) {
      const options = [];
      let acc = '';
      for (let j = i; j < parts.length; j++) {
        if (maxPart && parts[j].length > maxPart.card && parts[j].length > maxPart.clabe) break;
        acc += parts[j];
        if (acc.length > 19) break;
        if (acc.length >= 13) {
          const f = validate(acc, parts.slice(i, j + 1));
          if (f) options.push({ f, j });
        }
      }
      if (options.length) {
        const rank = (o) => (o.f.value.length === 16 ? 3 : o.f.value.length === 15 ? 2 : o.f.value.length === 18 ? 1.5 : 1) + o.f.value.length / 100;
        options.sort((a, b) => rank(b) - rank(a));
        found.push({ f: options[0].f, from: i, to: options[0].j });
        i = options[0].j + 1;
      } else {
        i++;
      }
    }
    return found;
  }

  function validateDigits(acc, parts) {
    const shortParts = !parts || parts.every((p) => p.length <= 6);
    return (shortParts && checkCard(acc)) || (acc.length === 18 ? checkClabe(acc) : null);
  }

  /** Cadenas de grupos de dígitos separados por a lo más 2 separadores ligeros. */
  function digitChains(text) {
    const chains = [];
    let chain = [];
    let prevEnd = -1;
    const re = /\d+/g;
    let m;
    while ((m = re.exec(text))) {
      if (chain.length) {
        const gap = text.slice(prevEnd, m.index);
        if (!(gap.length <= 2 && /^[\s\u00A0\-.]+$/.test(gap))) { chains.push(chain); chain = []; }
      }
      chain.push(m[0]);
      prevEnd = m.index + m[0].length;
    }
    if (chain.length) chains.push(chain);
    return chains;
  }

  function scanPlain(text, push, via, opts) {
    for (const chain of digitChains(text)) {
      if (chain.length === 1) {
        const d = chain[0];
        const f = d.length >= 13 && d.length <= 19 ? (checkCard(d) || (d.length === 18 ? checkClabe(d) : null)) : null;
        if (f) push(f, via);
        continue;
      }
      for (const hit of pickFromParts(chain, (acc) => checkCard(acc) || (acc.length === 18 ? checkClabe(acc) : null))) push(hit.f, via);
    }
    const up = text.toUpperCase();
    for (const m of up.match(CURP_SCAN) || []) {
      const f = checkCurp(m, opts);
      if (f) push(f, via);
    }
    for (const m of up.match(RFC_SCAN) || []) {
      const f = checkRfc(m, opts);
      if (f) push(f, via);
    }
    for (const m of up.match(INE_SCAN) || []) {
      const f = checkIne(m);
      if (f) push(f, via);
    }
    NSS_SCAN.lastIndex = 0;
    let nm;
    while ((nm = NSS_SCAN.exec(text))) {
      const f = checkNss(nm[2].replace(/\D/g, ''));
      if (f) push(f, via);
    }
    if (opts && opts.taints) {
      for (const t of opts.taints) {
        if (t.value && t.value.length >= 6 && text.indexOf(t.value) !== -1) {
          push({ type: t.type, value: t.value, detail: t.detail || LABELS[t.type] }, via.concat('rastreo'));
        }
      }
    }
  }

  function makeCollector() {
    const map = new Map();
    function push(f, via, field) {
      const key = f.type + ':' + f.value;
      let cur = map.get(key);
      if (!cur) {
        cur = Object.assign({}, f, {
          label: LABELS[f.type],
          masked: N.mask(f.value),
          via: [],
          fields: [],
        });
        map.set(key, cur);
      }
      for (const v of via || []) if (cur.via.indexOf(v) === -1) cur.via.push(v);
      if (field && cur.fields.indexOf(field) === -1 && cur.fields.length < 4) cur.fields.push(field);
    }
    return { push, list: () => Array.from(map.values()) };
  }

  /** Escanea un texto libre (cuerpo de fetch, textarea, JSON…), con capas decodificadas. */
  function scanText(text, opts) {
    const col = makeCollector();
    for (const layer of N.decodeLayers(text, 2)) {
      scanPlain(layer.text, (f, via) => col.push(f, via), layer.via, opts);
    }
    return col.list();
  }

  function checkValue(raw) {
    const c = N.compact(raw);
    if (N.isAllDigits(c)) {
      if (c.length >= 13 && c.length <= 19) {
        return checkCard(c) || (c.length === 18 ? checkClabe(c) : null);
      }
      return null;
    }
    const u = c.toUpperCase();
    if (u.length === 18) return checkCurp(u) || checkIne(u);
    if (u.length === 12 || u.length === 13) return checkRfc(u);
    return null;
  }

  /** ¿El nombre/etiqueta del campo dice que es un NSS? */
  function nssContext(name) {
    // camelCase → palabras: «userNss» → «user Nss», «numeroSeguroSocial» → «numero Seguro Social»
    return !!name && NSS_CONTEXT.test(String(name).replace(/([a-z])([A-Z])/g, '$1 $2'));
  }

  /**
   * ¿El nombre de un campo de red dice que es una tarjeta? («cc», «cardNumber», «numero_tarjeta», «pan»…)
   * En envíos de fondo (fetch, XHR, WebSocket…) un número que pasa Luhn y nadie escribió suele ser un ID
   * (de dispositivo, de video…): solo cuenta como tarjeta si la persona la tecleó o si la llave lo dice.
   */
  const CARD_WORDS = new Set(['cc', 'ccn', 'ccnum', 'card', 'cards', 'cardnumber', 'cardno', 'creditcard', 'credit', 'debit',
    'tarjeta', 'tarjetas', 'numtarjeta', 'pan', 'visa', 'mastercard', 'amex', 'tdc', 'tdd']);
  function cardContext(name) {
    if (!name) return false;
    const words = String(name).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/);
    return words.some((w) => CARD_WORDS.has(w) || CARD_WORDS.has(w.replace(/\d+$/, '')));
  }
  const CARD_TEXT = /\b(tarjeta|card|cc|cvv|cvc|visa|mastercard|amex|cr[eé]dito|d[eé]bito|vencimiento|expir)/i;
  function cardTextContext(text) { return CARD_TEXT.test(String(text || '')); }

  /**
   * Escanea campos de un formulario (o de un cuerpo ya separado en pares nombre/valor).
   * fields: [{ name, value, type, hidden }] en el orden del DOM.
   */
  function scanFields(fields, opts) {
    opts = opts || {};
    const col = makeCollector();
    const digitRun = [];

    const flushRun = () => {
      // Campos divididos: 4 cajas de 4 dígitos, o CLABE en 3+3+11+1.
      if (digitRun.length >= 2) {
        const parts = digitRun.map((r) => r.digits);
        for (const hit of pickFromParts(parts, validateDigits)) {
          if (hit.to === hit.from) continue; // un solo campo ya se revisó directo
          const names = digitRun.slice(hit.from, hit.to + 1).map((r) => r.name).join('+');
          col.push(hit.f, ['campos divididos'], names);
        }
      }
      digitRun.length = 0;
    };

    for (const fld of fields) {
      const raw = fld && fld.value != null ? String(fld.value) : '';
      const name = (fld && fld.name) || '';
      if (!raw) continue;
      const via = fld.hidden ? ['campo oculto'] : [];

      if (fld.type === 'password') {
        if (opts.passwords !== false) col.push({ type: 'password', value: raw, detail: 'Contraseña' }, via, name);
        flushRun();
        continue;
      }

      let direct = checkValue(raw);
      if (!direct && nssContext(name)) direct = checkNss(N.compact(raw));
      if (direct) col.push(direct, via, name);
      else if (raw.length > 12) {
        for (const f of scanText(raw, opts)) col.push(f, via.concat(f.via), name);
      } else if (opts.taints) {
        for (const f of scanText(raw, { taints: opts.taints })) col.push(f, via.concat(f.via), name);
      }

      const c = N.compact(raw);
      if (N.isAllDigits(c) && c.length <= 11) digitRun.push({ digits: c, name });
      else flushRun();
    }
    flushRun();
    return col.list();
  }

  NS.detectors = {
    LABELS, SENSITIVITY, COMPLIANCE,
    luhn, cardBrand, checkCard, clabeCheckDigit, checkClabe,
    curpCheckDigit, checkCurp, rfcCheckDigit, checkRfc, checkNss, checkIne, nssContext, cardContext, cardTextContext,
    checkValue, scanText, scanFields, digitChains, pickFromParts,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.detectors;
})(typeof globalThis !== 'undefined' ? globalThis : this);
