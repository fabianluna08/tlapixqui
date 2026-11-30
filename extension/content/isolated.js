/*
 * Content script en el mundo aislado: aquí se detecta y se decide qué mostrar.
 *
 *   1. submit en fase de captura sobre window (antes que cualquier listener de la página)
 *   2. destino real: formaction del botón o action del form, resuelto contra document.baseURI,
 *      leído con getAttribute para que un <input name="action"> no lo falsifique (DOM clobbering)
 *   3. campos leídos con el getter original de HTMLFormElement.prototype.elements (mismo motivo)
 *   4. detectores → si hay dato sensible: detener, preguntar al service worker, actuar
 *   5. el dato completo nunca sale de este script: al service worker solo viaja tipo + ····1234
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  if (NS.__isolated) return;
  NS.__isolated = true;

  const D = NS.detectors;
  const N = NS.normalize;
  const APPROVAL_TTL = 60 * 1000;

  const getElements = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, 'elements').get;
  const nativeSubmit = HTMLFormElement.prototype.submit;
  const nativeRequestSubmit = HTMLFormElement.prototype.requestSubmit;
  const getAttr = Element.prototype.getAttribute;
  const hasAttr = Element.prototype.hasAttribute;

  const config = { hookNetwork: true, types: null }; // se actualiza con la política (GPO/Intune) al arrancar
  try {
    chrome.runtime.sendMessage({ type: 'config' }).then((c) => { if (c && !c.error) Object.assign(config, c); }).catch(() => {});
  } catch (_) { /* contexto invalidado */ }
  const enabled = (findings) => (config.types ? findings.filter((f) => config.types[f.type] !== false) : findings);

  const replayForms = new WeakSet();
  const approvals = new Map(); // host|tipo:hash → expira
  const recentPasswords = []; // [{el, value}] para rastrear contraseñas que salen por fetch/XHR
  const streams = NS.stream.create(); // «un carácter por petición»: patrón por destino (core/stream.js)

  // ───────────────────────── utilidades ─────────────────────────
  const now = () => Date.now();
  const hash = (s) => NS.bloom.fnv1a(s, 0x9747b28c).toString(36);
  function hostOf(u) { try { return new URL(u, document.baseURI).hostname.toLowerCase(); } catch (_) { return ''; } }
  function fingerprint(dest, findings) {
    const h = hostOf(dest);
    return findings.map((f) => h + '|' + f.type + ':' + hash(f.value)).sort();
  }
  function approve(dest, findings) {
    const exp = now() + APPROVAL_TTL;
    for (const k of fingerprint(dest, findings)) approvals.set(k, exp);
  }
  function isApproved(dest, findings) {
    const t = now();
    for (const [k, exp] of approvals) if (exp < t) approvals.delete(k);
    return findings.length > 0 && fingerprint(dest, findings).every((k) => approvals.has(k));
  }

  function taints() {
    const out = [];
    try {
      for (const el of document.querySelectorAll('input[type="password"]')) if (el.value && el.value.length >= 6) out.push({ type: 'password', value: el.value, detail: 'Contraseña' });
    } catch (_) { /* nada */ }
    for (const r of recentPasswords) if (r.value.length >= 6 && !out.some((o) => o.value === r.value)) out.push({ type: 'password', value: r.value, detail: 'Contraseña' });
    return out;
  }
  // Dígitos que la persona tecleó, pegó o autocompletó (eventos reales). Sirve para no confundir un ID numérico
  // de telemetría con una tarjeta: en envíos de fondo, la tarjeta cuenta si se escribió aquí o si la llave lo dice.
  const typedDigits = []; // [{el, digits}], en orden
  function rememberDigits(t) {
    const d = String(t.value || '').replace(/\D/g, '');
    const i = typedDigits.findIndex((r) => r.el === t);
    if (i !== -1) typedDigits.splice(i, 1);
    if (d.length >= 4) typedDigits.push({ el: t, digits: d });
    if (typedDigits.length > 20) typedDigits.shift();
  }
  function typedCard(value) {
    if (!typedDigits.length) return false;
    return typedDigits.some((r) => r.digits.indexOf(value) !== -1) || typedDigits.map((r) => r.digits).join('').indexOf(value) !== -1;
  }
  window.addEventListener('input', (e) => {
    const t = e.target;
    const src = (e.composedPath && e.composedPath()[0]) || t; // un campo dentro de Shadow DOM llega retargeteado
    if (e.isTrusted && src && (src.tagName === 'INPUT' || src.tagName === 'TEXTAREA') && src.type !== 'password') rememberDigits(src);
    if (t && t.tagName === 'INPUT' && t.type === 'password') {
      const i = recentPasswords.findIndex((r) => r.el === t);
      if (i !== -1) recentPasswords.splice(i, 1);
      if (t.value) recentPasswords.push({ el: t, value: t.value });
      if (recentPasswords.length > 5) recentPasswords.shift();
    }
  }, true);

  // ───────────────────────── lectura de formularios ─────────────────────────
  function readForm(form, submitter) {
    const fields = [];
    let els;
    try { els = getElements.call(form); } catch (_) { return fields; }
    for (const el of els) {
      const tag = el.tagName;
      if (!tag || tag === 'FIELDSET' || tag === 'OBJECT' || tag === 'OUTPUT') continue;
      if (el.disabled) continue;
      const type = String(el.type || '').toLowerCase();
      const name = el.name || el.id || '';
      if (tag === 'BUTTON' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image') {
        if (el === submitter && el.name) fields.push({ name, value: el.value, type: 'submitter' });
        continue;
      }
      if (type === 'file') continue;
      if ((type === 'checkbox' || type === 'radio') && !el.checked) continue;
      if (tag === 'SELECT') { for (const o of el.selectedOptions) fields.push({ name, value: o.value }); continue; }
      const hidden = type === 'hidden' || el.offsetParent === null;
      fields.push({ name, value: el.value, type, hidden });
    }
    return fields;
  }

  function formDestination(form, submitter) {
    let action = null;
    if (submitter && hasAttr.call(submitter, 'formaction')) action = getAttr.call(submitter, 'formaction');
    else action = getAttr.call(form, 'action');
    try { return new URL(action == null || action.trim() === '' ? document.URL : action, document.baseURI).href; } catch (_) { return document.URL; }
  }
  function formMethod(form, submitter) {
    const m = (submitter && hasAttr.call(submitter, 'formmethod') ? getAttr.call(submitter, 'formmethod') : getAttr.call(form, 'method')) || 'get';
    return m.toLowerCase();
  }

  // ───────────────────────── lectura de cargas de red ─────────────────────────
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

  function fieldsFromUrl(u) {
    const out = [];
    try {
      const url = new URL(u, document.baseURI);
      for (const [k, v] of url.searchParams) out.push({ name: k, value: v });
      if (url.hash.length > 1) out.push({ name: '#', value: N.safeDecodeURIComponent(url.hash.slice(1)) || url.hash.slice(1) });
      const path = N.safeDecodeURIComponent(url.pathname) || url.pathname;
      if (/\d{6}|[A-Z]{4}\d{6}/i.test(path)) out.push({ name: 'ruta', value: path.replace(/\//g, ' ') });
    } catch (_) { /* nada */ }
    return out;
  }

  function requestFields(req) {
    const fields = fieldsFromUrl(req.url);
    const b = req.body || {};
    if (b.type === 'text' && b.text) fields.push(...fieldsFromText(b.text).fields);
    else if (b.type === 'form' && b.entries) for (const [k, v, t] of b.entries) fields.push({ name: k, value: v, type: t === 'password' ? 'password' : undefined });
    return fields;
  }

  function scanRequest(req) {
    const fields = requestFields(req);
    const b = req.body || {};
    const rawText = b.type === 'text' && b.text ? String(b.text) : '';
    // Tarjeta en un envío de fondo: solo si la persona la escribió, si la llave o el texto hablan de tarjeta, o si
    // alguien la disfrazó (base64, URL, dígitos de ancho completo, espacios invisibles): un ID de telemetría no se esconde.
    const rawOf = new Map(fields.map((x) => [x.name, String(x.value == null ? '' : x.value)]));
    const disguised = (f) => f.via.length > 0 || f.fields.some((n) => /[０-９​-‍⁠﻿­]/.test(rawOf.get(n) || ''));
    return D.scanFields(fields, { taints: taints() }).filter((f) => f.type !== 'card' || typedCard(f.value) || disguised(f) ||
      f.fields.some((n) => D.cardContext(n) || ((n === 'cuerpo' || n === 'ruta' || n === '#') && D.cardTextContext(rawText || req.url))) ||
      (!f.fields.length && D.cardTextContext(rawText)));
  }

  /** ¿Esta petición completa un flujo de un carácter por petición hacia el mismo host? */
  function streamFinding(req) {
    if (!enabledType('stream')) return null;
    const host = hostOf(req.url);
    const hit = streams.feed(host, requestFields(req));
    if (!hit) return null;
    return {
      denied: !!hit.denied,
      finding: {
        type: 'stream', value: 'stream|' + host + '|' + hit.field, masked: hit.count + ' teclas',
        detail: `Campo «${hit.field}»: ${hit.count} peticiones de un carácter`, via: ['flujo'], fields: [hit.field],
      },
    };
  }
  const enabledType = (t) => !config.types || config.types[t] !== false;

  // ───────────────────────── aviso: en un iframe chico se muestra en el marco superior ─────────────────────────
  const IS_TOP = window === window.top;
  const tooSmall = () => !IS_TOP && (window.innerWidth < 560 || window.innerHeight < 420);
  const relays = new Map();   // id → handlers, para los avisos que pedimos al marco superior
  let relaySeq = 0;
  const shown = new Map();    // (marco superior) clave frame:id → aviso abierto en nombre de un iframe

  function showOverlay(model, handlers) {
    if (!tooSmall()) return NS.overlay.show(model, handlers);
    const id = ++relaySeq;
    relays.set(id, handlers);
    const local = () => { if (relays.delete(id)) NS.overlay.show(model, handlers); };
    try {
      chrome.runtime.sendMessage({ type: 'relay-show', id, model }).then((r) => { if (!r || !r.ok) local(); }).catch(local);
    } catch (_) { local(); }
    return { close() { if (relays.delete(id)) { try { chrome.runtime.sendMessage({ type: 'relay-close', id }).catch(() => {}); } catch (_) { /* nada */ } } } };
  }

  try {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (sender.id !== chrome.runtime.id || !msg) return false;
      if (msg.type === 'overlay-show' && IS_TOP) {
        const key = msg.frame + ':' + msg.id;
        const reply = (result, why) => { shown.delete(key); chrome.runtime.sendMessage({ type: 'relay-result', id: msg.id, frame: msg.frame, result, why }).catch(() => {}); };
        const handle = NS.overlay.show(msg.model, { onSend: () => reply('send'), onCancel: (why) => reply('cancel', why) });
        shown.set(key, handle);
        sendResponse({ ok: true });
        return false;
      }
      if (msg.type === 'overlay-close' && IS_TOP) {
        const key = msg.frame + ':' + msg.id;
        const h = shown.get(key);
        shown.delete(key);
        if (h && h.close) h.close();
        return false;
      }
      if (msg.type === 'relay-result') {
        const h = relays.get(msg.id);
        relays.delete(msg.id);
        if (h) { if (msg.result === 'send') h.onSend && h.onSend(); else h.onCancel && h.onCancel(msg.why); }
        return false;
      }
      return false;
    });
  } catch (_) { /* contexto invalidado */ }

  // ───────────────────────── decisión y avisos ─────────────────────────
  const groups = new Map();
  const promptQueue = [];
  let prompting = false;

  const CHANNEL_LABEL = {
    form: 'un formulario', 'form-js': 'form.submit() desde JavaScript', 'form-shadow': 'un formulario dentro de Shadow DOM',
    fetch: 'fetch()', xhr: 'XMLHttpRequest', beacon: 'navigator.sendBeacon()', websocket: 'un WebSocket',
    open: 'window.open()', img: 'la URL de una imagen', navigate: 'una navegación (location / enlace)',
  };
  const VIA_NOTE = {
    'campos divididos': (f) => `El dato venía partido en varios campos (${f.fields[0] || ''}) y lo juntamos`,
    'campo oculto': () => 'El dato también iba escondido en un campo oculto',
    base64: () => 'El dato iba codificado en base64',
    url: () => 'El dato iba codificado dentro de la URL',
    rastreo: () => 'Es la contraseña que escribiste en esta página',
    flujo: () => 'La página manda lo que escribes de a un carácter por petición: ninguna lleva el dato completo, pero juntas sí',
  };

  function groupKey(ctx) {
    return fingerprint(ctx.dest, ctx.findings).join(',');
  }

  function enqueue(ctx) {
    const key = groupKey(ctx);
    const g = groups.get(key);
    if (g) { g.ctxs.push(ctx); return; }
    const ng = { key, ctxs: [ctx] };
    groups.set(key, ng);
    decide(ng);
  }

  function publicFinding(f) {
    return { type: f.type, label: f.label, masked: f.masked, detail: f.detail, bank: f.bank || null, via: f.via, fields: f.fields };
  }

  async function decide(g) {
    const ctx = g.ctxs[0];
    let res = null;
    try {
      res = await chrome.runtime.sendMessage({
        type: 'decide', dest: ctx.dest, page: location.href, channel: ctx.kind,
        topFrame: window === window.top, findings: ctx.findings.map(publicFinding),
      });
    } catch (_) { res = null; }
    if (!res || !res.decision) {
      // Sin service worker (extensión recién actualizada, etc.): preguntamos a la persona.
      res = {
        mode: 'enforce',
        decision: { action: 'warn', tag: null, calc: '', complianceLine: '', top: publicFinding(ctx.findings[0]), findings: ctx.findings.map(publicFinding), canOverride: true },
        rep: { display: hostOf(ctx.dest), signal: { chip: 'Sin evaluar', reason: 'No se pudo evaluar el destino. Revisa antes de enviar.' } },
      };
    }
    g.res = res;
    const d = res.decision;
    if (d.action === 'none') return settle(g, true, 'none');
    if (res.mode === 'monitor') return settle(g, true, 'monitor');
    if (res.mode === 'demo') { promptQueue.push(g); return pump(); }
    if (d.action === 'pass') {
      if (d.showGreen) render(g, null);
      return settle(g, true, 'pass');
    }
    promptQueue.push(g);
    pump();
  }

  function pump() {
    if (prompting || !promptQueue.length) return;
    prompting = true;
    const g = promptQueue.shift();
    render(g, (send) => {
      prompting = false;
      const demo = g.res.mode === 'demo';
      chrome.runtime.sendMessage({ type: 'outcome', outcome: send ? (demo ? 'demo-send' : 'override') : 'cancel', action: g.res.decision.action }).catch(() => {});
      settle(g, send && !demo, send ? 'user' : 'cancel');
      pump();
    });
  }

  function render(g, done) {
    const { decision: d, rep, mode } = g.res;
    const ctx = g.ctxs[0];
    const top = d.top;
    const notes = [];
    for (const v of top.via || []) if (VIA_NOTE[v]) notes.push(VIA_NOTE[v](top));
    const kinds = Array.from(new Set(g.ctxs.map((c) => c.kind)));
    if (kinds.some((k) => k !== 'form')) notes.push('Lo intentó enviar por ' + kinds.map((k) => CHANNEL_LABEL[k] || k).join(' y '));
    const pageIsLab = /(^|\.)localhost$/.test(location.hostname);
    if (!pageIsLab && g.res.page && g.res.page.display && rep.display && g.res.page.display !== rep.display) notes.push(`Esta página está en ${g.res.page.display}, pero el dato va a ${rep.display}`);
    if (rep.lab && mode !== 'demo') notes.push('Laboratorio: este destino es tu propia máquina (127.0.0.1)');
    const extra = (d.findings || []).length - 1;
    const meta = [];
    if (top.bank) meta.push({ k: '', v: top.detail });
    else if (top.detail && top.detail !== top.label) meta.push({ k: '', v: top.detail });
    if (extra > 0) meta.push({ k: '+', v: `${extra} dato${extra > 1 ? 's' : ''} sensible${extra > 1 ? 's' : ''} más` });
    const state = d.action === 'none' ? 'pass' : d.action;
    const model = {
      state,
      tag: d.tag,
      demo: mode === 'demo',
      reason: rep.signal.reason,
      chips: [
        { text: `${top.label} ${top.masked}`, kind: 'data' },
        { text: rep.display, kind: 'dest', title: rep.url || rep.display },
        { text: rep.signal.chip, kind: 'signal' },
      ],
      calc: d.calc,
      compliance: d.complianceLine,
      meta,
      notes,
      canOverride: d.canOverride,
      toast: state === 'pass' && mode !== 'demo',
      autoCloseMs: state === 'pass' ? (mode === 'demo' ? 8000 : 4500) : 0,
    };
    showOverlay(model, {
      onSend: () => done && done(true),
      onCancel: (why) => done && done(false, why),
    });
  }

  function settle(g, allow, why) {
    groups.delete(g.key);
    for (const ctx of g.ctxs) {
      if (allow) approve(ctx.dest, ctx.findings);
      try { ctx.resolve(allow, why); } catch (_) { /* nada */ }
    }
  }

  // ───────────────────────── 1) submit (nivel base) ─────────────────────────
  function holdForm(form, submitter, kind) {
    if (replayForms.has(form)) { replayForms.delete(form); return false; }
    if (formMethod(form, submitter) === 'dialog') return false;
    const dest = formDestination(form, submitter);
    const findings = enabled(D.scanFields(readForm(form, submitter), {}));
    if (!findings.length || isApproved(dest, findings)) return false;
    enqueue({
      kind, dest, findings,
      resolve: (allow) => {
        if (!allow) return;
        if (kind === 'form-js') { nativeSubmit.call(form); return; }
        replayForms.add(form);
        try {
          if (submitter && submitter.isConnected && submitter.form === form) nativeRequestSubmit.call(form, submitter);
          else nativeRequestSubmit.call(form);
        } catch (_) {
          replayForms.delete(form);
          nativeSubmit.call(form);
        }
      },
    });
    return true;
  }

  window.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (holdForm(form, e.submitter || null, 'form')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  // ───────────────────────── 2) canal con el mundo MAIN (nivel 2) ─────────────────────────
  let channel = null;
  const submitters = new Map();
  window.addEventListener('dnss:hello', (e) => {
    if (channel || !(e.relatedTarget instanceof Element) || e.relatedTarget.isConnected) return;
    e.stopImmediatePropagation();
    channel = e.relatedTarget;

    channel.addEventListener('dnss:req', (ev) => {
      let req;
      try { req = JSON.parse(ev.detail); } catch (_) { return; }
      if (!config.hookNetwork) return;
      const findings = enabled(scanRequest(req));
      const flow = streamFinding(req);
      if (flow && flow.denied) { // la persona ya rechazó este flujo: se corta sin volver a preguntar
        ev.preventDefault();
        setTimeout(() => channel.dispatchEvent(new CustomEvent('dnss:res', { detail: JSON.stringify({ id: req.id, allow: false }) })), 0);
        return;
      }
      if (flow && !isApproved(req.url, [flow.finding])) {
        findings.push(flow.finding);
        flow.watch = true;
      }
      if (!findings.length || isApproved(req.url, findings)) return;
      if (req.sync) {
        // XHR síncrono: no podemos esperar a la persona. Se decide con lo que hay: detener y avisar.
        ev.preventDefault();
        enqueue({ kind: req.kind, dest: req.url, findings, resolve: () => {} });
        return;
      }
      ev.preventDefault();
      enqueue({
        kind: req.kind, dest: req.url, findings,
        resolve: (allow) => {
          if (!allow && flow && flow.watch) streams.deny(hostOf(req.url));
          channel.dispatchEvent(new CustomEvent('dnss:res', { detail: JSON.stringify({ id: req.id, allow: !!allow }) }));
        },
      });
    });

    channel.addEventListener('dnss:submitter', (ev) => { submitters.set(ev.detail, ev.relatedTarget); });
    const onForm = (kind) => (ev) => {
      const form = ev.relatedTarget;
      const submitter = submitters.get(ev.detail) || null;
      submitters.delete(ev.detail);
      if (!(form instanceof HTMLFormElement)) return;
      if (!config.hookNetwork) return;
      if (holdForm(form, submitter, kind)) ev.preventDefault();
    };
    channel.addEventListener('dnss:form-js', onForm('form-js'));
    channel.addEventListener('dnss:form-shadow', onForm('form-shadow'));
  }, true);
  window.dispatchEvent(new Event('dnss:isolated-ready'));

  // ───────────────────────── 3) Navigation API: location.href = '...?cc=4242…' ─────────────────────────
  if (window.navigation && typeof window.navigation.addEventListener === 'function') {
    window.navigation.addEventListener('navigate', (e) => {
      if (!e.cancelable || e.hashChange) return;
      const url = e.destination && e.destination.url;
      if (!url) return;
      const fields = fieldsFromUrl(url);
      if (e.formData) { try { for (const [k, v] of e.formData) if (typeof v === 'string') fields.push({ name: k, value: v }); } catch (_) { /* nada */ } }
      if (!fields.length) return;
      const findings = enabled(D.scanFields(fields, { taints: taints() }));
      if (!findings.length || isApproved(url, findings)) return;
      e.preventDefault();
      const form = e.sourceElement instanceof HTMLFormElement ? e.sourceElement : (e.sourceElement && e.sourceElement.form) || null;
      enqueue({
        kind: 'navigate', dest: url, findings,
        resolve: (allow) => {
          if (!allow) return;
          if (form && e.formData) nativeSubmit.call(form);
          else location.assign(url);
        },
      });
    });
  }

  // ───────────────────────── 4) aviso antes de escribir ─────────────────────────
  // Un kit que manda cada tecla por separado nunca lleva el dato completo en una petición, así que
  // la revisión del envío no lo ve. Por eso, si el sitio ya es riesgoso, avisamos al enfocar el campo.
  const FIELD_HINTS = [
    ['card', /tarjeta|card|cc[-_ ]?(num|number|no)|n[uú]m(ero)?[-_ ]?(de[-_ ]?)?tarjeta|cvv|cvc|csc|pan\b|vencimiento|expir/i],
    ['clabe', /clabe/i],
    ['curp', /curp/i],
    ['rfc', /(^|[^a-z])rfc([^a-z]|$)/i],
    ['nss', /(^|[^a-z])(nss|imss)([^a-z]|$)|seguro[-_ ]?social/i],
    ['ine', /clave[-_ ]?(de[-_ ]?)?elector|(^|[^a-z])ine([^a-z]|$)/i],
    ['password', /contrase|password|passwd|(^|[^a-z])(nip|pin|token)([^a-z]|$)|clave[-_ ]?(de[-_ ]?)?acceso/i],
  ];
  const TEXTY = new Set(['', 'text', 'tel', 'number', 'password', 'search']);

  function fieldKind(el) {
    if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return null;
    const type = String(el.type || '').toLowerCase();
    if (el.tagName === 'INPUT' && !TEXTY.has(type)) return null;
    if (el.readOnly || el.disabled) return null;
    if (type === 'password') return 'password';
    const ac = String(getAttr.call(el, 'autocomplete') || '').toLowerCase();
    if (/cc-(number|csc|exp)/.test(ac)) return 'card';
    if (/current-password|new-password/.test(ac)) return 'password';
    let label = '';
    try { label = el.labels && el.labels[0] ? el.labels[0].textContent : ''; } catch (_) { /* nada */ }
    const text = [getAttr.call(el, 'name'), el.id, getAttr.call(el, 'placeholder'), getAttr.call(el, 'aria-label'), label]
      .filter(Boolean).join(' ').slice(0, 300);
    if (!text) return null;
    for (const [kind, re] of FIELD_HINTS) if (re.test(text)) return kind;
    return null;
  }

  const preOk = new Set();          // tipos que la persona ya aceptó en esta página
  const preCooldown = new WeakMap(); // elemento → no volver a preguntar hasta…
  let preOpen = false;

  window.addEventListener('focusin', async (e) => {
    if (config.preWarn === false || config.mode === 'monitor' || preOpen) return;
    const el = e.target;
    const kind = fieldKind(el);
    if (!kind) return;
    if (config.types && config.types[kind] === false) return;
    const dest = el.form ? formDestination(el.form, null) : location.href;
    const okKey = kind + '|' + hostOf(dest);
    if (preOk.has(okKey)) return;
    if ((preCooldown.get(el) || 0) > now()) return;
    preOpen = true;
    let res = null;
    try {
      res = await chrome.runtime.sendMessage({ type: 'preflight', fieldType: kind, dest, page: location.href });
    } catch (_) { res = null; }
    if (!res || !res.warn) { preOpen = false; if (res && !res.error) preOk.add(okKey); return; }
    try { el.blur(); } catch (_) { /* nada */ }
    const notes = ['Te avisamos antes de que escribas: hay páginas falsas que mandan cada tecla en cuanto la presionas'];
    if (res.rep.lab) notes.push('Laboratorio: este destino es tu propia máquina (127.0.0.1)');
    showOverlay({
      state: 'block',
      title: 'ANTES DE ESCRIBIR',
      reason: res.rep.signal.reason,
      chips: [
        { text: `Campo de ${res.label}`, kind: 'data' },
        { text: res.rep.display, kind: 'dest', title: res.rep.url || res.rep.display },
        { text: res.rep.signal.chip, kind: 'signal' },
      ],
      calc: res.calc,
      compliance: res.compliance,
      notes,
      canOverride: res.canOverride !== false,
      labels: { cancel: 'No escribir aquí', send: 'Entiendo el riesgo, escribir' },
    }, {
      onSend: () => {
        preOpen = false;
        preOk.add(okKey);
        chrome.runtime.sendMessage({ type: 'outcome', outcome: 'prewarn-continue' }).catch(() => {});
        setTimeout(() => { try { el.focus(); } catch (_) { /* nada */ } }, 0);
      },
      onCancel: () => {
        preCooldown.set(el, now() + 2000);
        setTimeout(() => { preOpen = false; try { el.blur(); } catch (_) { /* nada */ } }, 0);
        chrome.runtime.sendMessage({ type: 'outcome', outcome: 'prewarn-cancel' }).catch(() => {});
      },
    });
  }, true);

  // Para el popup y las pruebas: la página no puede leer esto (mundo aislado).
  NS.__debug = { readForm, formDestination, scanRequest, approvals, fieldKind };
})(typeof globalThis !== 'undefined' ? globalThis : this);
