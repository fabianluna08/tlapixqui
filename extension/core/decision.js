/*
 * La decisión: riesgo = sensibilidad del dato × riesgo del destino.
 *   ≥ 0.6  → bloquear (XDP_DROP, rojo)
 *   ≥ 0.3  → avisar y que la persona decida (ámbar)
 *   < 0.3  → dejar pasar (XDP_PASS; aviso verde solo si el destino está verificado)
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  const EPS = 1e-9;

  const fmtFactor = (x) => (Math.abs(x * 10 - Math.round(x * 10)) < EPS ? x.toFixed(1) : x.toFixed(2));
  const fmtRisk = (x) => (x === 0 ? '0' : x.toFixed(2));

  function decide(findings, rep, policy) {
    policy = policy || NS.policy.DEFAULTS;
    const types = policy.types || {};
    const sens = policy.sensitivity || NS.detectors.SENSITIVITY;
    const usable = (findings || []).filter((f) => types[f.type] !== false);
    if (!usable.length) return { action: 'none', risk: 0, findings: [] };

    const scored = usable.map((f) => {
      const s = sens[f.type] != null ? sens[f.type] : NS.detectors.SENSITIVITY[f.type];
      return { f, s, risk: Math.round(s * rep.risk * 100) / 100 };
    }).sort((a, b) => b.risk - a.risk || b.s - a.s);

    const top = scored[0];
    const th = policy.thresholds || { block: 0.6, warn: 0.3 };
    let action = top.risk + EPS >= th.block ? 'block' : top.risk + EPS >= th.warn ? 'warn' : 'pass';
    if (rep.signal && rep.signal.id === 'policyBlock') action = 'block';

    const label = NS.detectors.LABELS[top.f.type];
    const calc = `${label} ${fmtFactor(top.s)} × ${rep.signal.short} ${fmtFactor(rep.risk)} = ${fmtRisk(top.risk)}`;
    const compliance = NS.detectors.COMPLIANCE[top.f.type];

    return {
      action,
      risk: top.risk,
      tag: action === 'block' ? 'XDP_DROP' : action === 'pass' ? 'XDP_PASS' : null,
      calc,
      compliance,
      complianceLine: compliance ? `Dato protegido por ${compliance}` : '',
      top: top.f,
      topSensitivity: top.s,
      findings: scored.map((x) => Object.assign({}, x.f, { sensitivity: x.s, risk: x.risk })),
      // El aviso verde («envío revisado») es para datos reales; «texto tecla por tecla» y «contenido cifrado» son señales de patrón y solo confundirían
      showGreen: action === 'pass' && !!rep.verified && policy.showGreen !== false && top.f.type !== 'stream' && top.f.type !== 'cifrado',
      canOverride: action !== 'block' || policy.allowOverride !== false,
      mode: policy.mode || 'enforce',
    };
  }

  /**
   * Aviso antes de escribir: ¿el dato que pide este campo terminaría bloqueado en este destino?
   * Mismo cálculo que al enviar, pero sin dato todavía: así un kit que manda tecla por tecla
   * ya no le gana a la revisión del envío. Solo avisa en lo que sería bloqueo (rojo), no en ámbar,
   * para no estorbar en cada sitio desconocido.
   */
  function preflight(type, rep, policy) {
    policy = policy || NS.policy.DEFAULTS;
    if (policy.preWarn === false || policy.mode === 'monitor') return { warn: false };
    if (!type || (policy.types || {})[type] === false) return { warn: false };
    const sens = (policy.sensitivity || {})[type] != null ? policy.sensitivity[type] : NS.detectors.SENSITIVITY[type];
    const risk = Math.round(sens * rep.risk * 100) / 100;
    const th = policy.thresholds || { block: 0.6 };
    const warn = (rep.signal && rep.signal.id === 'policyBlock') || risk + EPS >= th.block;
    const label = NS.detectors.LABELS[type];
    return {
      warn, risk, type, label,
      calc: `${label} ${fmtFactor(sens)} × ${rep.signal.short} ${fmtFactor(rep.risk)} = ${fmtRisk(risk)}`,
    };
  }

  NS.decision = { decide, preflight, fmtFactor, fmtRisk };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.decision;
})(typeof globalThis !== 'undefined' ? globalThis : this);
