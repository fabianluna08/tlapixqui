/*
 * Riesgo del destino: la señal más alta que dispare, explicada en una frase.
 *
 *   1.0  lista de amenazas (ejemplo del equipo, Phishing.Database; OpenPhish solo si hubiera permiso)
 *   0.9  imita una marca (contiene el nombre, typo, homógrafo, punycode, subdominio)
 *   0.7  parece generado por algoritmo (DGA)  ·  envía a una IP pública
 *   0.6  hosting de contenido de usuarios (github.io, netlify.app, Google Forms…)
 *   0.5  envía sin cifrar (http)  ·  dominio internacionalizado sin marca
 *   0.4  desconocido, sin otras señales
 *   0.1  popular (top-N)
 *   0.0  marca verificada · procesador de pagos · gobierno (.gob.mx) · tu propia máquina
 *
 * Todo se evalúa sobre el dominio registrable (eTLD+1), salvo lo que por naturaleza vive en el
 * hostname (subdominios que usan el nombre de una marca, hosting por ruta como Google Forms).
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  const D = NS.data;

  const R = {
    threat: 1.0, impersonation: 0.9, exfil: 0.9, insecureOfficial: 0.7, dga: 0.7, ip: 0.7, hosting: 0.6, insecure: 0.5, idn: 0.5,
    unknown: 0.4, intranet: 0.2, popular: 0.1, verified: 0.0, processor: 0.0, gov: 0.0, local: 0.0,
  };

  // Nombre corto para la línea de cálculo («CLABE 0.9 × imitación 0.9 = 0.81»)
  const SHORT = {
    threat: 'lista de amenazas', impersonation: 'imitación', insecureOfficial: 'oficial sin cifrar', exfil: 'canal de exfiltración', dga: 'DGA', ip: 'IP directa',
    hosting: 'hosting de usuarios', insecure: 'sin cifrar', idn: 'punycode', unknown: 'desconocido',
    intranet: 'red interna', popular: 'popular', verified: 'verificado', processor: 'procesador de pagos',
    gov: 'gobierno', local: 'tu equipo', policyAllow: 'permitido por política', policyBlock: 'bloqueado por política',
  };

  let IX = null;
  function index() {
    if (IX) return IX;
    const official = new Map();
    const tokens = [];
    const labels = [];
    for (const b of D.brands || []) {
      for (const d of b.domains) {
        official.set(d, b);
        const p = NS.psl.parse(d);
        if (p.registrable !== d) continue; // p. ej. bancodelbienestar.fintech.gob.mx: lo cubre la regla de gobierno
        const label = p.registrable.slice(0, p.registrable.length - p.suffix.length - 1);
        labels.push({ label, sk: NS.idn.skeleton(label), brand: b, domain: d });
      }
      for (const t of b.tokens || []) tokens.push({ t, sk: NS.idn.skeleton(t), brand: b, short: false });
      for (const t of b.short || []) tokens.push({ t, sk: NS.idn.skeleton(t), brand: b, short: true });
    }
    const hostingHosts = [];
    const hostingPaths = [];
    for (const h of D.userHosting || []) {
      const slash = h.indexOf('/');
      if (slash === -1) hostingHosts.push(h);
      else hostingPaths.push({ host: h.slice(0, slash), path: h.slice(slash) });
    }
    const threatHosts = new Map();
    for (const h of (D.threatsSample && D.threatsSample.hosts) || []) threatHosts.set(h, D.threatsSample);
    for (const h of (D.threatsOpenPhish && D.threatsOpenPhish.hosts) || []) threatHosts.set(h, D.threatsOpenPhish);
    IX = {
      official, tokens, labels, hostingHosts, hostingPaths, threatHosts,
      threatUrls: (D.threatsOpenPhish && D.threatsOpenPhish.urls) || [],
      popular: new Set(D.popular && D.popular.list ? D.popular.list.split(',') : []),
      bloom: D.threatFeed ? NS.bloom.load(D.threatFeed) : null,
    };
    return IX;
  }

  // Distancia de Damerau-Levenshtein (versión OSA): banort3 ↔ banorte = 1, bnaorte ↔ banorte = 1
  function osa(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let rowMin = Infinity;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  }

  function typoBudget(len) {
    if (len >= 8) return 2;
    if (len >= 5) return 1;
    return 0;
  }

  function hostingMatch(host, pathname) {
    const ix = index();
    if (/(^|\.)blogspot\.[a-z.]+$/.test(host)) return 'blogspot';
    for (const s of ix.hostingHosts) if (host === s || host.endsWith('.' + s)) return s;
    for (const p of ix.hostingPaths) if ((host === p.host || host.endsWith('.' + p.host)) && pathname.startsWith(p.path)) return p.host + p.path;
    return null;
  }

  function exfilMatch(host, pathname) {
    for (const x of D.exfilSinks || []) {
      if ((host === x.host || host.endsWith('.' + x.host)) && pathname.startsWith(x.path)) return x;
    }
    return null;
  }

  function tokenHit(label, tok) {
    // label: etiqueta ASCII (puede traer guiones/dígitos); tok: { t, sk, short }
    const words = label.split(/[-_0-9]+/).filter(Boolean);
    const skWords = label.split(/[-_]+/).map(NS.idn.skeleton).filter(Boolean);
    if (words.indexOf(tok.t) !== -1 || skWords.indexOf(tok.sk) !== -1) return 'palabra';
    if (tok.short) return null;
    const flat = label.replace(/[-_]/g, '');
    const sk = NS.idn.skeleton(label);
    if (tok.t.length >= 5 && (flat.startsWith(tok.t) || flat.endsWith(tok.t) || sk.startsWith(tok.sk) || sk.endsWith(tok.sk))) return 'borde';
    if (tok.t.length >= 8 && (flat.indexOf(tok.t) !== -1 || sk.indexOf(tok.sk) !== -1)) return 'dentro';
    return null;
  }

  function brandOfficial(b) {
    return b.domains[0];
  }

  /** Busca imitación de marca. Devuelve la primera señal (la más fuerte) o null. */
  function impersonation(host, parsed, isPopular) {
    const ix = index();
    const reg = parsed.registrable;
    const sld = reg.slice(0, reg.length - parsed.suffix.length - 1);
    const subLabels = host === reg ? [] : host.slice(0, host.length - reg.length - 1).split('.');

    // 1) Punycode / homógrafos (en cualquier etiqueta)
    let idnSignal = null;
    for (const l of host.split('.')) {
      if (!/^xn--/.test(l)) continue;
      let uni;
      try { uni = NS.idn.decodeLabel(l.slice(4)); } catch (_) { continue; }
      const sk = NS.idn.skeleton(uni);
      const sc = NS.idn.scripts(uni);
      for (const t of ix.tokens) {
        if (sk === t.sk || (t.sk.length >= 5 && sk.indexOf(t.sk) !== -1)) {
          return { id: 'impersonation', kind: 'homograph', risk: R.impersonation, brand: t.brand,
            chip: 'Homógrafo de ' + brandOfficial(t.brand),
            reason: `«${uni}» usa letras de otro alfabeto que se ven como «${t.t}» (${brandOfficial(t.brand)})` };
        }
      }
      for (const L of ix.labels) {
        if (L.sk.length >= 5 && osa(sk, L.sk, 1) <= 1) {
          return { id: 'impersonation', kind: 'homograph', risk: R.impersonation, brand: L.brand,
            chip: 'Homógrafo de ' + L.domain, reason: `«${uni}» se ve casi igual a «${L.label}» (${L.domain})` };
        }
      }
      if (sc.latin && (sc.cyrillic || sc.greek)) {
        return { id: 'impersonation', kind: 'mixed-script', risk: R.impersonation, chip: 'Mezcla alfabetos',
          reason: `«${uni}» mezcla letras latinas con ${sc.cyrillic ? 'cirílicas' : 'griegas'}: truco típico de homógrafos` };
      }
      if (!idnSignal) idnSignal = { id: 'idn', risk: R.idn, chip: 'Dominio en punycode', reason: `El dominio está en punycode (${l} = «${uni}»)` };
    }
    if (isPopular) return idnSignal;

    // 2) El dominio registrable contiene el nombre de una marca
    for (const t of ix.tokens) {
      const how = tokenHit(sld, t);
      if (how) {
        return { id: 'impersonation', kind: 'contains', risk: R.impersonation, brand: t.brand,
          chip: 'Imita a ' + brandOfficial(t.brand),
          reason: `El dominio contiene «${t.t}» pero no es ${t.brand.domains.slice(0, 2).join(' ni ')}` };
      }
    }

    // 3) Typosquatting: a 1-2 letras de un dominio oficial (calibrado por longitud, misma longitud ±1)
    //    y «se lee igual» cambiando números/letras parecidas (banort3, rnercadolibre).
    const words = [sld.replace(/[-_]/g, '')].concat(sld.split(/[-_]+/));
    for (const L of ix.labels) {
      const budget = typoBudget(L.label.length);
      for (const w of words) {
        if (w.length < 5 || w === L.label) continue;
        if (NS.idn.skeleton(w) === L.sk) {
          return { id: 'impersonation', kind: 'typo', risk: R.impersonation, brand: L.brand, chip: 'Imita a ' + L.domain,
            reason: `«${w}» se lee igual que «${L.label}» (${L.domain}) cambiando números o letras parecidas` };
        }
        if (!budget || Math.abs(w.length - L.label.length) > 1) continue;
        const dist = osa(w, L.label, budget);
        if (dist <= budget) {
          return { id: 'impersonation', kind: 'typo', risk: R.impersonation, brand: L.brand,
            chip: 'Imita a ' + L.domain,
            reason: `«${reg}» está a ${dist} ${dist === 1 ? 'letra' : 'letras'} de ${L.domain}` };
        }
      }
    }

    // 4) Marca en un subdominio de otro dominio: banorte.com.secure-login.xyz
    if (subLabels.length) {
      const left = subLabels.join('.');
      for (const [dom, b] of ix.official) {
        if (left === dom || left.endsWith('.' + dom) || left.indexOf(dom + '.') === 0 || left.indexOf(dom) !== -1) {
          return { id: 'impersonation', kind: 'subdomain', risk: R.impersonation, brand: b, chip: 'Imita a ' + dom,
            reason: `Usa «${dom}» como subdominio, pero el dominio real es ${reg}` };
        }
      }
      for (const l of subLabels) {
        for (const t of ix.tokens) {
          if (tokenHit(l, t)) {
            return { id: 'impersonation', kind: 'subdomain', risk: R.impersonation, brand: t.brand,
              chip: 'Imita a ' + brandOfficial(t.brand),
              reason: `El subdominio «${l}» usa el nombre de ${t.brand.name}, pero el dominio real es ${reg}` };
          }
        }
      }
    }
    return idnSignal;
  }

  function threatLookup(host, reg, pathname) {
    const ix = index();
    const chain = [];
    let h = host;
    while (h && h.length >= reg.length) {
      chain.push(h);
      const dot = h.indexOf('.');
      if (dot === -1) break;
      h = h.slice(dot + 1);
    }
    for (const c of chain) {
      const src = ix.threatHosts.get(c);
      if (src) return { source: src.source, date: src.date || null, match: c, exact: true };
    }
    const full = host + pathname.replace(/\/+$/, '');
    for (const u of ix.threatUrls) if (full === u || full.startsWith(u + '/')) return { source: D.threatsOpenPhish.source, date: D.threatsOpenPhish.date, match: u, exact: true };
    if (ix.bloom) {
      for (const c of chain) {
        if (NS.bloom.has(ix.bloom, c)) return { source: D.threatFeed.source, date: D.threatFeed.date, match: c, exact: false, n: D.threatFeed.n, p: D.threatFeed.p };
      }
    }
    return null;
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getMonth()];
    return `${d.getDate()} ${m} ${d.getFullYear()}`;
  }

  function hostMatches(host, reg, list) {
    if (!list || !list.length) return null;
    for (const raw of list) {
      const d = String(raw).toLowerCase().trim().replace(/^\*\./, '');
      if (d && (host === d || host.endsWith('.' + d) || reg === d)) return d;
    }
    return null;
  }

  function isPrivateIPv4(h) {
    const o = h.split('.').map(Number);
    return o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168) || (o[0] === 169 && o[1] === 254);
  }

  /**
   * evaluate(urlDestino, { pageUrl, policy }) →
   *   { url, host, registrable, display, risk, signal, signals[], lab, verified }
   */
  function evaluate(dest, opts) {
    opts = opts || {};
    const policy = opts.policy || {};
    let u;
    try { u = new URL(dest, opts.pageUrl || undefined); } catch (_) {
      const s = { id: 'unknown', risk: R.unknown, chip: 'Destino ilegible', reason: 'No se pudo leer la dirección de destino' };
      return { url: String(dest), host: '', registrable: '', display: String(dest).slice(0, 40), risk: s.risk, signal: s, signals: [s] };
    }
    let host = u.hostname.toLowerCase().replace(/\.$/, '');
    let lab = false;
    // Alias de laboratorio: banorte-seguro.example.localhost se evalúa como banorte-seguro.example,
    // pero el tráfico real va a 127.0.0.1. Nunca sale de la máquina.
    if (/\.localhost$/.test(host) && host.split('.').length >= 3) { host = host.slice(0, -'.localhost'.length); lab = true; }
    const out = { url: u.href, host, registrable: host, display: host, lab, signals: [], verified: false, protocol: u.protocol };
    const add = (s) => { out.signals.push(s); return s; };

    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      add({ id: 'unknown', risk: R.unknown, chip: 'Protocolo ' + u.protocol, reason: `El destino usa ${u.protocol} en lugar de una página web` });
      return finish(out);
    }

    // Tu propia máquina / red interna / IP pública
    const bareHost = host.replace(/^\[|\]$/g, '');
    if (!lab && (host === 'localhost' || /^127\./.test(bareHost) || bareHost === '::1')) {
      add({ id: 'local', risk: R.local, chip: 'Tu propio equipo', reason: 'El destino es tu propio equipo (localhost): el dato no sale de la máquina' });
      return finish(out);
    }
    const parsed = NS.psl.parse(host);
    if (parsed.ip) {
      const t = threatLookup(bareHost, bareHost, u.pathname || '/');
      if (t) add({ id: 'threat', risk: R.threat, chip: 'En lista de amenazas', reason: `${bareHost} aparece en ${t.source}${t.date ? ' del ' + fmtDate(t.date) : ''}` });
      if (NS.psl.isIPv4(bareHost) && isPrivateIPv4(bareHost)) add({ id: 'intranet', risk: R.intranet, chip: 'Red interna', reason: `Envía a ${bareHost}, una dirección de red interna` });
      else add({ id: 'ip', risk: R.ip, chip: 'IP directa', reason: `Envía a la IP ${bareHost} en lugar de a un dominio: los sitios legítimos casi nunca lo hacen` });
      return finish(out);
    }
    const reg = parsed.registrable;
    if (!reg) {
      // El nombre completo es un sufijo público (p. ej. httpbin.org o un servicio que reparte subdominios):
      // no hay un dueño único al que atribuirlo.
      add({ id: 'unknown', risk: R.unknown, chip: 'Dominio desconocido', reason: `${host} es un servicio compartido sin un dueño identificable, y ninguna lista lo conoce` });
      return finish(out);
    }
    out.registrable = reg;
    out.display = reg;
    out.unicode = NS.idn.toUnicode(reg);

    // Política administrada primero: es la palabra del administrador.
    const blocked = hostMatches(host, reg, policy.blockDomains);
    if (blocked) { add({ id: 'policyBlock', risk: 1.0, chip: 'Bloqueado por política', reason: `Tu organización bloquea ${blocked}` }); return finish(out); }
    // Tu lista personal: bloquear gana sobre cualquier permiso (siempre es más prudente).
    const myBlocked = hostMatches(host, reg, policy.myBlock);
    if (myBlocked) { add({ id: 'policyBlock', risk: 1.0, chip: 'Bloqueado por ti', reason: `Tú agregaste ${myBlocked} a tus sitios bloqueados`, personal: true }); return finish(out); }
    const allowed = hostMatches(host, reg, policy.allowDomains);
    if (allowed) { add({ id: 'policyAllow', risk: 0, chip: 'Permitido por política', reason: `Tu organización permite ${allowed}` }); out.verified = true; return finish(out); }
    const myAllowed = hostMatches(host, reg, policy.myAllow);
    if (myAllowed) { add({ id: 'policyAllow', risk: 0, chip: 'Sitio de confianza', reason: `Tú marcaste ${myAllowed} como sitio de confianza`, personal: true }); out.verified = true; return finish(out); }

    const ix = index();
    const threat = threatLookup(host, reg, u.pathname || '/');
    if (threat) {
      const when = threat.date ? ` del ${fmtDate(threat.date)}` : '';
      add({ id: 'threat', risk: R.threat, chip: 'En lista de amenazas',
        reason: threat.exact
          ? `${threat.match} aparece en ${threat.source}${when}`
          : `${threat.match} coincide con la lista de ${threat.n.toLocaleString('es-MX')} dominios de ${threat.source}${when} (filtro de Bloom, error 1 en ${Math.round(1 / threat.p).toLocaleString('es-MX')})` });
    }

    const exfil = exfilMatch(host, u.pathname || '/');
    if (exfil) {
      add({ id: 'exfil', risk: exfil.risk || R.exfil, chip: 'Canal de exfiltración',
        reason: `El dato va directo a ${exfil.name} (${host}): así sacan los datos los kits de phishing` });
    }
    const hosting = exfil ? null : hostingMatch(host, u.pathname || '/');
    const brand = ix.official.get(reg);
    const processor = D.paymentProcessors && D.paymentProcessors[reg];
    const govSuffix = Object.keys(D.restrictedSuffixes || {}).find((s) => reg.endsWith('.' + s));

    // Dominio oficial pero sin cifrar: el nombre es el correcto, pero sin HTTPS nada garantiza que del otro lado
    // esté el banco (DNS envenenado, Wi-Fi público, proxy). Un banco o el SAT nunca piden datos por http.
    const officialName = brand ? brand.name : processor || (govSuffix ? 'un dominio .' + govSuffix : null);
    if (!threat && !hosting && !exfil && officialName && u.protocol === 'http:' && !lab) {
      add({ id: 'insecureOfficial', risk: R.insecureOfficial, chip: 'Oficial sin cifrar',
        reason: `${reg} es de ${officialName}, pero la conexión no está cifrada (http): alguien en la red, por ejemplo con un DNS falso o un Wi-Fi público, podría estar haciéndose pasar por él` });
      return finish(out);
    }
    if (!threat && !hosting && !exfil) {
      if (brand) { out.verified = true; add({ id: 'verified', risk: R.verified, chip: 'Dominio verificado', reason: `${reg} es el dominio oficial de ${brand.name}` }); return finish(out); }
      if (processor) { out.verified = true; add({ id: 'processor', risk: R.processor, chip: 'Procesador de pagos', reason: `${reg} es ${processor}, un procesador de pagos reconocido` }); return finish(out); }
      if (govSuffix) { out.verified = true; add({ id: 'gov', risk: R.gov, chip: 'Dominio de gobierno', reason: `Los dominios .${govSuffix} solo los puede registrar el gobierno` }); return finish(out); }
    }

    const isPopular = ix.popular.has(reg);
    const imp = impersonation(host, parsed, isPopular);
    if (imp) add(imp);

    if (hosting) {
      add({ id: 'hosting', risk: R.hosting, chip: 'Hosting de usuarios',
        reason: `En ${hosting} cualquier persona puede publicar un sitio: popular no es lo mismo que seguro` });
    }

    if (!isPopular && !brand && !processor) {
      const sld = reg.slice(0, reg.length - parsed.suffix.length - 1);
      const c = NS.dga && NS.dga.classify(sld);
      if (c && c.dga) add({ id: 'dga', risk: R.dga, chip: 'Parece generado por algoritmo', reason: c.reason, features: { entropy: +c.f.entropy.toFixed(2), digitRatio: +c.f.digitRatio.toFixed(2), rarePairs: c.f.rarePairs, pairs: c.f.pairs } });
    }

    if (u.protocol === 'http:' && !lab) add({ id: 'insecure', risk: R.insecure, chip: 'Sin cifrar (http)', reason: 'El formulario envía por http: el dato viaja sin cifrar y cualquiera en la red lo puede leer' });

    if (!out.signals.length) {
      if (isPopular) add({ id: 'popular', risk: R.popular, chip: 'Sitio popular', reason: `${reg} está entre los ${ix.popular.size.toLocaleString('es-MX')} sitios más visitados` });
      else add({ id: 'unknown', risk: R.unknown, chip: 'Dominio desconocido', reason: `Ninguna lista conoce ${reg} y no tiene otras señales` });
    }
    return finish(out);
  }

  function finish(out) {
    out.signals.sort((a, b) => b.risk - a.risk);
    out.signal = out.signals[0];
    out.risk = out.signal.risk;
    out.signal.short = out.signal.personal
      ? (out.signal.id === 'policyBlock' ? 'bloqueado por ti' : 'de confianza')
      : SHORT[out.signal.id] || out.signal.id;
    return out;
  }

  NS.reputation = { evaluate, impersonation, osa, hostingMatch, exfilMatch, threatLookup, fmtDate, RISK: R, SHORT, _reset: () => { IX = null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.reputation;
})(typeof globalThis !== 'undefined' ? globalThis : this);
