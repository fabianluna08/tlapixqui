/*
 * Lista de amenazas de ejemplo (nivel base). Dominios .example (RFC 2606): nunca existen.
 * La lista real empaquetada vive en threats-openphish.js y threats-feed.js.
 */
(function (root) {
  'use strict';
  root.DNSShield.data.threatsSample = {
    source: 'Lista de ejemplo del equipo',
    hosts: [
      'sat-devoluciones.example',
      'imss-citas-pagos.example',
      'paqueteria-retenida.example',
      'cobro-cfe-urgente.example',
      'premio-telcel.example',
    ],
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
