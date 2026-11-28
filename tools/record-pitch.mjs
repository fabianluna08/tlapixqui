#!/usr/bin/env node
/*
 * Video del pitch de 3:00, sin audio, sincronizado con el guion de docs/pitch.md para narrarlo encima.
 * Todo es real: la extensión cargada en Chromium, el laboratorio local (127.0.0.1) y, para el Red Team
 * «sin protección», un navegador que de verdad no tiene la extensión.
 *
 *   node tools/record-pitch.mjs        → docs/pitch-video.mp4 (1280×720, 30 fps, H.264)
 *
 * Requiere Playwright y ffmpeg con libx264 (en Windows: winget install Gyan.FFmpeg).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, setMode, ROOT } from './lib/browser.mjs';

process.env.QUIET = '1';
const { server } = await import('../demo/server.mjs');
const PORT = 8787;
const BASE = `http://banco-ejemplo.localhost:${PORT}`;
const RT = `http://redteam.localhost:${PORT}/redteam.html`;
const SIZE = { width: 1280, height: 720 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findFfmpeg() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return 'ffmpeg'; } catch (_) { /* no está en PATH */ }
  const root = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(root)) {
    for (const d of fs.readdirSync(root).filter((x) => x.startsWith('Gyan.FFmpeg'))) {
      const stack = [path.join(root, d)];
      while (stack.length) {
        const p = stack.pop();
        for (const e of fs.readdirSync(p, { withFileTypes: true })) {
          const q = path.join(p, e.name);
          if (e.isDirectory()) stack.push(q); else if (e.name === 'ffmpeg.exe') return q;
        }
      }
    }
  }
  throw new Error('Falta ffmpeg: winget install Gyan.FFmpeg');
}
const FFMPEG = findFfmpeg();

// ───── tarjetas con la identidad del proyecto ─────
const css = `
  html,body{margin:0;width:1280px;height:720px;background:radial-gradient(120% 120% at 15% 10%,#18202B 0%,#0E1116 55%,#06090D 100%);color:#E6EDF3;font-family:"Segoe UI",system-ui,sans-serif;overflow:hidden}
  .w{box-sizing:border-box;height:100%;padding:70px 96px;display:flex;flex-direction:column;justify-content:center}
  .k{font-size:22px;letter-spacing:.12em;text-transform:uppercase;color:#8B949E;font-weight:700;margin-bottom:18px}
  h1{font-size:76px;line-height:1.05;margin:0 0 18px;font-weight:800}
  h2{font-size:46px;line-height:1.15;margin:0 0 22px;font-weight:800}
  p{font-size:30px;line-height:1.35;margin:0 0 12px;color:#C9D1D9}
  .r{color:#F2555A}.g{color:#2FBF71}.a{color:#F5A524}
  .src{position:absolute;left:96px;bottom:40px;font-size:18px;color:#8B949E}
  ul{margin:8px 0 0;padding-left:0;list-style:none} li{font-size:30px;line-height:1.3;margin:12px 0;color:#C9D1D9} li b{color:#E6EDF3}
  li::before{content:"› ";color:#2FBF71;font-weight:800}
  table{border-collapse:collapse;font-size:28px;margin-top:10px} th,td{padding:14px 22px;text-align:left;border-bottom:1px solid rgba(255,255,255,.1)}
  th{color:#8B949E;font-size:22px;letter-spacing:.06em;text-transform:uppercase}
  td.c{text-align:center;font-weight:800;font-size:32px}
  .logo{width:84px;height:84px;margin-bottom:22px}`;
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'pwa', 'icons', 'icon-192.png')).toString('base64');
const card = (body, src = '') => `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="w">${body}</div>${src ? `<div class="src">${src}</div>` : ''}`;

const CARDS = {
  problema1: card(`<div class="k">Fraude bancario en México</div><h1><span class="r">11,213</span> millones de pesos</h1><p>reclamados por posible fraude bancario en el primer semestre de 2026</p>`,
    'Fuente: CONDUSEF, citada por Expansión (9 de octubre de 2026)'),
  problema2: card(`<div class="k">Quién está más expuesto en una empresa</div><h2>Nómina y cuentas por pagar capturan <span class="a">CLABE</span>, <span class="a">RFC</span> y <span class="a">CURP</span> en el navegador todos los días.</h2><p>Basta un portal falso del banco o del SAT.</p>`),
  negocio: card(`<div class="k">Modelo de negocio</div><h2>Suscripción por equipo al mes</h2><ul>
    <li><b>PyMEs y despachos contables</b>, a través de su proveedor de TI</li>
    <li>Se instala por política (GPO o Intune) <b>en un día</b></li>
    <li>Primera venta: <b>piloto gratis de 2 semanas</b> en modo sombra</li>
    <li>La nueva <b>LFPDPPP (2025)</b> exige medidas técnicas de seguridad</li></ul>`),
  comparacion: card(`<div class="k">Por qué Tlapixqui</div><table>
    <tr><th></th><th>Antivirus y Google</th><th>Tlapixqui</th></tr>
    <tr><td>Conoce más sitios maliciosos</td><td class="c g">✓</td><td class="c">—</td></tr>
    <tr><td>Reconoce CLABE, RFC, CURP, NSS</td><td class="c r">✗</td><td class="c g">✓</td></tr>
    <tr><td>Valida el dígito verificador</td><td class="c r">✗</td><td class="c g">✓</td></tr>
    <tr><td>Decide por el dato y el destino</td><td class="c r">✗</td><td class="c g">✓</td></tr>
    <tr><td>Consulta servidores externos</td><td class="c a">Sí</td><td class="c g">No</td></tr></table>
    <p style="margin-top:22px;font-size:24px;color:#8B949E">No reemplazamos al antivirus: somos la capa que entiende los datos mexicanos.</p>`),
};

// Leyenda fija arriba al centro (la página no la ve como parte del sitio; es solo para el video)
// Las leyendas en la página se apagaron: el video va de fondo mientras se narra, y los datos clave van como
// subtítulos quemados al final (ver SUBS). Con --leyendas se vuelven a poner.
const LEYENDAS = process.argv.includes('--leyendas');
async function caption(page, text, where = 'top') {
  if (!LEYENDAS) return;
  await page.evaluate(([t, w]) => {
    let el = document.getElementById('__cap');
    if (!el) {
      el = document.createElement('div');
      el.id = '__cap';
      document.documentElement.appendChild(el);
    }
    el.style.cssText = `position:fixed;${w === 'bottom' ? 'bottom:22px' : 'top:14px'};left:50%;transform:translateX(-50%);z-index:2147483647;padding:12px 24px;border-radius:999px;background:rgba(6,9,13,.92);color:#E6EDF3;font:700 24px "Segoe UI",system-ui,sans-serif;letter-spacing:.01em;box-shadow:0 8px 30px rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.18);pointer-events:none;white-space:nowrap`;
    el.textContent = t;
    el.style.display = t ? 'block' : 'none';
  }, [text, where]);
}

// ───── grabación por segmentos ─────
const segments = []; // { webm, start (s), dur (s), actual (s), hold (s) }
// hold: segundos al final con el último cuadro congelado (para que el marcador se lea aunque el resto vaya acelerado)
async function record(context, dur, fn, hold = 0) {
  const page = await context.newPage();
  const t0 = Date.now();
  const mark = { start: 0, end: 0 };
  await fn(page, () => { mark.start = (Date.now() - t0) / 1000; }, () => { mark.end = (Date.now() - t0) / 1000; });
  if (!mark.end) mark.end = (Date.now() - t0) / 1000;
  const video = page.video();
  await page.close();
  segments.push({ webm: await video.path(), start: mark.start, dur, actual: mark.end - mark.start, hold });
}

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const vdir = fs.mkdtempSync(path.join(os.tmpdir(), 'tlx-video-'));
const ext = await launch({ viewport: SIZE, recordVideo: { dir: vdir, size: SIZE } });
const plain = await launch({ viewport: SIZE, recordVideo: { dir: vdir, size: SIZE }, noExtension: true });
for (const p of ext.context.pages()) await p.close().catch(() => {});
for (const p of plain.context.pages()) await p.close().catch(() => {});
await setMode(ext.sw, 'demo');

// 0:00–0:25 · El problema (dos tarjetas)
await record(ext.context, 25, async (page, start) => {
  await page.setContent(CARDS.problema1);
  await sleep(300); start();
  await sleep(12500);
  await page.setContent(CARDS.problema2);
  await sleep(12700);
});

// 0:25–1:15 · La idea, antes de escribir, bloqueo y banco real (pantalla dividida, modo Demo)
await record(ext.context, 50, async (page, start) => {
  await page.goto(`${BASE}/split.html`);
  await sleep(1200);
  await caption(page, 'La misma CLABE. Lo único distinto: a dónde va.');
  start();
  const t = Date.now();
  const at = async (s) => { const w = s * 1000 - (Date.now() - t); if (w > 0) await sleep(w); };
  const [left, right] = page.frames().filter((f) => f !== page.mainFrame());
  await at(15);                                   // 0:40
  await caption(page, 'Antes de escribir');
  await left.click('#dato');
  await at(33);                                   // 0:58 «Entiendo el riesgo, escribir»
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await at(35);                                   // 1:00
  await caption(page, 'Si aun así la envía: bloqueado');
  await left.click('button[type=submit]');
  await at(43);                                   // 1:08
  await page.keyboard.press('Escape');
  await caption(page, 'El banco real: pasa sin molestar');
  await right.click('button[type=submit]');
  await at(50.3);
});

// 1:15–1:40 · Red Team sin protección (navegador SIN la extensión)
await record(plain.context, 25, async (page, start, end) => {
  await page.goto(RT);
  await sleep(1200);
  await page.click('#reset');
  await caption(page, 'Sin protección: navegador sin Tlapixqui (acelerado)', 'bottom');
  start();
  await sleep(1500);
  await page.click('#all');
  for (let i = 0; i < 300; i++) {
    const s = (await page.locator('#score').textContent().catch(() => '')) || '';
    if (/\/20$/.test(s) && !(await page.locator('text=DETENIDO…').count())) break;
    await sleep(500);
  }
  await caption(page, 'Sin protección: 0 de 20 detenidos. Todo llegó al atacante.', 'bottom');
  await sleep(600);
  end();
}, 5);

// 1:40–1:55 · Red Team con Tlapixqui (modo Protección; cada aviso se cancela; acelerado para caber)
await setMode(ext.sw, 'enforce');
await record(ext.context, 15, async (page, start, end) => {
  await page.goto(RT);
  await sleep(1200);
  await page.click('#reset');
  await caption(page, 'Con Tlapixqui (acelerado)', 'bottom');
  start();
  let stop = false;
  const canceller = (async () => { while (!stop) { await sleep(200); try { await page.keyboard.press('Escape'); } catch (_) { /* nada */ } } })();
  await sleep(800);
  await page.click('#all');
  for (let i = 0; i < 300; i++) {
    const s = (await page.locator('#score').textContent().catch(() => '')) || '';
    if (/\/20$/.test(s) && !(await page.locator('text=DETENIDO…').count())) break;
    await sleep(500);
  }
  stop = true;
  await canceller;
  await sleep(1200);
  const score = ((await page.locator('#score').textContent()) || '').trim();
  await caption(page, `Con Tlapixqui: ${score} detenidos. Los 2 que pasan los publicamos.`, 'bottom');
  await sleep(600);
  end();
}, 5);

// 1:55–2:07 · Lo que ve TI (el menú de la extensión)
await ext.sw.evaluate(async () => {
  const cur = (await chrome.storage.local.get('settings')).settings || {};
  await chrome.storage.local.set({ settings: Object.assign(cur, { mode: 'enforce', myAllow: ['portal-nomina.example'], myBlock: ['sitio-raro.example'] }) });
});
await record(ext.context, 12, async (page, start) => {
  await page.goto(`chrome-extension://${ext.extensionId}/popup/popup.html`);
  await sleep(700);
  // A 1.25× se lee bien en el video; se ve la parte de arriba (modo, Mis sitios y contador), que es lo que se narra.
  await page.addStyleTag({ content: 'html{background:#06090D;min-height:100%;} body{margin:64px auto 0;border:1px solid rgba(255,255,255,.12);border-radius:14px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6);zoom:1.25;}' });
  await caption(page, 'Lo que ve TI: modo, sitios de la empresa, contador sin datos personales');
  start();
  await sleep(12300);
});

// 2:07–2:25 · Negocio
await record(ext.context, 18, async (page, start) => { await page.setContent(CARDS.negocio); await sleep(300); start(); await sleep(18300); });

// 2:25–2:45 · Apagado / prendido en un sitio real (httpbin.org devuelve lo que recibe). Prueba de que no es una
// página armada para la demo: el interruptor de chrome://extensions decide si la tarjeta sale o no.
const OFFON = { onAt: 0, segIndex: segments.length };
await record(ext.context, 20, async (page, start, end) => {
  const zoom = (z) => page.evaluate((v) => { document.body.style.zoom = v; }, z).catch(() => {});
  const setEnabled = async (on) => {
    await page.goto('chrome://extensions');
    await sleep(500);
    await zoom(1.35);
    await sleep(900);
    const t = page.locator(`extensions-item#${ext.extensionId} #enableToggle`);
    if ((await t.evaluate((e) => e.checked)) !== on) await t.click();
    await sleep(1300);
  };
  const sendCard = async () => {
    await page.goto('https://httpbin.org/forms/post');
    await zoom(1.5);
    await page.fill('input[name=custname]', 'Prueba Tlapixqui');
    await page.click('textarea[name=comments]');
    await page.keyboard.type('Tarjeta 4111 1111 1111 1111', { delay: 15 });
    await sleep(300);
    await page.click('form button');
  };
  await page.goto('chrome://extensions');
  await sleep(500);
  await zoom(1.35);
  await sleep(500);
  const t0 = Date.now();
  start();
  await sleep(1200);
  await setEnabled(false);
  await sendCard();
  await page.waitForURL(/httpbin\.org\/post/, { timeout: 15000 }).catch(() => {});
  // La respuesta de httpbin: se baja hasta «form» y se resalta la tarjeta que le llegó (la busca el navegador).
  await zoom(1.9);
  await page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); window.find('Tarjeta 4111 1111 1111 1111'); }).catch(() => {});
  await sleep(5500);
  OFFON.onAt = (Date.now() - t0) / 1000;
  await setEnabled(true);
  await sendCard();
  await page.locator('dnss-shield-overlay').waitFor({ timeout: 8000 }).catch(() => {});
  await sleep(1500);
  end();
}, 3);

// 2:45–3:00 · Cierre
await record(ext.context, 15, async (page, start) => {
  await page.goto(`${BASE}/remate.html`);
  await sleep(900);
  await caption(page, 'Tlapixqui · github.com/fabianluna08/tlapixqui');
  start();
  await sleep(15300);
});

await ext.context.close();
await plain.context.close();
server.close();

// ───── montaje: cada segmento a su duración exacta, luego se concatenan ─────
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tlx-montaje-'));
const parts = [];
for (const [i, s] of segments.entries()) {
  // Si el segmento real dura más que su lugar en el guion, se acelera; si dura menos, se congela el último cuadro.
  // Con «hold», la parte en movimiento ocupa dur − hold y el último cuadro (el marcador final) se queda hold segundos.
  const room = s.dur - s.hold;
  const k = s.actual > room ? room / s.actual : 1;
  const out = path.join(work, `seg${i}.mp4`);
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', s.start.toFixed(3), '-i', s.webm,
    '-vf', `setpts=${k.toFixed(4)}*PTS,tpad=stop_mode=clone:stop_duration=30,fps=30,scale=1280:720,format=yuv420p`,
    '-t', String(s.dur), '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', out]);
  parts.push(out);
  s.k = k;
  console.log(`segmento ${i + 1}: ${s.dur}s${k < 1 ? ` (acelerado ×${(1 / k).toFixed(1)})` : ''}`);
}
const list = path.join(work, 'lista.txt');
fs.writeFileSync(list, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
const CLEAN = path.join(ROOT, 'docs', 'pitch-video-limpio.mp4');
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', CLEAN]);
console.log('Video sin subtítulos: ' + path.relative(ROOT, CLEAN));

// Momento exacto (en el video final) en que se vuelve a prender la extensión, para partir los subtítulos ahí.
{
  const segStart = segments.slice(0, OFFON.segIndex).reduce((a, s) => a + s.dur, 0);
  const on = Math.round(segStart + OFFON.onAt * segments[OFFON.segIndex].k);
  const mmss = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  OFFON.sub1End = mmss(on - 1);
  OFFON.sub2Start = mmss(on);
  console.log(`apagado/prendido: se prende en ${mmss(on)}`);
}

// ───── subtítulos con los datos clave (quemados en el video) ─────
// Cortos, para leerse de un vistazo mientras se narra. Cada cifra sale de docs/ (ver docs/pitch.md).
const SUBS = [
  ['0:13', '0:24', '~70% de las mipymes no tiene responsable de ciberseguridad (Konfío)'],
  ['0:26', '0:39', 'Misma CLABE · distinto destino'],
  ['0:41', '0:57', 'Aviso antes de escribir · CLABE 0.9 × imitación 0.9 = 0.81'],
  ['0:59', '1:07', 'Bloqueado: el dato no sale (modo demo: no se envía nada)'],
  ['1:08', '1:14', 'Banco real: riesgo 0 → pasa sin molestar'],
  ['1:16', '1:34', '20 técnicas reales de robo de datos · navegador sin Tlapixqui (acelerado)'],
  ['1:35', '1:40', '0 de 20 detenidos: todo llegó al atacante'],
  ['1:41', '1:49', 'Con Tlapixqui (acelerado)'],
  ['1:50', '1:55', '18 de 20 detenidos · los 2 que pasan son límites publicados'],
  ['1:56', '2:06', 'Se instala por GPO o Intune · modo sombra · 0 peticiones de red'],
  ['2:08', '2:24', 'Piloto gratis de 2 semanas → suscripción por equipo al mes'],
  ['2:26', OFFON.sub1End, 'Sitio real (httpbin.org) · Tlapixqui apagado → la tarjeta sale tal cual'],
  [OFFON.sub2Start, '2:44', 'Tlapixqui prendido → la tarjeta no sale'],
  ['2:46', '2:59', 'github.com/fabianluna08/tlapixqui'],
];
const ts = (m) => { const [mm, ss] = m.split(':').map(Number); return `0:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.00`; };
const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Dato,Segoe UI,32,&H00F3EDE6,&H00F3EDE6,&H200D0906,&H200D0906,-1,0,0,0,100,100,0,0,3,14,0,2,60,60,34,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${SUBS.map(([a, b, t]) => `Dialogue: 0,${ts(a)},${ts(b)},Dato,,0,0,0,,{\\fad(250,250)}${t}`).join('\n')}
`;
fs.writeFileSync(path.join(work, 'datos.ass'), ass, 'utf8');
const OUT = path.join(ROOT, 'docs', 'pitch-video.mp4');
// El filtro de subtítulos se corre dentro de la carpeta de trabajo para no pelear con «C:\» en la ruta.
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', CLEAN, '-vf', 'subtitles=datos.ass', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', OUT], { cwd: work });
fs.copyFileSync(path.join(work, 'datos.ass'), path.join(ROOT, 'docs', 'pitch-subtitulos.ass'));
console.log('Video con subtítulos: ' + path.relative(ROOT, OUT));
