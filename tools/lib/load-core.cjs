// Carga el motor de la extensión en Node, en el mismo orden que el manifest.
// Lo que se mide en las pruebas y en la evaluación es exactamente lo que corre en Chrome.
const path = require('path');
const fs = require('fs');

const EXT = path.join(__dirname, '..', '..', 'extension');

const CORE_ORDER = [
  'core/ns.js',
  'data/clabe-banks.js',
  'data/brands.js',
  'data/hosting.js',
  'core/normalize.js',
  'core/detectors.js',
  'core/netscan.js',
  'core/psl.js',
  'core/idn.js',
  'core/bloom.js',
  'core/stream.js',
  'core/update-key.js',
  'core/update.js',
];

const BACKGROUND_DATA = [
  'data/psl-data.js',
  'data/popular.js',
  'data/threats-sample.js',
  'data/threats-feed.js',
  'data/dga-model.js',
  'core/dga.js',
  'core/reputation.js',
  'core/policy.js',
  'core/decision.js',
];

function load(opts = {}) {
  const files = CORE_ORDER.concat(opts.coreOnly ? [] : BACKGROUND_DATA);
  for (const f of files) {
    const p = path.join(EXT, f);
    if (opts.skipMissing && !fs.existsSync(p)) continue;
    require(p);
  }
  return globalThis.DNSShield;
}

module.exports = { load, EXT, CORE_ORDER, BACKGROUND_DATA };
