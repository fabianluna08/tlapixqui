/*
 * El aviso: un solo componente, tres estados. Rojo y verde se ven iguales salvo el color:
 * es una sola regla con dos resultados.
 *
 * Blindaje contra la página:
 *   - Shadow DOM cerrado: los scripts de la página no lo leen ni lo manipulan.
 *   - <dialog>.showModal(): vive en la «top layer», ningún z-index de la página lo tapa.
 *   - «Enviar de todos modos» solo acepta clics con event.isTrusted y se habilita a los 900 ms
 *     (anti clickjacking / doble clic).
 *   - Si la página borra o esconde el aviso, vuelve. Y el envío sigue detenido de todos modos.
 *   - El dato siempre aparece enmascarado: solo los últimos 4 caracteres.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  const COLORS = { block: '#F2555A', warn: '#F5A524', pass: '#2FBF71' };
  const TITLES = { block: 'BLOQUEADO', warn: 'REVISA ANTES DE ENVIAR', pass: 'ENVÍO REVISADO' };

  const SHIELD = '<svg viewBox="0 0 64 64" width="26" height="26" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M32 4 54 12v18c0 15-10 25-22 30C20 55 10 45 10 30V12z"/>' +
    '<path d="M38 21h7v22h-7" stroke-linecap="round"/>' +
    '<rect x="19" y="27" width="11" height="10" rx="2" fill="currentColor" stroke="none"/></svg>';

  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .sans { font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
  .mono { font-family: ui-monospace, "SFMono-Regular", "JetBrains Mono", Menlo, Consolas, monospace; }
  dialog { padding: 0; border: 0; background: transparent; max-width: calc(100vw - 32px); overflow: visible; }
  dialog::backdrop { background: rgba(6, 9, 13, .62); backdrop-filter: blur(2px); }
  .toast { position: fixed; inset: 16px 16px auto auto; margin: 0; padding: 0; border: 0; background: transparent; overflow: visible; }
  .card { width: 540px; max-width: 100%; color: #E6EDF3; background: #0E1116; border: 1px solid rgba(255,255,255,.09);
          border-radius: 16px; box-shadow: 0 24px 70px rgba(0,0,0,.55); overflow: hidden; position: relative; }
  .toast .card { width: 440px; }
  .bar { height: 5px; background: var(--c); }
  .body { padding: 18px 22px 20px; }
  .head { display: flex; align-items: center; gap: 10px; color: var(--c); }
  .brand { color: #8B949E; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; font-weight: 600; flex: 1; }
  .tag { font-size: 12px; font-weight: 700; padding: 4px 8px; border-radius: 6px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent);
         border: 1px solid color-mix(in srgb, var(--c) 40%, transparent); letter-spacing: .04em; }
  h1 { margin: 14px 0 6px; font-size: 28px; line-height: 1.1; font-weight: 800; letter-spacing: .01em; color: var(--c); }
  .toast h1 { font-size: 20px; margin-top: 10px; }
  .reason { margin: 0 0 14px; font-size: 15px; line-height: 1.45; color: #C9D1D9; }
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin: 0 0 14px; }
  .chip { font-size: 12.5px; padding: 5px 8px; border-radius: 8px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.08); white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .chip.data { font-weight: 600; }
  .chip.signal { color: var(--c); border-color: color-mix(in srgb, var(--c) 45%, transparent); background: color-mix(in srgb, var(--c) 10%, transparent); }
  .arrow { color: #6E7681; font-size: 12px; }
  .calc { font-size: 14px; padding: 9px 12px; border-left: 3px solid var(--c); background: rgba(255,255,255,.04); border-radius: 0 8px 8px 0; margin: 0 0 10px; color: #E6EDF3; }
  .meta { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: #8B949E; margin: 0 0 4px; }
  .meta b { color: #C9D1D9; font-weight: 600; }
  .notes { margin: 8px 0 0; padding: 0; list-style: none; font-size: 12.5px; color: #8B949E; }
  .notes li::before { content: "› "; color: var(--c); }
  .actions { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
  button { font: inherit; cursor: pointer; border-radius: 10px; border: 1px solid transparent; }
  .primary { flex: 1; padding: 12px 16px; font-size: 15px; font-weight: 700; color: #0E1116; background: var(--c); }
  .primary:focus-visible, .secondary:focus-visible, .equal:focus-visible { outline: 2px solid #E6EDF3; outline-offset: 2px; }
  .secondary { padding: 8px 10px; font-size: 12.5px; color: #8B949E; background: transparent; border-color: rgba(255,255,255,.10); }
  .secondary[disabled] { opacity: .45; cursor: default; }
  .equal { flex: 1; padding: 11px 14px; font-size: 15px; font-weight: 700; color: #E6EDF3; background: rgba(255,255,255,.07); border-color: rgba(255,255,255,.14); }
  .equal.go { color: #0E1116; background: var(--c); }
  .equal[disabled] { opacity: .45; cursor: default; }
  .close { width: 26px; height: 26px; margin-left: 2px; color: #8B949E; background: transparent; font-size: 18px; line-height: 1; padding: 0; }
  .ribbon { font-size: 11.5px; font-weight: 700; letter-spacing: .06em; color: #0E1116; background: #E6EDF3; padding: 5px 22px; text-transform: uppercase; }
  .progress { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--c); animation: shrink linear forwards; }
  @keyframes shrink { from { width: 100%; } to { width: 0%; } }
  @media (prefers-reduced-motion: reduce) { .progress { animation: none; } }
  `;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let current = null;      // aviso modal (rojo/ámbar/demo)
  let currentToast = null; // aviso verde no modal

  /**
   * show(model, handlers) → { close() }
   * model: { state, demo, reason, chips[{text,kind}], calc, compliance, meta[{k,v}], notes[], canOverride, autoCloseMs, toast }
   */
  function show(model, handlers) {
    handlers = handlers || {};
    const toast = !!model.toast;
    if (toast && currentToast) currentToast.close('replaced');
    if (!toast && current) current.close('replaced');
    const state = model.state;
    const color = COLORS[state];
    const host = document.createElement('dnss-shield-overlay');
    const shadow = host.attachShadow({ mode: 'closed' });
    const tagHtml = model.tag ? `<span class="tag mono">${esc(model.tag)}</span>` : '';
    const chips = (model.chips || []).map((c, i) =>
      (i ? '<span class="arrow">→</span>' : '') + `<span class="chip ${c.kind || ''} ${c.kind === 'data' || c.kind === 'dest' ? 'mono' : 'sans'}" title="${esc(c.title || c.text)}">${esc(c.text)}</span>`).join('');
    const meta = (model.meta || []).map((m) => `<span>${esc(m.k)} <b>${esc(m.v)}</b></span>`).join('');
    const notes = (model.notes || []).map((n) => `<li>${esc(n)}</li>`).join('');
    const L = model.labels || {};
    let actions = '';
    if (state === 'block') {
      actions = `<button class="primary sans" data-act="cancel" autofocus>${esc(L.cancel || 'Cancelar envío')}</button>` +
        (model.canOverride !== false ? `<button class="secondary sans" data-act="send" disabled>${esc(L.send || 'Enviar de todos modos')}</button>` : '');
    } else if (state === 'warn') {
      actions = `<button class="equal sans" data-act="cancel" autofocus>${esc(L.cancel || 'Cancelar')}</button><button class="equal go sans" data-act="send" disabled>${esc(L.send || 'Enviar')}</button>`;
    }
    shadow.innerHTML = `<style>${CSS}</style>
      <${toast ? 'div popover="manual" class="toast"' : 'dialog'} role="${state === 'pass' ? 'status' : 'alertdialog'}" aria-labelledby="t" aria-describedby="r" style="--c:${color}">
        <div class="card sans">
          <div class="bar"></div>
          ${model.demo ? '<div class="ribbon sans">Modo demo · no se envió nada</div>' : ''}
          <div class="body">
            <div class="head">${SHIELD}<span class="brand">Tlapixqui</span>${tagHtml}${state === 'pass' ? '<button class="close sans" data-act="close" aria-label="Cerrar">×</button>' : ''}</div>
            <h1 id="t">${esc(model.title || TITLES[state])}</h1>
            <p class="reason" id="r">${esc(model.reason)}</p>
            <div class="chips">${chips}</div>
            ${model.calc ? `<div class="calc mono">${esc(model.calc)}</div>` : ''}
            <div class="meta">${model.compliance ? `<span><b>${esc(model.compliance)}</b></span>` : ''}${meta}</div>
            ${notes ? `<ul class="notes">${notes}</ul>` : ''}
            ${actions ? `<div class="actions">${actions}</div>` : ''}
          </div>
          ${model.autoCloseMs ? `<div class="progress" style="animation-duration:${model.autoCloseMs}ms"></div>` : ''}
        </div>
      </${toast ? 'div' : 'dialog'}>`;

    const box = shadow.querySelector(toast ? '.toast' : 'dialog');
    let closed = false;
    let observer = null;
    let timer = null;

    const finish = (why) => {
      if (closed) return;
      closed = true;
      if (observer) observer.disconnect();
      if (timer) clearTimeout(timer);
      try { toast ? box.hidePopover() : box.close(); } catch (_) { /* nada */ }
      host.remove();
      if (current && current.host === host) current = null;
      if (currentToast && currentToast.host === host) currentToast = null;
      if (why === 'send' && handlers.onSend) handlers.onSend();
      else if (why !== 'send' && handlers.onCancel) handlers.onCancel(why);
    };

    shadow.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('button[data-act]');
      if (!btn) return;
      if (!e.isTrusted) return; // la página no puede «hacer clic» por la persona
      if (btn.disabled) return;
      finish(btn.dataset.act);
    });
    if (!toast) box.addEventListener('cancel', (e) => { e.preventDefault(); finish('cancel'); });

    const mount = () => {
      (document.documentElement || document).appendChild(host);
      host.setAttribute('style', 'display:block !important; position:static !important; visibility:visible !important; opacity:1 !important; pointer-events:auto !important;');
      try {
        if (toast) box.showPopover();
        else if (!box.open) box.showModal();
      } catch (_) {
        box.setAttribute('open', '');
      }
    };
    mount();

    // Habilitar el botón de enviar después de 900 ms
    setTimeout(() => { for (const b of shadow.querySelectorAll('button[data-act="send"]')) b.disabled = false; }, 900);

    // Si la página quita o esconde el aviso, lo devolvemos
    if (!toast) {
      observer = new MutationObserver(() => {
        if (closed) return;
        const de = document.documentElement;
        if (de && de.hasAttribute('inert')) de.removeAttribute('inert');
        if (!host.isConnected || !box.open || host.getAttribute('style').indexOf('display:block') === -1) {
          if (!host.isConnected) mount();
          else { host.setAttribute('style', 'display:block !important; position:static !important; visibility:visible !important; opacity:1 !important; pointer-events:auto !important;'); if (!box.open) try { box.showModal(); } catch (_) { /* nada */ } }
          if (handlers.onTamper) handlers.onTamper();
        }
      });
      observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'hidden', 'inert', 'class'] });
    }

    if (model.autoCloseMs) timer = setTimeout(() => finish('timeout'), model.autoCloseMs);

    const handle = { host, close: finish };
    if (toast) currentToast = handle; else current = handle;
    return handle;
  }

  NS.overlay = { show, COLORS, TITLES, SHIELD };
})(typeof globalThis !== 'undefined' ? globalThis : this);
