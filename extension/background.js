/*
 * Service worker: reputación + decisión + contador. Aquí viven los datos pesados (PSL, 392 mil
 * dominios en un filtro de Bloom, popularidad, modelo DGA) para no cargarlos en cada frame.
 *
 * Recibe del content script solo tipo de dato + versión enmascarada (····1234), nunca el valor.
 * La única petición de red es la descarga diaria de la lista pública de amenazas (ver «lista firmada» abajo):
 * un archivo estático, sin cookies ni referer, que no lleva nada de lo que escribes ni de lo que visitas.
 */
/* global importScripts, chrome */
importScripts(
  'core/ns.js',
  'data/clabe-banks.js', 'data/brands.js', 'data/hosting.js', 'data/psl-data.js', 'data/popular.js',
  'data/threats-sample.js', 'data/threats-feed.js', 'data/dga-model.js',
  'core/normalize.js', 'core/detectors.js', 'core/netscan.js', 'core/psl.js', 'core/idn.js', 'core/bloom.js', 'core/update-key.js', 'core/update.js', 'core/dga.js',
  'core/reputation.js', 'core/policy.js', 'core/decision.js'
);

const NS = self.DNSShield;

// ───────────── política ─────────────
// chrome.storage.managed puede tardar segundos la primera vez (sin políticas en Linux tarda ~5 s).
// Nunca bloqueamos una decisión esperándolo: se precarga al arrancar y mientras tanto rige lo local.
let policyCache = null;
let managedCache = null;
let managedPromise = null;
let localCache = null;
let localPromise = null;
// Última política administrada que vimos. Se guarda en storage.local y rige desde el arranque mientras
// storage.managed responde (puede tardar segundos): así «allowOverride: false» no se salta en esa ventana.
let snapshotCache = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function loadManaged() {
  if (!managedPromise) {
    managedPromise = chrome.storage.managed.get(null)
      .then((m) => {
        managedCache = m || {};
        policyCache = null;
        // Si el administrador quitó la política, el respaldo también se vacía (no queda una política fantasma).
        if (JSON.stringify(managedCache) !== JSON.stringify(snapshotCache || {})) {
          snapshotCache = managedCache;
          chrome.storage.local.set({ managedSnapshot: managedCache }).catch(() => {});
        }
      })
      .catch(() => { managedCache = snapshotCache || {}; });
  }
  return managedPromise;
}
function loadLocal() {
  if (!localPromise) {
    localPromise = chrome.storage.local.get(['settings', 'managedSnapshot', 'listUpdate', 'listUpdateMeta'])
      .then((r) => {
        if (localCache === null) localCache = r.settings || {};
        if (snapshotCache === null) snapshotCache = r.managedSnapshot || {};
        policyCache = null;
        return applyStoredUpdate(r.listUpdate, r.listUpdateMeta);
      })
      .catch(() => { if (localCache === null) localCache = {}; });
  }
  return localPromise;
}
let waitedForStorage = false;
async function getPolicy() {
  if (policyCache) return policyCache;
  if (!waitedForStorage && (localCache === null || managedCache === null)) {
    await Promise.race([Promise.all([loadLocal(), loadManaged()]), sleep(120)]);
    waitedForStorage = true;
  }
  // Mientras storage.managed no responde, rige el último respaldo conocido (no el vacío).
  const merged = NS.policy.merge(localCache || {}, managedCache || snapshotCache || {});
  if (localCache !== null && managedCache !== null) policyCache = merged;
  return merged;
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'managed') { managedCache = null; managedPromise = null; loadManaged(); }
  if (area === 'local' && changes.settings) localCache = changes.settings.newValue || {};
  if (area === 'managed' || (area === 'local' && changes.settings)) policyCache = null;
});
// Calentar al arrancar: política administrada e índices de reputación (filtro de Bloom, PSL…)
loadManaged();
loadLocal();
setTimeout(() => { try { NS.reputation.evaluate('https://calentamiento.example/'); } catch (_) { /* nada */ } }, 0);

// ───────────── lista firmada (actualización diaria) ─────────────
// El paquete firmado se descarga de una URL fija, se verifica contra las llaves empaquetadas (core/update.js) y se guarda
// completo en storage.local; en cada arranque se vuelve a verificar antes de usarlo. Si algo falla se sigue con la lista
// empaquetada: actualizar nunca deja peor que no actualizar.
const UPDATE_URL = 'https://fabianluna08.github.io/tlapixqui/lista/lista.json';
const CHECK_EVERY_MS = 20 * 3600 * 1000;   // una vez al día (con margen)
const RETRY_AFTER_MS = 2 * 3600 * 1000;    // tras un fallo, reintenta antes
let updateMeta = { lastCheck: 0, lastOk: 0, lastError: null, etag: null, builtAt: null, kid: null };
let updating = null;
// Fecha de la lista que trae el paquete de la extensión. Se fija al cargar, ANTES de aplicar ninguna actualización
// (después NS.data.threatFeed ya es la del paquete descargado, y no sirve como piso contra regresiones).
const PACKAGED_AT = (NS.data.threatFeed && NS.data.threatFeed.date) || null;
// Piso de fecha: un paquete solo se acepta si es estrictamente más nuevo que lo empaquetado y que lo ya aplicado.
const floorAt = () => {
  const a = Date.parse(PACKAGED_AT || 0) || 0;
  const b = Date.parse(updateMeta.builtAt || 0) || 0;
  return new Date(Math.max(a, b)).toISOString();
};

async function applyStoredUpdate(envelope, meta) {
  if (meta && typeof meta === 'object') updateMeta = Object.assign(updateMeta, meta);
  if (typeof envelope !== 'string') return;
  try {
    const { payload, kid } = await NS.update.verifyEnvelope(envelope, { minBuiltAt: new Date(Date.parse(PACKAGED_AT || 0) || 0).toISOString() });
    NS.update.apply(payload);
    updateMeta.builtAt = payload.builtAt;
    updateMeta.kid = kid;
  } catch (e) {
    // Firma inválida o más vieja que lo empaquetado (p. ej. salió una versión nueva de la extensión): se ignora.
    updateMeta.builtAt = null;
    chrome.storage.local.remove(['listUpdate']).catch(() => {});
  }
}

async function checkForUpdate(force) {
  if (updating) return updating;
  const policy = await getPolicy();
  if (policy.autoUpdate === false) return { skipped: 'desactivado' };
  const age = Date.now() - (updateMeta.lastCheck || 0);
  if (!force && age < (updateMeta.lastError ? RETRY_AFTER_MS : CHECK_EVERY_MS)) return { skipped: 'reciente' };
  updating = (async () => {
    updateMeta.lastCheck = Date.now();
    try {
      const got = await NS.update.fetchEnvelope(fetch.bind(self), UPDATE_URL, updateMeta.etag);
      if (got.status === 'nuevo') {
        const { payload, kid } = await NS.update.verifyEnvelope(got.text, { minBuiltAt: floorAt(), current: NS.data.threatFeed });
        NS.update.apply(payload);
        updateMeta.builtAt = payload.builtAt;
        updateMeta.kid = kid;
        updateMeta.etag = got.etag;
        await chrome.storage.local.set({ listUpdate: got.text });
      }
      updateMeta.lastOk = Date.now();
      updateMeta.lastError = null;
      return { ok: true, status: got.status };
    } catch (e) {
      // «rollback» al recibir el mismo paquete de siempre no es un error: no hay nada nuevo.
      updateMeta.lastError = e && e.code === 'rollback' ? null : String((e && e.code) || 'error');
      if (e && e.code === 'rollback') updateMeta.lastOk = Date.now();
      return { ok: false, error: String((e && e.code) || e) };
    } finally {
      updating = null;
      chrome.storage.local.set({ listUpdateMeta: updateMeta }).catch(() => {});
    }
  })();
  return updating;
}
// Al arrancar (con calma, para no competir con la primera página) y de forma oportunista cuando ya toca.
setTimeout(() => { checkForUpdate(false).catch(() => {}); }, 8000);

// ───────────── red de seguridad en la red (webRequest) ─────────────
// El hook de la página (content/main-hook.js) detiene el dato ANTES de que salga, pero no ve lo que hacen los Workers ni los
// service workers de la página, ni cualquier puerta que un atacante adaptativo encuentre. Esta capa mira todas las peticiones
// desde el service worker. LÍMITE HONESTO: en MV3 webRequest solo observa; no puede cancelar. Así que la primera petición YA
// salió. Lo que sí hace: detecta, avisa a la persona («ya salió») y corta lo que siga hacia ese destino.
const NET_TYPES = ['main_frame', 'sub_frame', 'xmlhttprequest', 'ping', 'script', 'image', 'websocket', 'other'];
const NET_MAX_BODY = 256 * 1024;
const NET_APPROVAL_MS = 60 * 1000;
const NET_ALERT_MS = 60 * 1000;
const NET_SETTLE_MS = 150;  // deja llegar el «outcome» de una aprobación antes de decidir que el hook no lo vio
const netApproved = new Map(); // pestaña|host → expira
const netAlerted = new Map();  // pestaña|host → última alerta
const netContained = new Map(); // pestaña|host → ya hay una regla que lo corta (no se repite)
const hostOfUrl = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (_) { return ''; } };
function approvedFor(tabId, dest) { netApproved.set(tabId + '|' + hostOfUrl(dest), Date.now() + NET_APPROVAL_MS); }

function netBody(details) {
  const rb = details.requestBody;
  if (!rb || rb.error) return null;
  if (rb.formData) {
    const entries = [];
    for (const k of Object.keys(rb.formData)) for (const v of rb.formData[k]) entries.push([k, String(v)]);
    return { type: 'form', entries };
  }
  if (rb.raw) {
    let total = 0;
    const parts = [];
    for (const r of rb.raw) {
      if (!r.bytes) continue;
      total += r.bytes.byteLength;
      if (total > NET_MAX_BODY) return null; // demasiado grande para ser un envío de datos; no vale la pena
      parts.push(new Uint8Array(r.bytes));
    }
    if (!parts.length) return null;
    const all = new Uint8Array(total);
    let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    return { type: 'text', text: new TextDecoder('utf-8', { fatal: false }).decode(all) };
  }
  return null;
}

async function netTabs(details) {
  if (details.tabId >= 0) return [details.tabId];
  // Petición de un service worker (sin pestaña): avisar a las pestañas de ese origen
  try {
    if (!details.initiator || !/^https?:/.test(details.initiator)) return [];
    const tabs = await chrome.tabs.query({ url: details.initiator + '/*' });
    return tabs.map((t) => t.id).filter((id) => typeof id === 'number');
  } catch (_) { return []; }
}

async function netContain(details, host) {
  // Corta lo que siga: regla de sesión (se borra al cerrar el navegador). Con pestaña, solo esa pestaña.
  try {
    const condition = { requestDomains: [host] };
    if (details.tabId >= 0) condition.tabIds = [details.tabId];
    await chrome.declarativeNetRequest.updateSessionRules({
      addRules: [{ id: 1 + Math.floor(Math.random() * 2e9), priority: 1, action: { type: 'block' }, condition }],
    });
    return true;
  } catch (_) { return false; }
}

async function netInspect(details) {
  if (!/^(https?|wss?):/.test(details.url)) return;
  if (details.initiator && details.initiator.startsWith('chrome-extension://')) return;
  const body = netBody(details);
  // Camino rápido: sin cuerpo, sin query y sin dígitos largos en la ruta no hay nada que leer (la mayoría de las peticiones)
  if (!body && !/[?#]|\d{6}/.test(details.url)) return;
  const policy = await getPolicy();
  if (policy.networkNet === false || policy.hookNetwork === false || policy.mode === 'demo') return;

  const req = { url: details.url, body };
  const types = policy.types || {};
  const findings = NS.netscan.scanRequest(req, { base: details.url }).filter((f) => types[f.type] !== false);
  if (!findings.length) return;

  await new Promise((r) => setTimeout(r, NET_SETTLE_MS));
  const host = hostOfUrl(details.url);
  const key = details.tabId + '|' + host;
  if ((netApproved.get(key) || 0) > Date.now()) return; // la persona ya lo aprobó con el aviso del hook

  const rep = NS.reputation.evaluate(details.url, { pageUrl: details.initiator, policy });
  const decision = NS.decision.decide(findings.map((f) => ({ type: f.type, value: f.value })), rep, policy);
  const sanitized = sanitizeFindings(findings);
  if (decision.action !== 'block' && decision.action !== 'warn') return;

  if (policy.mode === 'monitor') { count((c) => { c.net = (c.net || 0) + 1; c.netShadow = (c.netShadow || 0) + 1; for (const f of sanitized) bump(c.byType, f.type); }); return; }
  if (decision.action === 'warn') { count((c) => { c.net = (c.net || 0) + 1; c.netWarn = (c.netWarn || 0) + 1; for (const f of sanitized) bump(c.byType, f.type); }); return; }

  // Bloqueo: cortar lo siguiente y avisar (una vez por pestaña y destino)
  let contained = netContained.has(key);
  if (!contained) { contained = await netContain(details, host); if (contained) netContained.set(key, Date.now()); }
  // `net` cuenta peticiones vistas; `netBlock` cuenta incidentes (una vez por pestaña y destino, no por cada petición)
  const isNew = (netAlerted.get(key) || 0) <= Date.now() - NET_ALERT_MS;
  count((c) => { c.net = (c.net || 0) + 1; if (isNew) { c.netBlock = (c.netBlock || 0) + 1; for (const f of sanitized) bump(c.byType, f.type); } });
  if (!isNew) return;
  netAlerted.set(key, Date.now());
  const top = decision.top;
  const shown = sanitized.find((f) => f.type === top.type) || sanitized[0] || { label: NS.detectors.LABELS[top.type], masked: '' };
  const model = {
    state: 'block', title: 'YA SALIÓ', tag: contained ? 'CORTADO LO SIGUIENTE' : null,
    reason: `Esta página mandó ${shown.label} a ${rep.display || host} por un canal que no alcanzamos a detener antes de que saliera. ` +
      `La primera petición ya fue. ${contained ? 'Cortamos lo que siga hacia ese destino. ' : ''}Si era un dato real, cámbialo o avisa a tu banco.`,
    chips: [
      { text: `${shown.label} ${shown.masked}`.trim(), kind: 'data' },
      { text: rep.display || host, kind: 'dest', title: rep.url || host },
      { text: rep.signal.chip, kind: 'signal' },
    ],
    calc: decision.calc, compliance: decision.complianceLine,
    notes: ['Lo detectó la red de seguridad (service worker): la página usó un canal que el aviso previo no ve, como un Worker o un service worker'],
    canOverride: false, labels: { cancel: 'Entendido' },
  };
  for (const tabId of await netTabs(details)) chrome.tabs.sendMessage(tabId, { type: 'net-alert', model }, { frameId: 0 }).catch(() => {});
}

try {
  chrome.webRequest.onBeforeRequest.addListener((d) => { netInspect(d).catch(() => {}); }, { urls: ['<all_urls>'], types: NET_TYPES }, ['requestBody']);
} catch (_) { /* sin permiso webRequest (p. ej. una versión sin él): el hook sigue funcionando solo */ }

// ───────────── contador local (solo totales) ─────────────
const EMPTY = () => ({
  since: new Date().toISOString(), checked: 0, pass: 0, warn: 0, block: 0, none: 0, prewarn: 0,
  override: 0, cancel: 0, demoSend: 0, byType: {}, bySignal: {}, byChannel: {}, byMode: {},
});
let counters = null;
let flushTimer = null;
async function loadCounters() {
  if (counters) return counters;
  try { counters = (await chrome.storage.local.get('counters')).counters || EMPTY(); } catch (_) { counters = EMPTY(); }
  return counters;
}
function bump(obj, key) { obj[key] = (obj[key] || 0) + 1; }
function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => { flushTimer = null; chrome.storage.local.set({ counters }).catch(() => {}); }, 400);
}
async function count(fn) {
  const policy = await getPolicy();
  if (!policy.counters) return;
  await loadCounters();
  fn(counters);
  scheduleFlush();
}

// ───────────── utilidades ─────────────
function displayOf(u) {
  try {
    let h = new URL(u).hostname.toLowerCase();
    if (/\.localhost$/.test(h) && h.split('.').length >= 3) h = h.slice(0, -'.localhost'.length);
    return NS.psl.registrable(h) || h;
  } catch (_) { return ''; }
}

function sanitizeFindings(list) {
  if (!Array.isArray(list)) return [];
  const T = NS.detectors.LABELS;
  return list.slice(0, 20).filter((f) => f && T[f.type]).map((f) => ({
    type: f.type, label: T[f.type], masked: String(f.masked || '').slice(0, 12), detail: String(f.detail || '').slice(0, 60),
    bank: f.bank ? String(f.bank).slice(0, 40) : null,
    via: Array.isArray(f.via) ? f.via.map(String).slice(0, 6) : [],
    fields: Array.isArray(f.fields) ? f.fields.map((x) => String(x).slice(0, 60)).slice(0, 4) : [],
  }));
}

// ───────────── mensajes ─────────────
async function handle(msg, sender) {
  switch (msg && msg.type) {
    case 'decide': {
      const policy = await getPolicy();
      if (Date.now() - (updateMeta.lastCheck || 0) > CHECK_EVERY_MS) checkForUpdate(false).catch(() => {});
      const findings = sanitizeFindings(msg.findings);
      const rep = NS.reputation.evaluate(String(msg.dest || ''), { pageUrl: msg.page, policy });
      const decision = NS.decision.decide(findings, rep, policy);
      count((c) => {
        c.checked++;
        bump(c, decision.action);
        bump(c.byMode, policy.mode);
        bump(c.byChannel, String(msg.channel || 'form'));
        bump(c.bySignal, rep.signal.id);
        for (const f of findings) bump(c.byType, f.type);
      });
      return {
        mode: policy.mode,
        decision,
        page: { display: displayOf(msg.page) },
        rep: {
          url: rep.url, host: rep.host, registrable: rep.registrable, display: rep.unicode && rep.unicode !== rep.registrable ? `${rep.display} (${rep.unicode})` : rep.display,
          lab: rep.lab, verified: rep.verified,
          signal: { id: rep.signal.id, chip: rep.signal.chip, reason: rep.signal.reason, short: rep.signal.short, kind: rep.signal.kind || null },
          signals: rep.signals.map((s) => ({ id: s.id, risk: s.risk, chip: s.chip })),
        },
      };
    }
    case 'config': {
      const policy = await getPolicy();
      return { hookNetwork: policy.hookNetwork, types: policy.types, mode: policy.mode, preWarn: policy.preWarn };
    }
    case 'preflight': {
      // El content script pregunta al enfocar un campo sensible, antes de que haya dato.
      const policy = await getPolicy();
      const type = String(msg.fieldType || '');
      if (!NS.detectors.LABELS[type]) return { warn: false };
      const repDest = NS.reputation.evaluate(String(msg.dest || ''), { pageUrl: msg.page, policy });
      const repPage = NS.reputation.evaluate(String(msg.page || ''), { policy });
      const rep = repPage.risk > repDest.risk ? repPage : repDest;
      const pf = NS.decision.preflight(type, rep, policy);
      if (pf.warn) count((c) => { c.prewarn = (c.prewarn || 0) + 1; bump(c.bySignal, rep.signal.id); });
      return {
        mode: policy.mode, ...pf, canOverride: policy.allowOverride !== false,
        rep: {
          url: rep.url, display: rep.unicode && rep.unicode !== rep.registrable ? `${rep.display} (${rep.unicode})` : rep.display,
          lab: rep.lab, signal: { id: rep.signal.id, chip: rep.signal.chip, reason: rep.signal.reason },
        },
        compliance: NS.detectors.COMPLIANCE[type] ? `Dato protegido por ${NS.detectors.COMPLIANCE[type]}` : '',
      };
    }
    case 'outcome': {
      // La persona aprobó un envío (clic real): la red de seguridad no debe volver a marcar ese destino en esa pestaña un rato.
      if ((msg.outcome === 'override' || msg.outcome === 'demo-send') && sender && sender.tab && msg.dest) approvedFor(sender.tab.id, msg.dest);
      await count((c) => {
        if (msg.outcome === 'override') c.override++;
        else if (msg.outcome === 'cancel') c.cancel++;
        else if (msg.outcome === 'demo-send') c.demoSend++;
        else if (msg.outcome === 'prewarn-continue') c.prewarnContinue = (c.prewarnContinue || 0) + 1;
        else if (msg.outcome === 'prewarn-cancel') c.prewarnCancel = (c.prewarnCancel || 0) + 1;
      });
      return { ok: true };
    }
    case 'status': {
      const policy = await getPolicy();
      const D = NS.data;
      return {
        version: chrome.runtime.getManifest().version,
        policy,
        counters: await loadCounters(),
        update: { auto: policy.autoUpdate !== false, lastCheck: updateMeta.lastCheck, lastOk: updateMeta.lastOk, lastError: updateMeta.lastError, builtAt: updateMeta.builtAt },
        data: {
          openphish: D.threatsOpenPhish ? { n: D.threatsOpenPhish.hosts.length + D.threatsOpenPhish.urls.length, date: D.threatsOpenPhish.date, label: NS.reputation.fmtDate(D.threatsOpenPhish.date) } : null,
          feed: D.threatFeed ? { n: D.threatFeed.n, date: D.threatFeed.date, label: NS.reputation.fmtDate(D.threatFeed.date), source: D.threatFeed.source } : null,
          popular: D.popular ? { n: D.popular.list.split(',').length, source: D.popular.source } : null,
          brands: D.brands.length,
          dga: D.dgaModel ? D.dgaModel.calibration : null,
        },
      };
    }
    case 'settings': {
      await loadLocal();
      const next = Object.assign({}, localCache || {}, NS.policy.sanitize(msg.settings || {}));
      localCache = next;
      policyCache = null;
      await chrome.storage.local.set({ settings: next });
      return { ok: true, policy: await getPolicy() };
    }
    case 'update-now': {
      const r = await checkForUpdate(true);
      return { ok: true, result: r };
    }
    case 'reset-counters': {
      counters = EMPTY();
      await chrome.storage.local.set({ counters });
      return { ok: true };
    }
    case 'evaluate': {
      // Para el popup («¿qué tan riesgoso es este dominio?») y las pruebas.
      const policy = await getPolicy();
      const rep = NS.reputation.evaluate(String(msg.url || ''), { policy });
      return { risk: rep.risk, signal: rep.signal, signals: rep.signals, display: rep.display };
    }
    default:
      return { error: 'mensaje desconocido' };
  }
}

// Avisos de un iframe chico: se muestran en el marco superior y la respuesta vuelve al marco de origen.
// El modelo del aviso lo arma nuestro content script (la página no puede mandar mensajes de la extensión);
// el overlay escapa todo el texto.
const toFrame = (sender, frameId, msg) => chrome.tabs.sendMessage(sender.tab.id, msg, { frameId });
function relay(msg, sender, sendResponse) {
  if (!sender.tab || typeof sender.frameId !== 'number') { sendResponse({ ok: false }); return false; }
  const id = Number(msg.id);
  if (msg.type === 'relay-show') {
    toFrame(sender, 0, { type: 'overlay-show', id, frame: sender.frameId, model: msg.model })
      .then((r) => sendResponse({ ok: !!(r && r.ok) })).catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === 'relay-close') {
    toFrame(sender, 0, { type: 'overlay-close', id, frame: sender.frameId }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }
  // relay-result: lo manda el marco superior; sale hacia el marco que pidió el aviso
  toFrame(sender, Number(msg.frame) || 0, { type: 'relay-result', id, result: msg.result, why: msg.why }).catch(() => {});
  sendResponse({ ok: true });
  return false;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Solo aceptamos mensajes de nuestra propia extensión (content scripts y popup).
  if (sender.id !== chrome.runtime.id) return false;
  if (msg && (msg.type === 'relay-show' || msg.type === 'relay-close' || msg.type === 'relay-result')) return relay(msg, sender, sendResponse);
  handle(msg, sender).then(sendResponse, (e) => sendResponse({ error: String(e && e.message || e) }));
  return true;
});
