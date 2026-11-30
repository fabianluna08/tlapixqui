/*
 * Flujo «un carácter por petición».
 *
 * Un kit que manda cada tecla por separado (?i=0&c=4, ?i=1&c=2…) nunca lleva el dato completo en una
 * petición, así que ningún detector por contenido lo ve. Aquí se mira el patrón, no el contenido: un mismo
 * campo que llega al mismo host como valores de UN carácter, varias veces seguidas y sin pausas largas.
 * Es una señal sobre el destino; el riesgo final lo pone la reputación del destino (decision.js):
 * un sitio confiable pasa, uno gris avisa y una imitación se bloquea.
 *
 * No son flujo: contadores (0,1,2,3…), banderas (solo 0/1) ni el mismo valor repetido.
 * Si la persona cancela, el resto del flujo a ese host se corta sin volver a preguntar.
 *
 * Dos señales, de menos a más fuerte:
 *   - feed():           «un carácter por petición» a secas. Hace falta ver 6.
 *   - feedCorrelated(): las peticiones llevan justo las teclas que la persona acaba de pulsar (las ve el content script, con
 *                       eventos de confianza). En un campo sensible (tarjeta, CLABE, contraseña…) bastan 2; en otro, 4.
 *                       No depende del nombre del parámetro, de las pausas ni de en cuál subdominio caiga cada tecla.
 * Se agrupa por «sitio» (aprox. dominio registrable, sin la lista de sufijos públicos): rotar subdominios no evade.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  const MIN_RUN = 6;            // peticiones seguidas con un carácter en el mismo campo
  const MAX_GAP_MS = 15 * 1000; // pausa máxima entre dos caracteres del mismo flujo
  const DENY_MS = 60 * 1000;
  const MAX_KEYS = 200;

  const SINGLE = /^[0-9A-Za-z]$/;
  const CORR = { windowMs: 2000, minSensitive: 2, minPlain: 4 };

  /** host → «sitio» aproximado: últimas 2 etiquetas (3 si es com.mx, org.mx…). IP y hosts cortos, tal cual. */
  const SECOND_LEVEL = /^(com|org|net|gob|gov|edu|mil|co|ac)$/;
  function siteKey(host) {
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    if (!host || /^[0-9.]+$/.test(host) || host.indexOf(':') !== -1) return host;
    const l = host.split('.');
    if (l.length <= 2) return host;
    const n = l.length;
    return (l[n - 1].length === 2 && SECOND_LEVEL.test(l[n - 2]) && n >= 3 ? l.slice(-3) : l.slice(-2)).join('.');
  }
  const isCounter = (vals) => {
    // 0123456789 / 98765 / 4444: pasos constantes de +1, -1 o 0 (módulo 10 o 36)
    if (vals.length < 3) return false;
    const code = (c) => parseInt(c, 36);
    const step = (code(vals[1]) - code(vals[0]) + 36) % 36;
    if (step !== 1 && step !== 35 && step !== 0) return false;
    for (let i = 2; i < vals.length; i++) if ((code(vals[i]) - code(vals[i - 1]) + 36) % 36 !== step) return false;
    return true;
  };

  function create(clock) {
    const now = clock || (() => Date.now());
    const runs = new Map();   // host|campo → { vals, t }
    const denied = new Map(); // host → expira

    function prune(t) {
      for (const [h, exp] of denied) if (exp < t) denied.delete(h);
      if (runs.size > MAX_KEYS) {
        const old = Array.from(runs.entries()).sort((a, b) => a[1].t - b[1].t).slice(0, runs.size - MAX_KEYS / 2);
        for (const [k] of old) runs.delete(k);
      }
    }

    /**
     * fields: [{name, value}] de UNA petición. Devuelve null o
     * { field, count, denied } cuando algún campo completa un flujo (o el host ya fue rechazado).
     */
    function feed(host, fields) {
      const t = now();
      prune(t);
      host = siteKey(host);
      if (!host) return null;
      const seen = new Set();
      let hit = null;
      for (const f of fields || []) {
        const name = String(f.name || '');
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const v = f.value == null ? '' : String(f.value);
        const key = host + '|' + name;
        const cur = runs.get(key);
        if (!SINGLE.test(v)) { if (cur) runs.delete(key); continue; }
        if (cur && t - cur.t <= MAX_GAP_MS) { cur.vals.push(v); cur.t = t; if (cur.vals.length > 64) cur.vals.shift(); }
        else runs.set(key, { vals: [v], t });
        const run = runs.get(key);
        if (run.vals.length < MIN_RUN) continue;
        const tail = run.vals.slice(-MIN_RUN);
        if (new Set(tail).size < 3 || isCounter(tail)) continue;
        if (!hit || run.vals.length > hit.count) hit = { field: name, count: run.vals.length };
      }
      if (denied.has(host) && hit) return Object.assign(hit, { denied: true });
      return hit;
    }

    const corr = new Map(); // sitio → { run, sensitive }

    /**
     * keys: [{ ch, t, sensitive, used }] teclas de confianza recientes (las arma el content script; aquí solo se marcan `used`).
     * Cada petición consume, a lo más, UNA tecla (la más vieja sin usar, dentro de la ventana) cuyo carácter aparezca como valor
     * de un solo carácter en cualquier campo de la petición. Una petición con valores de un carácter que no coinciden con ninguna
     * tecla reinicia la cuenta; una sin valores de un carácter ni la cuenta ni la reinicia (latidos, otras llamadas).
     */
    function feedCorrelated(host, fields, keys) {
      const t = now();
      prune(t);
      const site = siteKey(host);
      if (!site || !keys || !keys.length) return null;
      const vals = [];
      for (const f of fields || []) { const v = f.value == null ? '' : String(f.value); if (SINGLE.test(v)) vals.push(v); }
      if (!vals.length) return null;
      const k = keys.find((x) => !x.used && t - x.t <= CORR.windowMs && t >= x.t && vals.indexOf(x.ch) !== -1);
      if (!k) { corr.delete(site); return null; }
      k.used = true;
      const st = corr.get(site) || { run: 0, sensitive: false };
      st.run++;
      st.sensitive = !!k.sensitive;
      corr.set(site, st);
      const need = st.sensitive ? CORR.minSensitive : CORR.minPlain;
      if (st.run < need) return null;
      const hit = { field: 'teclas', count: st.run, correlated: true, sensitive: st.sensitive };
      return denied.has(site) ? Object.assign(hit, { denied: true }) : hit;
    }

    const deny = (host) => { const site = siteKey(host); if (site) denied.set(site, now() + DENY_MS); };
    const reset = () => { runs.clear(); denied.clear(); corr.clear(); };
    return { feed, feedCorrelated, deny, reset };
  }

  NS.stream = { create, siteKey, MIN_RUN, CORR };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.stream;
})(typeof globalThis !== 'undefined' ? globalThis : this);
