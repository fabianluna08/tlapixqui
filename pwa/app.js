/* Interfaz de la PWA. La lógica vive en linkcheck.js y en el motor (engine/). */
/* global navigator, location, history */
(function () {
  'use strict';
  const NS = globalThis.DNSShield;
  const L = NS.linkcheck;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  const EXAMPLES = [
    ['Banco falso', 'BBVA: Tu cuenta fue bloqueada por seguridad. Verifica tu identidad en https://bbva-mx-seguridad.com/login antes de 24 h.'],
    ['Subdominio engañoso', 'Citibanamex: detectamos un cargo no reconocido por $8,450. Cancélalo en http://citibanamex.com.secure-login.xyz/cancelar'],
    ['Paquete retenido', 'Correos de México: tu paquete está retenido por falta de pago de envío ($32). Paga en correos-mx-paquete.top/rastreo'],
    ['Premio con acortador', '¡Felicidades! Ganaste un premio Telcel. Reclámalo aquí: bit.ly/3xYz'],
    ['Trampa con @', 'Actualiza tus datos: https://bbva.mx@bbva-verifica.xyz/login'],
    ['Mensaje legítimo', 'SAT: consulta tu constancia de situación fiscal en https://www.sat.gob.mx/aplicacion/53027/genera-tu-constancia-de-situacion-fiscal'],
  ];

  // ───────── resultado ─────────
  function hostLine(r) {
    // «bbva.com.mx-verifica.xyz» → «bbva.com.» atenuado + «mx-verifica.xyz» resaltado: el dominio real es lo que cuenta.
    const p = el('p', 'host mono');
    const h = r.host;
    const reg = r.registrable;
    const i = reg && h.endsWith(reg) ? h.length - reg.length : -1;
    if (i > 0) { p.append(el('span', 'dim', h.slice(0, i)), el('b', null, reg)); } else p.append(el('b', null, h));
    let rest = '';
    try { const u = new URL(r.href); rest = (u.pathname === '/' ? '' : u.pathname) + (u.search ? '?…' : ''); } catch (_) { /* nada */ }
    if (rest) p.append(el('span', 'dim', rest.length > 40 ? rest.slice(0, 40) + '…' : rest));
    return p;
  }

  function card(r) {
    const a = el('article', 'card v-' + r.verdict);
    a.append(el('div', 'bar'));
    const body = el('div', 'body');
    const head = el('div', 'head');
    head.append(el('span', 'verdict', r.title), el('span', 'domain', r.display));
    body.append(head, hostLine(r), el('p', 'reason', r.reason));
    if (r.notes.length) {
      const ul = el('ul', 'notes');
      for (const n of r.notes) ul.append(el('li', null, n));
      body.append(ul);
    }
    body.append(el('p', 'advice', r.advice));
    const chips = el('div', 'chips');
    for (const s of r.signals.slice(0, 4)) chips.append(el('span', 'chip', s.chip));
    body.append(chips);
    if (r.verdict === 'safe' || r.verdict === 'ok' || r.verdict === 'caution') {
      const open = el('a', 'btn ' + (r.verdict === 'caution' ? 'ghost' : ''), r.verdict === 'caution' ? 'Abrir de todos modos' : 'Abrir');
      open.href = r.href;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      const row = el('div', 'row');
      row.append(open);
      body.append(row);
    }
    a.append(body);
    return a;
  }

  function show(text) {
    const out = $('results');
    out.textContent = '';
    const t = String(text || '').trim();
    if (!t) return;
    const res = L.checkText(t);
    if (!res.links.length) {
      const b = el('div', 'box muted', 'No encontramos enlaces en el texto. Pega el mensaje completo o solo la dirección.');
      out.append(b);
      return;
    }
    if (res.links.length > 1) out.append(el('p', 'summary', `${res.links.length} enlaces en el mensaje; el más riesgoso va primero.`));
    for (const n of res.messageNotes) out.append(el('p', 'msgnote', n));
    for (const r of res.links) out.append(card(r));
    out.firstElementChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ───────── entrada ─────────
  $('form').addEventListener('submit', (e) => { e.preventDefault(); show($('input').value); });
  $('clear').addEventListener('click', () => { $('input').value = ''; $('results').textContent = ''; $('input').focus(); });
  $('paste').addEventListener('click', async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) { $('input').value = t; show(t); return; }
    } catch (_) { /* sin permiso */ }
    $('input').focus();
    $('results').textContent = '';
    $('results').append(el('div', 'box muted', 'No pudimos leer el portapapeles. Mantén presionado el cuadro de texto y elige «Pegar».'));
  });

  const ex = $('examples');
  for (const [label, text] of EXAMPLES) {
    const b = el('button', 'example');
    b.type = 'button';
    b.append(el('b', null, label), el('span', null, text));
    b.addEventListener('click', () => { $('input').value = text; show(text); });
    ex.append(b);
  }

  // ───────── datos y frescura de las listas ─────────
  const D = NS.data;
  const fmt = (n) => Number(n || 0).toLocaleString('es-MX');
  const parts = [];
  if (D.threatFeed) parts.push(`${fmt(D.threatFeed.n)} dominios de phishing`);
  if (D.brands) parts.push(`${D.brands.length} marcas mexicanas vigiladas`);
  const date = (D.threatFeed && D.threatFeed.date) || (D.threatsOpenPhish && D.threatsOpenPhish.date);
  if (date) parts.push('listas del ' + NS.reputation.fmtDate(date));
  $('data').textContent = parts.join(' · ');
  if (date) {
    const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
    if (days > 30) {
      $('stale').textContent = `Las listas tienen ${fmt(days)} días: el phishing más nuevo no está en ellas (las imitaciones de marca sí se detectan).`;
      $('stale').hidden = false;
    }
  }

  // ───────── llegada por «Compartir» (share target) ─────────
  $('loading').hidden = false;
  setTimeout(() => {
    try { NS.reputation.evaluate('https://calentamiento.example/'); } catch (_) { /* nada */ }
    $('loading').hidden = true;
    const q = new URLSearchParams(location.search);
    const shared = ['title', 'text', 'url'].map((k) => q.get(k) || '').filter(Boolean).join(' ');
    if (shared) {
      $('input').value = shared;
      show(shared);
      // El mensaje compartido no se queda en el historial ni en la URL.
      history.replaceState(null, '', location.pathname);
    }
  }, 0);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* sin caché: funciona igual en línea */ });
  }
})();
