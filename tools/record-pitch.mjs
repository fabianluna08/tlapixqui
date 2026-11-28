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
  qro: card(`<div class="k">Negocios en Querétaro</div><h1><span class="r">38.7%</span> fue víctima de un delito</h1><p>en 2025: <b>2.º lugar nacional</b> (el promedio del país es 25.9%).</p><p>Cada negocio afectado perdió en promedio <b>64,556 pesos</b>.</p>`,
    'Fuente: INEGI, Encuesta Nacional de Victimización de Empresas (ENVE), 2025, citada por Publimetro Querétaro (11 nov 2026).'),
  phishing: card(`<div class="k">Y ahora también en línea</div><h1><span class="r">312 mil</span> intentos de phishing al día</h1><p>114 millones en un año: México es el 2.º país de Latinoamérica, solo detrás de Brasil.</p>`,
    'Fuente: Kaspersky, sep 2025 – sep 2026, citado por Expansión (10 nov 2026). Son intentos bloqueados, no víctimas.'),
  dinero: card(`<div class="k">Y cuando funciona</div><h1><span class="r">11,213</span> millones de pesos</h1><p>reclamados a los bancos por posible fraude en el primer semestre de 2026.</p><p>De cada <b>100 pesos</b> reclamados por fraude, el banco devuelve <span class="r"><b>24</b></span>.</p>`,
    'Fuentes: CONDUSEF vía Expansión (9 oct 2026); Buró de Entidades Financieras, 1.er trimestre 2026, vía El Imparcial (6 jul 2026).'),
  pymes: card(`<div class="k">Las empresas</div><h1><span class="r">52.8%</span> de las PyMEs</h1><p>tuvo al menos un incidente cibernético en 2024.</p><p>A <b>75.5%</b> un ataque le podría parar la operación.</p>`,
    'Fuente: unidad de investigación SILIKN, citada por La Crónica (31 ene 2026).'),
  quien: card(`<div class="k">Querétaro: 8,797 pequeñas y medianas empresas · 50 parques industriales</div><h2>En cada una, nómina y cuentas por pagar capturan <span class="a">CLABE</span>, <span class="a">RFC</span> y <span class="a">CURP</span> en el navegador todo el día.</h2><p>El antivirus revisa el sitio. <b>Nadie revisa el dato antes de que salga.</b></p>`,
    'Fuente: INEGI DENUE (jul 2026) y parques industriales (2024), en la ficha de Querétaro de la Secretaría de Economía (jul 2026).'),
  solucion1: card(`<img class="logo" src="${logo}"><div class="k">La solución</div><h2>Tlapixqui revisa <span class="g">qué dato sale</span> y <span class="g">a dónde va</span>, antes de que salga.</h2>
    <p style="font-size:34px;margin-top:10px"><b>riesgo</b> = qué tan delicado es el dato × qué tan peligroso es el destino</p>
    <p>La misma CLABE pasa al banco real y se bloquea en la página que lo imita.</p>`),
  solucion2: card(`<div class="k">Cómo lo hace</div><ul>
    <li><b>Reconoce datos mexicanos de verdad:</b> CLABE con catálogo de Banxico, tarjeta, RFC, CURP, NSS e INE, con dígito verificador</li>
    <li><b>Califica el destino:</b> imitación de marcas, 392 mil dominios de phishing, dominios generados</li>
    <li><b>Avisa antes de escribir</b> si el sitio ya es peligroso</li>
    <li><b>Todo en la computadora:</b> cero peticiones a servidores</li></ul>`),
  negocio: card(`<div class="k">Modelo de negocio · empezamos en Querétaro</div><h2>Suscripción por equipo al mes para PyMEs y despachos contables</h2><ul>
    <li>Primeros clientes: las <b>8,797 PyMEs</b> de Querétaro y los proveedores de sus parques industriales</li>
    <li>Primera venta: <b>piloto gratis de 2 semanas</b> que solo mide</li>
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

// Tarjetas seguidas: [tarjeta, segundos]
const cards = (list) => async (page, start) => {
  await page.setContent(CARDS[list[0][0]]);
  await sleep(300); start();
  for (const [i, [name, s]] of list.entries()) {
    if (i) await page.setContent(CARDS[name]);
    await sleep(s * 1000 + (i === list.length - 1 ? 300 : 0));
  }
};

// 0:00–0:25 · Persona 1: el problema en cifras
await record(ext.context, 25, cards([['qro', 12], ['phishing', 13]]));
// 0:25–0:50 · Persona 2: el dinero y quién está expuesto en Querétaro
await record(ext.context, 25, cards([['dinero', 12], ['quien', 13]]));
// 0:50–1:20 · Persona 3: la solución
await record(ext.context, 30, cards([['solucion1', 15], ['solucion2', 15]]));

// 1:20–1:45 · Persona 4: Red Team sin protección (navegador SIN la extensión)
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

// 1:45–2:00 · Red Team con Tlapixqui (modo Protección; cada aviso se cancela; acelerado para caber)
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

// 2:00–2:30 · Persona 5: apagado / prendido en un sitio real (httpbin.org devuelve lo que recibe). Prueba de que no es una
// página armada para la demo: el interruptor de chrome://extensions decide si la tarjeta sale o no.
const OFFON = { onAt: 0, segIndex: segments.length };
await record(ext.context, 30, async (page, start, end) => {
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
  // Se tapa la IP pública con la que salió la petición (httpbin la devuelve en «origin»): no debe quedar en el video.
  await page.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) n.nodeValue = n.nodeValue.replace(/("origin":\s*")[^"]*"/g, '$1(IP oculta)"');
  }).catch(() => {});
  await page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); window.find('Tarjeta 4111 1111 1111 1111'); }).catch(() => {});
  await sleep(5500);
  OFFON.onAt = (Date.now() - t0) / 1000;
  await setEnabled(true);
  await sendCard();
  await page.locator('dnss-shield-overlay').waitFor({ timeout: 8000 }).catch(() => {});
  await sleep(1500);
  end();
}, 3);

// 2:30–2:42 · Persona 1: modelo de negocio (solo por encima)
await record(ext.context, 12, cards([['negocio', 12]]));

// 2:42–3:00 · Persona 1: cierre
await record(ext.context, 18, async (page, start) => {
  await page.goto(`${BASE}/remate.html`);
  await sleep(900);
  await caption(page, 'Tlapixqui · github.com/fabianluna08/tlapixqui');
  start();
  await sleep(18300);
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
  ['1:21', '1:39', '20 técnicas reales de robo de datos · navegador sin Tlapixqui (acelerado)'],
  ['1:40', '1:45', '0 de 20 detenidos: todo llegó al atacante'],
  ['1:46', '1:54', 'Con Tlapixqui (acelerado)'],
  ['1:55', '2:00', '18 de 20 detenidos · los 2 que pasan son límites publicados'],
  ['2:01', OFFON.sub1End, 'Sitio real (httpbin.org) · Tlapixqui apagado → la tarjeta sale tal cual'],
  [OFFON.sub2Start, '2:29', 'Tlapixqui prendido → la tarjeta no sale'],
  ['2:43', '2:59', 'github.com/fabianluna08/tlapixqui'],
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
