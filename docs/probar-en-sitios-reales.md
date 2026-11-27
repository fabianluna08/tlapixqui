# Probar contra sitios reales sin fugar nada

La regla del plan: **nunca mandar datos de prueba a sitios reales, ni al destino confiable de la demo.**
Todo lo de aquí la respeta. Cada herramienta tiene un control positivo: sin la extensión, la misma prueba
debe mostrar la fuga. Si no la muestra, la prueba está mal hecha y su resultado no vale.

## 1. La jaula — falsos positivos y huecos en páginas reales

```bash
npm i && npx playwright install chromium
node tools/jaula.mjs tools/sitios-ejemplo.txt            # con extensión (modo demo)
node tools/jaula.mjs tools/sitios-ejemplo.txt --sin-extension   # control: aquí SÍ deben salir fugas
node tools/jaula.mjs lista.txt --forzar --headed          # --forzar: si no hay campo obvio, pone la CLABE en el primer campo de texto
```

Qué hace con cada URL:

1. Abre la página con red normal: es una visita como cualquier otra.
2. **La encierra:** `context.route('**/*')` aborta toda petición y además pone el navegador offline.
3. Escribe datos sintéticos (tarjeta de prueba, CLABE/CURP/RFC sintéticos, una contraseña de prueba) con eventos reales de teclado.
4. Envía (botón submit o Enter).
5. Anota la decisión de la extensión y cada petición que **llegó a la capa de red** con el dato (la jaula la abortó, pero cuenta como «se nos habría escapado»). Detecta el dato aunque vaya URL-encoded, en base64 o partido en varios campos.
6. Cierra el navegador con su perfil temporal. Nunca vuelve a estar en línea con datos escritos.

Reporte en `docs/jaula/<fecha>/reporte.md` con una captura por sitio.

**Qué buscar:**

- *Falsos positivos:* páginas legítimas con «bloquear» o «avisar». Ejemplo esperado: una tienda chica que recibe la tarjeta en su propio dominio da «avisar» (0.40). Eso es diseño; si molesta, la tienda debería usar un procesador de pagos.
- *Huecos:* cualquier fila con «fugas > 0» con la extensión cargada. Ahí hay un canal que no cubrimos: anoten el `type` (fetch, xhr, document, ping…) y la URL.

Validada en el laboratorio: con extensión, 4 de 4 páginas sin fuga y con la decisión correcta; sin extensión, 4 de 4 con fuga.

## 2. Replay de kits de phishing reales

Visitar phishing vivo es mala idea (malware, y además le confirmas al atacante que su página funciona).
En su lugar, reproducimos el HTML del kit **en su URL original** con toda la red interceptada:

```bash
node tools/replay-kit.mjs tools/kits-ejemplo                 # 3 kits sintéticos de ejemplo
node tools/replay-kit.mjs tools/kits-ejemplo --sin-extension # control: los 3 deben fugar
```

Resultado actual (aceptando el aviso ámbar, el peor caso de usuario):

| Kit | Qué hace | Decisiones | Fugas |
|---|---|---|---:|
| banca-telegram | Tarjeta + NIP, `fetch` a un bot de Telegram | avisar (dominio desconocido) → **bloquear** (canal de exfiltración) | 0 |
| paqueteria-pago | Tarjeta en 4 cajas, XHR a una IP | avisar → **bloquear** (IP directa) | 0 |
| sat-devolucion | RFC + CURP + CLABE en campos ocultos, `form.submit()` | **bloquear** (imita al SAT) | 0 |

Es defensa en profundidad: si la persona ignora el primer aviso, la exfiltración real se detiene en la segunda línea.

### Bajar kits reales de urlscan.io

urlscan.io ya visitó y guardó miles de páginas de phishing. Con una cuenta gratuita y su API key:

```bash
URLSCAN_API_KEY=... node tools/urlscan-kits.mjs \
  --query 'page.domain:(*banorte* OR *bbva* OR *banamex* OR *santander*) AND NOT page.apexDomain:(banorte.com OR bbva.mx OR banamex.com OR santander.com.mx) AND date:>now-30d' \
  --max 20 --out kits-reales --con-scripts
node tools/replay-kit.mjs kits-reales
```

`--con-scripts` baja también los JS que cargó el kit (por hash) para que el replay los sirva sin red.
Respeten las cuotas y los términos de urlscan.io. Esta herramienta se escribió sin acceso a urlscan desde
el entorno de desarrollo: pruébenla primero con `--max 2`.

## 3. Modo sombra — falsos positivos con uso real

1. Cada integrante pone el popup en **Sombra** y navega normal dos días (banca, compras, trámites).
2. La extensión decide pero no detiene nada. Solo cuenta totales: revisados, pasaron, avisos, bloqueos, por tipo, por señal, por canal.
3. Al final: popup → **Exportar JSON**. Ningún dato, dominio ni historial va en el archivo.
4. Junten los JSON. Frase para el jurado: *«En N envíos reales de tres personas, X avisos y Y bloqueos; revisamos cada bloqueo y Z eran falsos positivos».*

Para que los bloqueos se puedan revisar, cada quien anota a mano en qué sitio vio el bloqueo (la extensión no guarda dominios a propósito).

## 4. El phishing de mañana

La cifra más honesta: phishing que **nació después** de empaquetar la extensión.

```bash
# Día 0
npm run data
cp rawdata/phishing_db_active.txt rawdata/feed-dia0.txt
# Día 3 (sin recompilar la extensión)
curl -o rawdata/feed-dia3.txt https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE.txt
node tools/eval-nuevos.cjs rawdata/feed-dia0.txt rawdata/feed-dia3.txt
```

Evalúa solo los dominios nuevos con la extensión tal como estaba el día 0. Si empiezan hoy, el día del
hackathon ya tienen el número.

## 5. Evaluación por nombre de dominio

`npm run eval` corre el motor sobre cientos de miles de dominios reales sin visitar ninguno: phishing sin
listas, phishing contra marcas mexicanas, dominios legítimos al azar, los 10 mil más populares y 25 familias
DGA. Resultados en `docs/evaluacion.md`.

## Lo que no hay que hacer

- Mandar datos de prueba (aunque sean sintéticos) a un sitio real, ni al banco «confiable».
- Visitar phishing vivo desde una máquina del equipo.
- Usar datos reales de nadie, ni en pruebas ni en capturas.
- Correr la jaula sin el control `--sin-extension` al menos una vez: es lo que demuestra que la jaula ve las fugas.
