/*
 * DNS Shield DLP — espacio de nombres compartido.
 *
 * Todos los módulos del motor son scripts clásicos (sin import/export) para que
 * el mismo archivo corra en tres lugares sin build:
 *   1. el content script en el mundo aislado (manifest → content_scripts.js),
 *   2. el service worker (importScripts),
 *   3. Node, para pruebas y para la evaluación contra datos reales (require).
 */
(function (root) {
  'use strict';
  if (!root.DNSShield) {
    Object.defineProperty(root, 'DNSShield', {
      value: { version: '1.0.0', data: {} },
      writable: false,
      enumerable: false,
      configurable: false,
    });
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DNSShield;
})(typeof globalThis !== 'undefined' ? globalThis : this);
