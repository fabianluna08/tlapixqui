/*
 * Revisión de enlaces para el teléfono: el mismo motor de reputación de la extensión, con la
 * pregunta cambiada. En la extensión se pregunta «¿dejo salir este dato hacia allá?»; aquí,
 * «¿abro este enlace que me llegó por SMS o WhatsApp?». Como no hay dato, el veredicto sale
 * solo del destino, y se agregan las trampas propias de un mensaje: acortadores, «usuario@»
 * delante del dominio y frases de presión.
 *
 * Script clásico como el resto del motor: corre igual en el navegador y en Node (pruebas).
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  // Acortadores: esconden el destino real y no se pueden expandir sin red.
  const SHORTENERS = new Set([
    'bit.ly', 'bitly.com', 'tinyurl.com', 'cutt.ly', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'rebrand.ly',
    'shorturl.at', 'acortar.link', 'rb.gy', 't.ly', 's.id', 'tiny.cc', 'v.gd', 'qrco.de', 'shorturl.com',
    'bl.ink', 'buff.ly', 'lnkd.in', 'adf.ly', 'shor.by', 'u.to', 'x.gd', 'tny.sh', 'surl.li', 'urlz.fr',
  ]);

  const DANGER = new Set(['threat', 'impersonation', 'exfil', 'policyBlock']);
  const SAFE = new Set(['verified', 'processor', 'gov', 'policyAllow']);

  const VERDICTS = {
    danger: { title: 'PELIGRO', advice: 'No lo abras. Si ya diste datos, llama a tu banco al número que viene en tu tarjeta y cambia tus contraseñas.' },
    suspicious: { title: 'SOSPECHOSO', advice: 'No escribas ahí contraseñas, NIP, tarjeta ni CLABE.' },
    caution: { title: 'PRECAUCIÓN', advice: 'No lo conocemos. Si te pide datos de banco o contraseñas, mejor entra tú escribiendo la dirección oficial.' },
    ok: { title: 'SITIO CONOCIDO', advice: 'Es un sitio muy visitado, pero eso no garantiza que esta página sea segura. No des datos de banco si no los esperabas.' },
    safe: { title: 'SITIO OFICIAL', advice: 'Es el dominio oficial. Aun así: tu banco nunca te pide NIP, contraseñas ni códigos por mensaje.' },
  };
  const RANK = { safe: 0, ok: 1, caution: 2, suspicious: 3, danger: 4 };

  // Frases típicas de mensajes fraudulentos (presión, premio, bloqueo, paquete retenido).
  const PRESSURE = /bloquead|suspendid|desactivad|verifica|confirma tus datos|actualiza tus datos|premio|ganaste|ganador|urgente|[uú]ltimo aviso|inmediato|reembolso|devoluci[oó]n|paquete.{0,20}(retenido|pendiente|detenido)|retenido|cargo no reconocido|compra no reconocida|evita (el )?cobro|24 ?h/i;

  let TLDS = null;
  function knownTld(tld) {
    if (!TLDS) {
      TLDS = new Set();
      for (const r of String(NS.data.psl || '').split(',')) if (r && r.indexOf('.') === -1 && r[0] !== '!' && r[0] !== '*') TLDS.add(r);
    }
    return TLDS.has(tld);
  }

  const LINK_RE = /(?<![@\w.\-/])(?:https?:\/\/[^\s<>"'«»]+|www\.[^\s<>"'«»]+|(?:[a-z0-9¡-￿](?:[a-z0-9¡-￿-]*[a-z0-9¡-￿])?\.)+[a-z¡-￿]{2,24}(?::\d{2,5})?(?:[/?#][^\s<>"'«»]*)?)/gi;

  /** Saca los enlaces de un texto libre (un SMS completo, un mensaje de WhatsApp…). */
  function extractLinks(text, max) {
    const out = [];
    const seen = new Set();
    const s = String(text || '');
    let m;
    LINK_RE.lastIndex = 0;
    while ((m = LINK_RE.exec(s)) && out.length < (max || 6)) {
      const raw = m[0].replace(/[).,;:!?»"'\]]+$/, '');
      const withScheme = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
      let u;
      try { u = new URL(withScheme); } catch (_) { continue; }
      if (!/^https?:\/\//i.test(raw)) {
        // Sin «https://» exigimos un dominio de primer nivel real, para no tomar «archivo.pdf» o «Sr.Juan».
        const tld = u.hostname.split('.').pop();
        if (!knownTld(tld)) continue;
      }
      if (seen.has(u.href)) continue;
      seen.add(u.href);
      out.push({ raw, href: u.href });
    }
    return out;
  }

  /** Veredicto para un enlace. */
  function check(href) {
    let u;
    try { u = new URL(/^https?:\/\//i.test(href) ? href : 'https://' + href); } catch (_) {
      return { href, verdict: 'caution', title: 'ENLACE ILEGIBLE', reason: 'No se pudo leer la dirección.', advice: VERDICTS.caution.advice, notes: [], signals: [] };
    }
    const rep = NS.reputation.evaluate(u.href);
    const notes = [];
    let verdict;
    const id = rep.signal.id;
    if (DANGER.has(id)) verdict = 'danger';
    else if (rep.risk >= 0.6) verdict = 'suspicious';
    else if (SAFE.has(id)) verdict = 'safe';
    else if (id === 'popular') verdict = 'ok';
    else verdict = 'caution';

    let reason = rep.signal.reason || '';
    if (id === 'exfil') reason = reason.replace(/^El dato va directo a/, 'El enlace va directo a');
    if (id === 'insecure') reason = 'La página no usa cifrado (http): lo que escribas viaja a la vista de cualquiera en la red';
    if (id === 'ip') reason = `El enlace abre la IP ${u.hostname} en lugar de un dominio: los sitios legítimos casi nunca lo hacen`;
    let title = VERDICTS[verdict].title;

    const host = u.hostname.toLowerCase();
    const reg = rep.registrable || host;
    if (SHORTENERS.has(reg) || SHORTENERS.has(host)) {
      if (RANK[verdict] < RANK.caution) verdict = 'caution';
      title = 'ENLACE ACORTADO';
      reason = `${reg} esconde a dónde lleva realmente el enlace, y sin abrirlo no se puede saber`;
      notes.push('Los mensajes de bancos y del gobierno casi nunca usan enlaces acortados');
    }

    // «https://bbva.mx@sitio-falso.xyz» se lee como bbva.mx, pero abre sitio-falso.xyz
    if (u.username || u.password) {
      if (RANK[verdict] < RANK.suspicious) { verdict = 'suspicious'; title = VERDICTS.suspicious.title; }
      notes.unshift(`Trampa: el enlace empieza con «${decodeURIComponent(u.username)}», pero en realidad abre ${reg}`);
    }

    const shown = rep.unicode && rep.unicode !== rep.registrable ? rep.unicode : reg;
    if (rep.unicode && rep.unicode !== rep.registrable) notes.push(`Con letras especiales se ve como «${rep.unicode}»; su nombre real es ${rep.registrable}`);
    if (u.protocol === 'http:' && id !== 'insecure' && !rep.lab) notes.push('La página no usa cifrado (http)');

    return {
      href: u.href, host, registrable: reg, display: shown, verdict, title, reason,
      advice: VERDICTS[verdict].advice, notes,
      signals: rep.signals.map((s) => ({ id: s.id, chip: s.chip, risk: s.risk })),
      risk: rep.risk,
    };
  }

  /** Revisa un texto completo: enlaces + señales del propio mensaje. */
  function checkText(text) {
    const links = extractLinks(text).map((l) => Object.assign(check(l.href), { raw: l.raw }));
    links.sort((a, b) => RANK[b.verdict] - RANK[a.verdict]);
    const messageNotes = [];
    const hasLinks = links.length > 0;
    const t = String(text || '');
    // Las frases se buscan en el mensaje sin los enlaces: «bbva-verifica.xyz» no es una frase de presión.
    let prose = t;
    for (const l of links) prose = prose.split(l.raw).join(' ');
    if (PRESSURE.test(prose) && hasLinks) messageNotes.push('El mensaje usa frases típicas de fraude: urgencia, bloqueo, premio o reembolso');
    try {
      const found = NS.detectors ? NS.detectors.scanText(t) : [];
      if (found.length) messageNotes.push(`El mensaje incluye un dato sensible (${found.map((f) => f.label).join(', ')}): no lo reenvíes`);
    } catch (_) { /* nada */ }
    return { links, messageNotes, worst: hasLinks ? links[0].verdict : null };
  }

  NS.linkcheck = { extractLinks, check, checkText, SHORTENERS, VERDICTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.linkcheck;
})(typeof globalThis !== 'undefined' ? globalThis : this);
