/* global chrome */
'use strict';

const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);
const fmt = (n) => Number(n || 0).toLocaleString('es-MX');

const MODE_TEXT = {
  enforce: ['PROTEGIENDO', 'Detiene y avisa según el riesgo del destino.'],
  monitor: ['MODO SOMBRA', 'Solo mide: no detiene nada. Útil para medir falsos positivos con uso real.'],
  demo: ['MODO DEMO', 'Muestra el veredicto y nunca envía nada, ni a destinos confiables.'],
};
const TYPE_LABEL = { card: 'Tarjeta', clabe: 'CLABE', curp: 'CURP', rfc: 'RFC', password: 'Contraseña', nss: 'NSS', ine: 'INE' };
const STALE_DAYS = 30;

let lastStatus = null;

// Igual que NS.policy.cleanDomain (el popup no carga el motor)
function cleanDomain(s) {
  let d = String(s || '').trim().toLowerCase();
  d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^\*\./, '').replace(/\.$/, '');
  return /^[a-z0-9¡-￿-]+(\.[a-z0-9¡-￿-]+)+$/.test(d) && d.length < 254 ? d : '';
}

function daysSince(iso) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : null;
}

function renderStale(d, up) {
  const ages = [d.feed && daysSince(d.feed.date), d.openphish && daysSince(d.openphish.date)].filter((x) => x != null);
  const box = $('stale');
  if (!ages.length || Math.min(...ages) <= STALE_DAYS) { box.hidden = true; return; }
  const age = Math.min(...ages);
  box.textContent = '';
  if (up && up.auto) {
    box.append(`⚠ Las listas de amenazas tienen ${fmt(age)} días y no se han podido actualizar. Los sitios de phishing nuevos no aparecen en ellas. Se reintenta solo; si persiste, revisa tu conexión.`);
  } else if (up) {
    box.append(`⚠ Las listas de amenazas tienen ${fmt(age)} días y la actualización automática está apagada. Actívala abajo, en «Datos empaquetados».`);
  } else {
    box.append(`⚠ Las listas de amenazas tienen ${fmt(age)} días. Los sitios de phishing nuevos no aparecen en ellas.`);
  }
  box.hidden = false;
}

function renderLists(p) {
  const locked = p.allowPersonalLists === false;
  $('lists-lock').hidden = !locked;
  for (const id of ['mysite-domain', 'add-allow', 'add-block']) $(id).disabled = locked;
  const ul = $('mylists');
  ul.textContent = '';
  const rows = (p.myAllow || []).map((d) => ({ d, k: 'myAllow' })).concat((p.myBlock || []).map((d) => ({ d, k: 'myBlock' })));
  for (const r of rows) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.k === 'myAllow' ? 'var(--green)' : 'var(--red)';
    dot.title = r.k === 'myAllow' ? 'De confianza' : 'Bloqueado';
    const dom = document.createElement('span');
    dom.className = 'dom';
    dom.textContent = r.d;
    const x = document.createElement('button');
    x.textContent = '×';
    x.title = 'Quitar';
    x.setAttribute('aria-label', 'Quitar ' + r.d);
    x.disabled = locked;
    x.addEventListener('click', () => removeSite(r.k, r.d));
    li.append(dot, dom, x);
    ul.appendChild(li);
  }
}

function msg(text, err) {
  const m = $('mysite-msg');
  m.textContent = text;
  m.className = 'help' + (err ? ' err' : '');
  m.hidden = !text;
}

async function saveLists(myAllow, myBlock) {
  await send({ type: 'settings', settings: { myAllow, myBlock } });
  await refresh();
}

async function removeSite(k, d) {
  const p = lastStatus.policy;
  const a = (p.myAllow || []).filter((x) => !(k === 'myAllow' && x === d));
  const b = (p.myBlock || []).filter((x) => !(k === 'myBlock' && x === d));
  await saveLists(a, b);
  msg('');
}

let pendingTrust = null;
async function addSite(kind) {
  const d = cleanDomain($('mysite-domain').value);
  if (!d) { msg('Escribe un dominio, por ejemplo mibanco.com', true); return; }
  const p = lastStatus.policy;
  if (kind === 'allow' && pendingTrust !== d) {
    // Confiar en un sitio que ya parece peligroso pide un segundo clic.
    const r = await send({ type: 'evaluate', url: 'https://' + d + '/' });
    if (r && r.risk >= 0.6 && r.signal && r.signal.id !== 'policyBlock') {
      pendingTrust = d;
      $('add-allow').classList.add('confirm');
      $('add-allow').textContent = '¿Seguro?';
      msg(`Cuidado: ${r.signal.reason}. Si de verdad es tuyo, da clic otra vez en «¿Seguro?».`, true);
      return;
    }
  }
  pendingTrust = null;
  $('add-allow').classList.remove('confirm');
  $('add-allow').textContent = 'Confiar';
  const a = (p.myAllow || []).filter((x) => x !== d);
  const b = (p.myBlock || []).filter((x) => x !== d);
  if (kind === 'allow') a.push(d); else b.push(d);
  await saveLists(a, b);
  msg(kind === 'allow' ? `${d} quedó como sitio de confianza.` : `${d} quedó bloqueado: cualquier dato sensible hacia allá se detiene.`);
}

$('add-allow').addEventListener('click', () => addSite('allow'));
$('add-block').addEventListener('click', () => addSite('block'));
$('mysite').addEventListener('submit', (e) => { e.preventDefault(); addSite('allow'); });
$('mysite-domain').addEventListener('input', () => {
  pendingTrust = null;
  $('add-allow').classList.remove('confirm');
  $('add-allow').textContent = 'Confiar';
  msg('');
});

// Con activeTab, al abrir el popup sabemos el sitio de la pestaña actual.
try {
  chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
    const u = tabs && tabs[0] && tabs[0].url;
    if (u && /^https?:/.test(u)) {
      let h = new URL(u).hostname.replace(/^www\./, '');
      if (/\.localhost$/.test(h) && h.split('.').length >= 3) h = h.slice(0, -'.localhost'.length);
      if (cleanDomain(h)) $('mysite-domain').value = h;
    }
  }).catch(() => {});
} catch (_) { /* sin pestaña */ }

function render(st) {
  lastStatus = st;
  const p = st.policy;
  const [pill, help] = MODE_TEXT[p.mode] || MODE_TEXT.enforce;
  const status = $('status');
  status.textContent = pill;
  status.className = 'pill ' + p.mode;
  $('mode-help').textContent = help;
  const locked = (p.managedKeys || []).includes('mode');
  $('lock').hidden = !locked;
  for (const b of document.querySelectorAll('.seg button')) {
    b.setAttribute('aria-checked', String(b.dataset.mode === p.mode));
    b.disabled = locked;
  }
  const c = st.counters || {};
  for (const k of ['checked', 'pass', 'warn', 'block', 'override', 'cancel', 'prewarn']) $('c-' + k).textContent = fmt(c[k]);
  renderLists(p);
  renderStale(st.data, st.update);
  renderUpdate(st);
  $('since').textContent = c.since ? 'desde ' + new Date(c.since).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) : '';
  const types = $('types');
  types.textContent = '';
  for (const [t, label] of Object.entries(TYPE_LABEL)) {
    const n = (c.byType || {})[t] || 0;
    const s = document.createElement('span');
    s.innerHTML = `${label} <b></b>`;
    s.querySelector('b').textContent = fmt(n);
    types.appendChild(s);
  }
  const d = st.data;
  const items = [];
  if (d.openphish) items.push(`OpenPhish: <b>${fmt(d.openphish.n)}</b> entradas · lista del ${d.openphish.label}`);
  if (d.feed) items.push(`${d.feed.source}: <b>${fmt(d.feed.n)}</b> dominios · ${d.feed.label}`);
  if (d.popular) items.push(`Populares: <b>${fmt(d.popular.n)}</b> (${d.popular.source})`);
  items.push(`Marcas mexicanas vigiladas: <b>${d.brands}</b>`);
  if (d.dga) items.push(`DGA: detecta <b>${Math.round(d.dga.tprOverall * 100)}%</b> de 25 familias con <b>${(d.dga.fprAllLegit * 100).toFixed(2)}%</b> de falsos positivos`);
  $('data').innerHTML = items.map((i) => `<li>${i}</li>`).join('');
  $('version').textContent = 'v' + st.version;
}

function renderUpdate(st) {
  const u = st.update || {};
  const box = $('auto-update');
  box.checked = !!u.auto;
  box.disabled = (st.policy.managedKeys || []).includes('autoUpdate');
  const line = $('update-status');
  const ago = (t) => { const m = Math.floor((Date.now() - t) / 60000); return m < 2 ? 'hace un momento' : m < 90 ? `hace ${m} min` : m < 2880 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
  if (box.disabled) line.textContent = 'Lo fija tu administrador.';
  else if (!u.auto) line.textContent = 'Apagado: solo rige la lista que trae la extensión.';
  else if (u.lastError) line.textContent = 'No se pudo actualizar la última vez; se usa la lista que ya había. Se reintenta solo.';
  else if (u.lastOk) line.textContent = 'Última revisión ' + ago(u.lastOk) + '.';
  else line.textContent = 'Aún no se ha revisado.';
  line.classList.toggle('err', !!u.lastError && !!u.auto);
}

document.getElementById('auto-update').addEventListener('change', async (e) => {
  await send({ type: 'settings', settings: { autoUpdate: e.target.checked } });
  if (e.target.checked) await send({ type: 'update-now' });
  refresh();
});

async function refresh() {
  render(await send({ type: 'status' }));
}

document.querySelector('.seg').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-mode]');
  if (!b || b.disabled) return;
  await send({ type: 'settings', settings: { mode: b.dataset.mode } });
  refresh();
});

$('reset').addEventListener('click', async () => { await send({ type: 'reset-counters' }); refresh(); });

$('export').addEventListener('click', () => {
  if (!lastStatus) return;
  const payload = {
    exportedAt: new Date().toISOString(),
    version: lastStatus.version,
    mode: lastStatus.policy.mode,
    counters: lastStatus.counters,
    note: 'Solo totales. No incluye datos, dominios ni historial.',
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tlapixqui-contador-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('probe').addEventListener('submit', async (e) => {
  e.preventDefault();
  let v = $('probe-url').value.trim();
  if (!v) return;
  if (!/^[a-z]+:\/\//i.test(v)) v = 'https://' + v;
  const r = await send({ type: 'evaluate', url: v });
  const out = $('probe-out');
  const color = r.risk >= 0.6 ? 'var(--red)' : r.risk >= 0.3 ? 'var(--amber)' : 'var(--green)';
  out.style.setProperty('--c', color);
  out.innerHTML = '<div class="risk"></div><p></p>';
  out.querySelector('.risk').textContent = `${r.display} · riesgo del destino ${r.risk.toFixed(1)} · ${r.signal.chip}`;
  out.querySelector('p').textContent = r.signal.reason;
  out.hidden = false;
});

refresh();
