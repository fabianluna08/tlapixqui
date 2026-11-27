/*
 * Nivel 2 — gancho en el mundo MAIN (corre en document_start, antes que cualquier script de la página).
 *
 * form.submit(), fetch, XHR, sendBeacon, WebSocket, window.open, <img src> y formularios dentro de
 * Shadow DOM no pasan por el evento submit. Aquí los envolvemos.
 *
 * Reglas de seguridad:
 *   - Guardamos las referencias originales al arrancar, antes de que la página pueda tocarlas.
 *   - Este mundo es de la página: aquí NO se decide nada. Solo se le entrega al mundo aislado el
 *     contenido crudo y se espera su respuesta por un canal privado.
 *   - El canal es un nodo DOM desconectado que se pasa al mundo aislado dentro de
 *     MouseEvent.relatedTarget durante document_start. La página nunca obtiene la referencia, así que
 *     no puede escuchar ni falsificar mensajes. dispatchEvent es síncrono entre mundos: el mundo
 *     aislado responde «detener» con preventDefault() en el mismo tick.
 */
(function () {
  'use strict';
  const W = window;
  if (W.__dnssMainHooked) return;
  try { Object.defineProperty(W, '__dnssMainHooked', { value: true, enumerable: false }); } catch (_) { return; }

  // ── originales (globales de este realm) ──
  const _apply = Reflect.apply;
  const _defineProperty = Object.defineProperty;
  const _getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
  const _toStringTag = Object.prototype.toString;
  const _stringify = JSON.stringify;
  const _parse = JSON.parse;
  const _Promise = Promise;
  const _Map = Map;
  const _WeakMap = WeakMap;
  const _WeakSet = WeakSet;
  const _URL = URL;
  const _String = String;
  const _TypeError = TypeError;
  const _DOMException = DOMException;
  const _TextDecoder = TextDecoder;
  const _CustomEvent = CustomEvent;
  const _MouseEvent = MouseEvent;
  const _addEventListener = EventTarget.prototype.addEventListener;
  const _dispatchEvent = EventTarget.prototype.dispatchEvent;
  const _preventDefault = Event.prototype.preventDefault;
  const _stopImmediatePropagation = Event.prototype.stopImmediatePropagation;
  const _createElement = Document.prototype.createElement;
  const _setTimeout = W.setTimeout.bind(W);
  const MAX_BODY = 2 * 1024 * 1024;

  const tag = (x) => _apply(_toStringTag, x, []);

  // ── canal privado con el mundo aislado ──
  let channel = null;
  let seq = 0;
  const pending = new _Map();

  function onResponse(ev) {
    let msg;
    try { msg = _parse(ev.detail); } catch (_) { return; }
    const resolve = pending.get(msg.id);
    if (resolve) { pending.delete(msg.id); resolve(msg.allow ? 'allow' : 'deny'); }
  }

  function openChannel() {
    if (channel) return;
    const node = _apply(_createElement, document, ['dnss-channel']); // nunca se conecta al documento
    _apply(_addEventListener, node, ['dnss:res', onResponse]);
    channel = node;
    const hello = new _MouseEvent('dnss:hello', { relatedTarget: node, bubbles: false, cancelable: false });
    _apply(_dispatchEvent, W, [hello]);
  }

  // Si el mundo aislado llega después, nos pide el saludo de nuevo.
  _apply(_addEventListener, W, ['dnss:isolated-ready', () => {
    if (!channel) { openChannel(); return; }
    const hello = new _MouseEvent('dnss:hello', { relatedTarget: channel, bubbles: false, cancelable: false });
    _apply(_dispatchEvent, W, [hello]);
  }]);
  openChannel();

  /** Devuelve 'allow' (síncrono) o una promesa que resuelve 'allow' | 'deny'. */
  function check(req) {
    if (!channel) return 'allow';
    req.id = ++seq;
    const ev = new _CustomEvent('dnss:req', { detail: _stringify(req), cancelable: true });
    const notHeld = _apply(_dispatchEvent, channel, [ev]);
    if (notHeld) return 'allow';
    return new _Promise((resolve) => pending.set(req.id, resolve));
  }

  /** Formularios: el mundo aislado lee el form él mismo (no confía en lo que diga la página). */
  function checkForm(form, origin, submitter) {
    if (!channel) return false;
    const id = ++seq;
    if (submitter) _apply(_dispatchEvent, channel, [new _MouseEvent('dnss:submitter', { relatedTarget: submitter, detail: id })]);
    const type = origin === 'shadow' ? 'dnss:form-shadow' : 'dnss:form-js';
    const ev = new _MouseEvent(type, { relatedTarget: form, detail: id, cancelable: true });
    return !_apply(_dispatchEvent, channel, [ev]); // true = el mundo aislado lo detuvo
  }

  const absolute = (u) => {
    try { return new _URL(_String(u), document.baseURI).href; } catch (_) { return _String(u); }
  };

  // ── Function.prototype.toString discreto: los envoltorios se ven nativos ──
  const wrappers = new _WeakMap();
  function stealth(win) {
    try {
      const FP = win.Function.prototype;
      const orig = FP.toString;
      const fake = function toString() {
        if (wrappers.has(this)) return 'function ' + wrappers.get(this) + '() { [native code] }';
        return _apply(orig, this, arguments);
      };
      wrappers.set(fake, 'toString');
      _defineProperty(FP, 'toString', { value: fake, writable: true, configurable: true, enumerable: false });
    } catch (_) { /* no es crítico */ }
  }
  function mark(fn, name) { wrappers.set(fn, name); return fn; }

  const patched = new _WeakSet();

  /** Instala los ganchos en un realm (la ventana principal o un iframe same-origin). */
  function install(win) {
    if (!win || patched.has(win)) return;
    try { if (!win.document) return; } catch (_) { return; } // cross-origin: lo cubre su propio content script
    patched.add(win);
    stealth(win);

    const decoder = new _TextDecoder();
    function syncBody(body) {
      if (body == null) return { type: 'none' };
      if (typeof body === 'string') return { type: 'text', text: body.length > MAX_BODY ? body.slice(0, MAX_BODY) : body };
      const t = tag(body);
      try {
        if (t === '[object URLSearchParams]') return { type: 'text', text: _String(body) };
        if (t === '[object FormData]') {
          const entries = [];
          for (const [k, v] of body.entries()) entries.push([k, typeof v === 'string' ? v : '[archivo]']);
          return { type: 'form', entries };
        }
        if (t === '[object ArrayBuffer]') return { type: 'text', text: decoder.decode(new Uint8Array(body).subarray(0, MAX_BODY)) };
        if (ArrayBuffer.isView(body) || /Array\]|DataView/.test(t)) return { type: 'text', text: decoder.decode(new Uint8Array(body.buffer, body.byteOffset, Math.min(body.byteLength, MAX_BODY))) };
        if (t === '[object Blob]' || t === '[object File]') return null; // requiere lectura asíncrona
        if (t === '[object ReadableStream]') return { type: 'opaque', note: 'stream' };
        if (t === '[object Document]') return { type: 'text', text: body.documentElement ? body.documentElement.outerHTML : '' };
      } catch (_) { return { type: 'opaque' }; }
      return { type: 'text', text: _String(body) };
    }
    async function asyncBody(body) {
      const s = syncBody(body);
      if (s) return s;
      try {
        if (body.size > MAX_BODY) return { type: 'opaque', note: 'blob grande' };
        return { type: 'text', text: await body.text() };
      } catch (_) { return { type: 'opaque' }; }
    }

    // ── fetch ──
    const _fetch = win.fetch;
    if (_fetch) {
      const fetchWrap = mark(function fetch(input, init) {
        const self = this;
        const args = arguments;
        let url = '', method = 'GET', body;
        try {
          if (tag(input) === '[object Request]') { url = input.url; method = input.method; body = input; } else url = absolute(input);
          if (init && init.method) method = _String(init.method).toUpperCase();
          if (init && 'body' in init) body = init.body;
        } catch (_) { return _apply(_fetch, self, args); }
        return new _Promise((resolve, reject) => {
          const go = () => { try { resolve(_apply(_fetch, self === win || self === undefined ? win : self, args)); } catch (e) { reject(e); } };
          (async () => {
            let payload;
            if (tag(body) === '[object Request]') {
              try { payload = body.bodyUsed ? { type: 'none' } : { type: 'text', text: await body.clone().text() }; } catch (_) { payload = { type: 'opaque' }; }
            } else payload = await asyncBody(body);
            const v = check({ kind: 'fetch', url: absolute(url), method, body: payload });
            const verdict = v === 'allow' ? v : await v;
            if (verdict === 'allow') go();
            else reject(new _TypeError('Failed to fetch'));
          })().catch(go); // si nuestro propio código falla, no rompemos la página
        });
      }, 'fetch');
      _defineProperty(win, 'fetch', { value: fetchWrap, writable: true, configurable: true, enumerable: true });
    }

    // ── XMLHttpRequest ──
    const XHRP = win.XMLHttpRequest && win.XMLHttpRequest.prototype;
    if (XHRP) {
      const _open = XHRP.open;
      const _send = XHRP.send;
      const meta = new _WeakMap();
      XHRP.open = mark(function open(method, url, async) {
        meta.set(this, { method: _String(method).toUpperCase(), url: absolute(url), async: arguments.length < 3 ? true : !!async });
        return _apply(_open, this, arguments);
      }, 'open');
      const fail = (xhr) => _setTimeout(() => {
        try {
          _apply(_dispatchEvent, xhr, [new win.ProgressEvent('error')]);
          _apply(_dispatchEvent, xhr, [new win.ProgressEvent('loadend')]);
        } catch (_) { /* nada */ }
      }, 0);
      XHRP.send = mark(function send(body) {
        const xhr = this;
        const args = arguments;
        const m = meta.get(xhr);
        if (!m) return _apply(_send, xhr, args);
        const sb = syncBody(body);
        if (!m.async) {
          if (!sb) return _apply(_send, xhr, args);
          const v = check({ kind: 'xhr', url: m.url, method: m.method, body: sb, sync: true });
          if (v === 'allow') return _apply(_send, xhr, args);
          throw new _DOMException("Failed to execute 'send' on 'XMLHttpRequest'", 'NetworkError');
        }
        const after = (verdict) => { if (verdict === 'allow') _apply(_send, xhr, args); else fail(xhr); };
        if (sb) {
          const v = check({ kind: 'xhr', url: m.url, method: m.method, body: sb });
          if (v === 'allow') return _apply(_send, xhr, args);
          v.then(after);
          return undefined;
        }
        asyncBody(body)
          .then((p) => check({ kind: 'xhr', url: m.url, method: m.method, body: p }))
          .then(after, () => _apply(_send, xhr, args));
        return undefined;
      }, 'send');
    }

    // ── navigator.sendBeacon ──
    const NP = win.Navigator && win.Navigator.prototype;
    if (NP && NP.sendBeacon) {
      const _beacon = NP.sendBeacon;
      NP.sendBeacon = mark(function sendBeacon(url, data) {
        const nav = this;
        const args = arguments;
        const sb = syncBody(data);
        const target = absolute(url);
        const run = (p) => check({ kind: 'beacon', url: target, method: 'POST', body: p });
        if (sb) {
          const v = run(sb);
          if (v === 'allow') return _apply(_beacon, nav, args);
          v.then((r) => { if (r === 'allow') _apply(_beacon, nav, args); });
          return true; // para la página, el beacon «se encoló»
        }
        asyncBody(data).then(run).then((r) => { if (r === 'allow') _apply(_beacon, nav, args); });
        return true;
      }, 'sendBeacon');
    }

    // ── WebSocket.send ──
    const WSP = win.WebSocket && win.WebSocket.prototype;
    if (WSP) {
      const _wsSend = WSP.send;
      const wsUrl = _getOwnPropertyDescriptor(WSP, 'url');
      WSP.send = mark(function send(data) {
        const ws = this;
        const args = arguments;
        let url = '';
        try { url = wsUrl ? _apply(wsUrl.get, ws, []) : ws.url; } catch (_) { /* nada */ }
        const sb = syncBody(data);
        const run = (p) => check({ kind: 'websocket', url, method: 'WS', body: p });
        if (sb) {
          const v = run(sb);
          if (v === 'allow') return _apply(_wsSend, ws, args);
          v.then((r) => { if (r === 'allow') _apply(_wsSend, ws, args); });
          return undefined;
        }
        asyncBody(data).then(run).then((r) => { if (r === 'allow') _apply(_wsSend, ws, args); });
        return undefined;
      }, 'send');
    }

    // ── window.open ──
    const _wopen = win.open;
    if (_wopen) {
      const openWrap = mark(function open(url) {
        const args = arguments;
        if (url == null || url === '') return _apply(_wopen, win, args);
        const v = check({ kind: 'open', url: absolute(url), method: 'GET', body: { type: 'none' } });
        if (v === 'allow') return _apply(_wopen, win, args);
        v.then((r) => { if (r === 'allow') _apply(_wopen, win, args); });
        return null;
      }, 'open');
      _defineProperty(win, 'open', { value: openWrap, writable: true, configurable: true, enumerable: true });
    }

    // ── <img src> y setAttribute('src') ──
    const IMGP = win.HTMLImageElement && win.HTMLImageElement.prototype;
    const srcDesc = IMGP && _getOwnPropertyDescriptor(IMGP, 'src');
    if (srcDesc && srcDesc.set) {
      const _setSrc = srcDesc.set;
      _defineProperty(IMGP, 'src', {
        configurable: true, enumerable: srcDesc.enumerable, get: srcDesc.get,
        set: mark(function src(v) {
          const img = this;
          const target = absolute(v);
          if (!/[?#=]|\d{6}/.test(target)) return _apply(_setSrc, img, [v]); // sin datos en la URL
          const r = check({ kind: 'img', url: target, method: 'GET', body: { type: 'none' } });
          if (r === 'allow') return _apply(_setSrc, img, [v]);
          r.then((x) => { if (x === 'allow') _apply(_setSrc, img, [v]); });
          return undefined;
        }, 'src'),
      });
    }
    const EP = win.Element && win.Element.prototype;
    if (EP && EP.setAttribute && IMGP) {
      const _setAttr = EP.setAttribute;
      EP.setAttribute = mark(function setAttribute(name, value) {
        if (tag(this) === '[object HTMLImageElement]' && _String(name).toLowerCase() === 'src') {
          const target = absolute(value);
          if (/[?#=]|\d{6}/.test(target)) {
            const el = this;
            const args = arguments;
            const r = check({ kind: 'img', url: target, method: 'GET', body: { type: 'none' } });
            if (r !== 'allow') { r.then((x) => { if (x === 'allow') _apply(_setAttr, el, args); }); return undefined; }
          }
        }
        return _apply(_setAttr, this, arguments);
      }, 'setAttribute');
    }

    // ── form.submit() desde JS: no dispara el evento submit, lo usan muchos kits ──
    const FP = win.HTMLFormElement && win.HTMLFormElement.prototype;
    if (FP && FP.submit) {
      const _submit = FP.submit;
      FP.submit = mark(function submit() {
        if (checkForm(this, 'submit()')) return undefined; // el mundo aislado lo reenvía si procede
        return _apply(_submit, this, arguments);
      }, 'submit');
    }

    // ── formularios dentro de Shadow DOM: el evento submit no cruza la frontera ──
    // Ojo: MouseEvent.relatedTarget se «retargetea» al host cuando el form vive en un shadow root,
    // así que aquí no podemos pasar la referencia. Leemos el form con getters guardados al inicio.
    if (EP && EP.attachShadow && FP) {
      const _attach = EP.attachShadow;
      const _elements = _getOwnPropertyDescriptor(FP, 'elements').get;
      const _getAttribute = EP.getAttribute;
      const _hasAttribute = EP.hasAttribute;
      const _requestSubmit = FP.requestSubmit;
      const replaying = new _WeakSet();
      const readShadowForm = (form, submitter) => {
        const entries = [];
        for (const el of _apply(_elements, form, [])) {
          const type = _String(el.type || '').toLowerCase();
          if (!el.name || el.disabled || type === 'file' || type === 'button' || type === 'reset' || type === 'image') continue;
          if (type === 'submit') { if (el === submitter) entries.push([el.name, el.value, 'submitter']); continue; }
          if ((type === 'checkbox' || type === 'radio') && !el.checked) continue;
          entries.push([el.name, _String(el.value), type]);
        }
        const action = submitter && _apply(_hasAttribute, submitter, ['formaction']) ? _apply(_getAttribute, submitter, ['formaction']) : _apply(_getAttribute, form, ['action']);
        return { url: absolute(action == null || action === '' ? document.URL : action), entries };
      };
      EP.attachShadow = mark(function attachShadow() {
        const root = _apply(_attach, this, arguments);
        try {
          _apply(_addEventListener, root, ['submit', (ev) => {
            const form = ev.target;
            if (tag(form) !== '[object HTMLFormElement]') return;
            if (replaying.has(form)) { replaying.delete(form); return; }
            const submitter = ev.submitter || null;
            const { url, entries } = readShadowForm(form, submitter);
            const v = check({ kind: 'form-shadow', url, method: 'POST', body: { type: 'form', entries } });
            if (v === 'allow') return;
            _apply(_preventDefault, ev, []);
            _apply(_stopImmediatePropagation, ev, []);
            v.then((r) => {
              if (r !== 'allow') return;
              replaying.add(form);
              try { _apply(_requestSubmit, form, submitter ? [submitter] : []); } catch (_) { replaying.delete(form); }
            });
          }, true]);
        } catch (_) { /* nada */ }
        return root;
      }, 'attachShadow');
    }

    // ── iframes same-origin: parcheamos su realm en cuanto alguien lo toca ──
    const IFP = win.HTMLIFrameElement && win.HTMLIFrameElement.prototype;
    for (const prop of ['contentWindow', 'contentDocument']) {
      const d = IFP && _getOwnPropertyDescriptor(IFP, prop);
      if (!d || !d.get) continue;
      const _get = d.get;
      _defineProperty(IFP, prop, {
        configurable: true, enumerable: d.enumerable,
        get: mark(function () {
          const v = _apply(_get, this, []);
          try {
            const w = prop === 'contentWindow' ? v : v && v.defaultView;
            if (w) install(w);
          } catch (_) { /* cross-origin */ }
          return v;
        }, prop),
      });
    }
  }

  install(W);
})();
