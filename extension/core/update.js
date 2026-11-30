/*
 * Actualización firmada de las listas (amenazas + populares).
 *
 * Lo único que viaja es DATO, nunca código: un sobre JSON con la lista y una firma ECDSA P-256 / SHA-256.
 * La extensión solo acepta un paquete si:
 *   1. la firma verifica con una de las llaves públicas que trae empaquetadas (NS.updateKeys),
 *   2. es estrictamente más nuevo que lo que ya tiene (no se puede regresar a una lista vieja firmada),
 *   3. no está fechado en el futuro, y
 *   4. cumple el formato (tamaños, tipos, base64) y no es una lista sospechosamente más chica que la actual.
 * Cualquier fallo deja intacta la lista que ya estaba: la actualización nunca empeora nada.
 *
 * Sobre: { v:1, kid:'k1', payload:'<JSON como texto>', sig:'<base64 ECDSA IEEE-P1363>' }
 * La firma cubre los bytes UTF-8 de `payload` tal cual, así no hace falta canonizar nada.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  const LIMITS = {
    envelopeBytes: 8 * 1024 * 1024,
    feedMinFraction: 0.5,      // una lista nueva con menos de la mitad de la actual se rechaza (falla del origen)
    futureSkewMs: 24 * 3600 * 1000,
    popular: { min: 1000, max: 50000 },
    feed: { n: [1000, 5000000], m: [8000, 200000000], k: [1, 30], p: [1e-9, 0.1] },
  };

  const b64 = (s) => {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const isB64 = (s) => typeof s === 'string' && s.length > 0 && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
  const str = (v, max) => (typeof v === 'string' && v.length <= max ? v : null);

  class UpdateError extends Error {
    constructor(code, msg) { super(msg || code); this.code = code; }
  }

  /** Valida el payload. Devuelve el payload limpio (solo campos conocidos) o lanza UpdateError('formato'). */
  function validatePayload(p, current) {
    const bad = (why) => { throw new UpdateError('formato', why); };
    if (!p || typeof p !== 'object' || p.v !== 1) bad('versión de formato desconocida');
    const builtAt = Date.parse(p.builtAt);
    if (!Number.isFinite(builtAt) || typeof p.builtAt !== 'string' || p.builtAt.length > 40) bad('fecha de construcción inválida');

    const f = p.threatFeed;
    if (!f || typeof f !== 'object') bad('falta la lista de amenazas');
    const L = LIMITS.feed;
    const inRange = (x, [lo, hi]) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
    if (!Number.isInteger(f.m) || !inRange(f.m, L.m) || !Number.isInteger(f.k) || !inRange(f.k, L.k) ||
        !Number.isInteger(f.n) || !inRange(f.n, L.n) || !inRange(f.p, L.p)) bad('parámetros del filtro fuera de rango');
    if (!isB64(f.bits)) bad('el filtro no es base64');
    const bytes = Math.floor(f.bits.length / 4) * 3 - (f.bits.endsWith('==') ? 2 : f.bits.endsWith('=') ? 1 : 0);
    if (bytes !== Math.ceil(f.m / 8)) bad('el tamaño del filtro no coincide con sus parámetros');
    if (current && current.n && f.n < current.n * LIMITS.feedMinFraction) bad('la lista nueva es sospechosamente más chica que la actual');

    const pop = p.popular;
    if (!pop || typeof pop.list !== 'string') bad('falta la lista de populares');
    const names = pop.list.split(',');
    if (names.length < LIMITS.popular.min || names.length > LIMITS.popular.max) bad('cantidad de populares fuera de rango');
    for (const d of names) if (!/^[a-z0-9][a-z0-9.-]{0,252}$/.test(d)) bad('un dominio popular no tiene forma de dominio');

    return {
      v: 1,
      builtAt: p.builtAt,
      threatFeed: {
        source: str(f.source, 120) || 'Phishing.Database', license: str(f.license, 40) || 'MIT',
        date: str(f.date, 40) || p.builtAt, n: f.n, p: f.p, m: f.m, k: f.k, bits: f.bits,
      },
      popular: { source: str(pop.source, 120) || 'Tranco', date: str(pop.date, 40) || p.builtAt, list: pop.list },
    };
  }

  /**
   * Verifica un sobre (texto JSON). Opciones:
   *   keys: [{kid, jwk}]        llaves aceptadas (por defecto NS.updateKeys)
   *   minBuiltAt: ISO|null      el paquete debe ser estrictamente más nuevo que esto
   *   now: ms                   reloj (para pruebas)
   *   current: {n}              lista actual, para el tope de «sospechosamente más chica»
   * Devuelve { payload, kid }. Lanza UpdateError con code: tamaño | sobre | llave | firma | rollback | futuro | formato.
   */
  async function verifyEnvelope(text, opts) {
    opts = opts || {};
    const subtle = (root.crypto && root.crypto.subtle) || null;
    if (!subtle) throw new UpdateError('sobre', 'este entorno no tiene WebCrypto');
    if (typeof text !== 'string' || text.length > LIMITS.envelopeBytes) throw new UpdateError('tamaño', 'sobre demasiado grande');
    let env;
    try { env = JSON.parse(text); } catch (_) { throw new UpdateError('sobre', 'no es JSON'); }
    if (!env || env.v !== 1 || typeof env.payload !== 'string' || typeof env.sig !== 'string' || typeof env.kid !== 'string') throw new UpdateError('sobre', 'sobre mal formado');
    if (!isB64(env.sig) || env.sig.length > 200) throw new UpdateError('firma', 'firma mal formada');

    const keys = opts.keys || NS.updateKeys || [];
    const key = keys.find((k) => k.kid === env.kid);
    if (!key) throw new UpdateError('llave', 'llave desconocida: ' + env.kid.slice(0, 20));
    let cryptoKey;
    try { cryptoKey = await subtle.importKey('jwk', key.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); }
    catch (_) { throw new UpdateError('llave', 'la llave empaquetada no se pudo cargar'); }
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, cryptoKey, b64(env.sig), new TextEncoder().encode(env.payload));
    if (!ok) throw new UpdateError('firma', 'la firma no coincide');

    // Desde aquí el contenido ya es auténtico; falta que sea sensato.
    let raw;
    try { raw = JSON.parse(env.payload); } catch (_) { throw new UpdateError('formato', 'payload no es JSON'); }
    const payload = validatePayload(raw, opts.current);
    const built = Date.parse(payload.builtAt);
    const now = opts.now != null ? opts.now : Date.now();
    if (built > now + LIMITS.futureSkewMs) throw new UpdateError('futuro', 'fechado en el futuro');
    if (opts.minBuiltAt && !(built > Date.parse(opts.minBuiltAt))) throw new UpdateError('rollback', 'no es más nuevo que la lista actual');
    return { payload, kid: env.kid };
  }

  /** Reemplaza las listas del motor por las del paquete ya verificado. */
  function apply(payload) {
    NS.data.threatFeed = payload.threatFeed;
    NS.data.popular = payload.popular;
    if (NS.reputation && NS.reputation._reset) NS.reputation._reset();
  }

  /**
   * Descarga condicional del sobre. Devuelve { status:'sin-cambios' } o { status:'nuevo', text, etag }.
   * Sin cookies, sin referer, sin seguir redirecciones: es un archivo estático público.
   */
  async function fetchEnvelope(fetchImpl, url, etag, timeoutMs) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs || 60000) : null;
    try {
      const headers = etag ? { 'If-None-Match': etag } : {};
      const res = await fetchImpl(url, { method: 'GET', headers, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined });
      if (res.status === 304) return { status: 'sin-cambios' };
      if (!res.ok) throw new UpdateError('red', 'HTTP ' + res.status);
      const len = Number(res.headers && res.headers.get && res.headers.get('content-length'));
      if (len && len > LIMITS.envelopeBytes) throw new UpdateError('tamaño', 'sobre demasiado grande');
      const text = await res.text();
      if (text.length > LIMITS.envelopeBytes) throw new UpdateError('tamaño', 'sobre demasiado grande');
      return { status: 'nuevo', text, etag: (res.headers && res.headers.get && res.headers.get('etag')) || null };
    } catch (e) {
      if (e instanceof UpdateError) throw e;
      throw new UpdateError('red', String((e && e.message) || e));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  NS.update = { verifyEnvelope, apply, fetchEnvelope, validatePayload, UpdateError, LIMITS };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.update;
})(typeof globalThis !== 'undefined' ? globalThis : this);
