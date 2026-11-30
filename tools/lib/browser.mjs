// Abre Chromium con la extensión cargada (para pruebas, video y jaula).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
export const ROOT = path.join(__dirname, '..', '..');
export const EXT = path.join(ROOT, 'extension');

function loadPlaywright() {
  try { return require('playwright'); } catch (_) { /* no está local */ }
  for (const p of ['/opt/npm-tools/node_modules/playwright', path.join(os.homedir(), '.npm-global/lib/node_modules/playwright')]) {
    try { return require(p); } catch (_) { /* siguiente */ }
  }
  throw new Error('Falta Playwright: npm i -D playwright && npx playwright install chromium');
}

// `--edge` (o BROWSER=edge) abre Microsoft Edge instalado en vez del Chromium de Playwright.
export const USE_EDGE = process.argv.includes('--edge') || process.env.BROWSER === 'edge';

export async function launch(opts = {}) {
  const { chromium } = loadPlaywright();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnss-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: USE_EDGE ? 'msedge' : 'chromium',
    headless: opts.headless !== false,
    viewport: opts.viewport || { width: 1280, height: 800 },
    recordVideo: opts.recordVideo,
    args: opts.noExtension ? ['--no-first-run'] : [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-first-run', '--disable-features=DnsOverHttps'],
  });
  if (opts.noExtension) return { context, sw: null, extensionId: null, userDataDir };
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extensionId = sw.url().split('/')[2];
  return { context, sw, extensionId, userDataDir };
}

export async function setMode(sw, mode) {
  await sw.evaluate(async (m) => {
    const cur = (await chrome.storage.local.get('settings')).settings || {};
    await chrome.storage.local.set({ settings: Object.assign(cur, { mode: m }) });
  }, mode);
  await new Promise((r) => setTimeout(r, 100));
}

export async function counters(sw) {
  return sw.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 450));
    return (await chrome.storage.local.get('counters')).counters || {};
  });
}

export async function resetCounters(sw) {
  // eslint-disable-next-line no-undef
  await sw.evaluate(async () => { counters = EMPTY(); await chrome.storage.local.set({ counters }); });
}
