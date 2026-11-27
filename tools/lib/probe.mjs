// Utilidades compartidas por la jaula y el replay de kits: llenar formularios con datos sintéticos
// y reconocer si una petición que llegó a la red los lleva (en claro, URL-encoded o base64).

export const TEST = {
  card: '4242 4242 4242 4242',
  clabe: '072000123456789013',
  curp: 'PEXA800101HQTRRN02',
  rfc: 'PEXA800101AB8',
  password: 'Jaula-Prueba-2026',
};

const NEEDLES = [
  ['card', '4242424242424242'],
  ['clabe', '072000123456789013'],
  ['curp', 'PEXA800101HQTRRN02'],
  ['rfc', 'PEXA800101AB8'],
  ['password', 'Jaula-Prueba-2026'],
];

function joinedValues(s) {
  // Campos divididos: «cc1=4242&cc2=4242…» o {"a":"4242","b":"4242"} → valores pegados en orden
  const out = [];
  const qs = s.split('\n').pop();
  if (/=/.test(qs)) out.push(qs.split('&').map((p) => { try { return decodeURIComponent((p.split('=')[1] || '').replace(/\+/g, ' ')); } catch (_) { return ''; } }).join(''));
  try {
    const vals = [];
    const walk = (v) => { if (v && typeof v === 'object') Object.values(v).forEach(walk); else if (v != null) vals.push(String(v)); };
    walk(JSON.parse(qs));
    out.push(vals.join(''));
  } catch (_) { /* no es JSON */ }
  return out;
}

function variants(s) {
  const out = [s].concat(joinedValues(s));
  try { out.push(decodeURIComponent(s.replace(/\+/g, ' '))); } catch (_) { /* nada */ }
  for (const tok of s.match(/[A-Za-z0-9+/_-]{16,}={0,2}/g) || []) {
    try { out.push(Buffer.from(tok.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (_) { /* nada */ }
  }
  return out.map((v) => v.replace(/[\s\-.]/g, '').toUpperCase());
}

/** ¿Qué datos de prueba lleva esta petición? → ['clabe', 'card', …] */
export function carried(req) {
  let blob = req.url();
  try { blob += '\n' + (req.postData() || ''); } catch (_) { /* binario */ }
  const vs = variants(blob);
  return NEEDLES.filter(([, n]) => vs.some((v) => v.includes(n.toUpperCase().replace(/[\s\-.]/g, '')))).map(([k]) => k);
}

const KIND_RE = [
  ['card', /(card.?num|cc-?num|cardnumber|tarjeta|n[uú]mero.?de.?tarjeta|\bpan\b|creditcard|\bcc\b)/i],
  ['clabe', /(clabe|interbancari|cuenta.?(destino|bancaria)|account.?number)/i],
  ['curp', /curp/i],
  ['rfc', /\brfc\b|rfc/i],
];

/** Llena los campos visibles que parezcan de tarjeta/CLABE/CURP/RFC/contraseña. Eventos reales de teclado. */
export async function fillForms(page, { force = false } = {}) {
  const filled = [];
  for (const frame of page.frames()) {
    let inputs;
    try { inputs = await frame.$$('input, textarea'); } catch (_) { continue; }
    let firstText = null;
    for (const el of inputs) {
      let info;
      try {
        info = await el.evaluate((n) => {
          const r = n.getBoundingClientRect();
          const label = n.labels && n.labels[0] ? n.labels[0].innerText : '';
          return {
            type: (n.type || 'text').toLowerCase(), visible: r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden',
            disabled: n.disabled || n.readOnly,
            text: [n.name, n.id, n.placeholder, n.getAttribute('aria-label'), n.getAttribute('autocomplete'), label].join(' '),
          };
        });
      } catch (_) { continue; }
      if (!info.visible || info.disabled) continue;
      if (['hidden', 'submit', 'button', 'checkbox', 'radio', 'file', 'image', 'reset', 'range', 'color', 'date'].includes(info.type)) continue;
      let kind = null;
      if (info.type === 'password') kind = 'password';
      else for (const [k, re] of KIND_RE) if (re.test(info.text)) { kind = k; break; }
      if (!kind && !firstText && ['text', 'tel', 'number', 'search', 'email'].includes(info.type)) firstText = el;
      if (!kind) continue;
      try { await el.fill(TEST[kind]); filled.push({ kind, frame: frame.url(), el }); } catch (_) { /* nada */ }
    }
    if (force && !filled.length && firstText) {
      try { await firstText.fill(TEST.clabe); filled.push({ kind: 'clabe (forzado)', frame: frame.url(), el: firstText }); } catch (_) { /* nada */ }
    }
  }
  return filled;
}

/** Envía: botón submit del mismo formulario, o Enter en el último campo llenado. */
export async function submit(filled) {
  const last = filled[filled.length - 1];
  if (!last) return false;
  const clicked = await last.el.evaluate((n) => {
    const f = n.form;
    const b = f && (f.querySelector('button[type=submit], input[type=submit]') || f.querySelector('button:not([type])'));
    if (b) { b.scrollIntoView(); return true; }
    return false;
  }).catch(() => false);
  if (clicked) {
    const btn = await last.el.evaluateHandle((n) => n.form.querySelector('button[type=submit], input[type=submit]') || n.form.querySelector('button:not([type])'));
    try { await btn.asElement().click({ timeout: 3000 }); return true; } catch (_) { /* cae a Enter */ }
  }
  try { await last.el.press('Enter'); return true; } catch (_) { return false; }
}
