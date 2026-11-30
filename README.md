# Tlapixqui (antes DNS Shield DLP)

**Tu dato vale según a dónde va.** *Tlapixqui*, en náhuatl: «el que guarda».

## Novedades v1.1.1

- **Flujo «un carácter por petición»:** un mismo campo que llega a un mismo host como valores de un solo carácter,
  6 o más veces seguidas, se trata como un dato sensible más (`Texto tecla por tecla 0.7 × riesgo del destino`).
  Un sitio confiable pasa, uno gris avisa y una imitación se bloquea; si la persona cancela, el resto del flujo se
  corta sin volver a preguntar. No cuentan los contadores (0,1,2…), las banderas (0/1) ni el mismo valor repetido.
  Lógica en `extension/core/stream.js`, pruebas en `tests/stream.test.cjs`.
- **Datos con Tranco** y filtro de imitadores en «populares» (`googll.store` llegó al puesto 2334).
- **Teclas sueltas, correlacionadas con lo que se teclea de verdad:** 5 → 1 tecla filtrada, y ya no se evade rotando subdominio, parámetro ni pausando. Ver «Limitaciones honestas».
- **Cifrado por contexto:** bloque opaco + dato sensible escrito en la página + destino riesgoso. Detiene XOR y AES-GCM (WebCrypto) sobre un campo. Es una heurística; ver «Limitaciones honestas».
- **Red de seguridad en la red (`webRequest`):** el service worker mira todas las peticiones, también las de Web Workers y service workers de la página, donde el hook no llega. **Límite que no se puede esquivar en MV3: `webRequest` solo observa, no cancela, así que la 1.ª petición YA salió.** Lo que sí hace: detecta con los mismos detectores del hook (`core/netscan.js`), avisa «YA SALIÓ» en la página y corta lo que siga hacia ese destino con una regla de sesión limitada a la pestaña. Solo actúa en nivel de bloqueo (en aviso solo cuenta), respeta lo que la persona ya aprobó con el aviso del hook y se apaga con `networkNet: false`. En el Red Team: `fetch` desde un Worker y desde un service worker salen **1 de 6** (sin la extensión salen las 6).
- **Lista de amenazas firmada y diaria:** la extensión descarga cada día la lista pública (Phishing.Database + Tranco), la
  verifica con una firma ECDSA P-256 y solo la usa si es más nueva que la que tiene; cualquier fallo deja la lista anterior.
  Un workflow de GitHub la reconstruye y firma (`.github/workflows/lista-diaria.yml`). Se apaga en el menú o con
  `autoUpdate: false`. Operación, llaves y rotación en [`docs/lista-firmada.md`](docs/lista-firmada.md).
- **Avisos en iframes chicos:** se muestran en la página principal (relevo por el service worker), no dentro del marco.
- **Política administrada desde el arranque:** se guarda un respaldo de la última política y rige mientras `storage.managed` responde; si el administrador la quita, el respaldo se vacía.

## Novedades v1.1

- **Aviso antes de escribir:** al enfocar un campo de tarjeta, CLABE, contraseña, CURP, RFC, NSS o INE en un
  sitio donde el envío sería bloqueo (≥ 0.6), avisa *antes* de la primera tecla. Cierra el hueco de los kits
  que mandan tecla por tecla. Se apaga con la política `preWarn: false`; no aplica en modo sombra.
- **NSS (IMSS)** — 11 dígitos + Luhn, solo con contexto («NSS», «seguro social», «IMSS») para no confundir
  teléfonos. Sensibilidad 0.7.
- **Clave de elector (INE)** — 6 letras + fecha real + entidad 01-32 + H/M + 3 dígitos. Sensibilidad 0.7.
- **Mis sitios** en el popup: «Confiar» (riesgo 0) y «Bloquear» (siempre bloquea). Confiar en un sitio que ya
  parece peligroso pide un segundo clic. El administrador las apaga con `allowPersonalLists: false`.
- **Aviso de listas viejas:** si las listas de amenazas tienen más de 30 días, el popup lo dice.
- Nuevo permiso `activeTab` (sin advertencia al instalar) para rellenar «Mis sitios» con la pestaña actual.
- El ID de la extensión no cambia (`key` del manifest).

## Tlapixqui en el teléfono (PWA)

En el celular los navegadores no aceptan extensiones, y ahí llega el phishing: por SMS y WhatsApp. La PWA
(`pwa/`) usa **el mismo motor de reputación** para revisar un enlace *antes* de abrirlo:

- Aparece en **Compartir** de Android: mantén presionado el enlace del SMS → Compartir → Tlapixqui.
- Veredicto: **PELIGRO** (imita marca, lista de amenazas, canal de robo), **SOSPECHOSO** (IP, DGA, hosting),
  **PRECAUCIÓN** (desconocido, **enlace acortado**), **SITIO CONOCIDO**, **SITIO OFICIAL**.
- Trampas de mensaje: `https://bbva.mx@sitio-falso.xyz`, acortadores (bit.ly ya no cuenta como «popular»),
  frases de presión (bloqueo, premio, paquete retenido).
- **Funciona sin internet** y nada sale del teléfono: service worker con todo en caché, CSP estricta, y el
  mensaje compartido se borra de la URL y del historial.

| Comando | Qué hace |
|---|---|
| `npm run pwa` | Arma `dist/pwa/` copiando el motor desde `extension/` (una sola fuente de verdad) |
| `npm run pwa:serve` | La sirve en http://localhost:8790 |
| `npm run pwa:lan` | También en la red local, para abrirla desde el teléfono |

Publicada en **https://fabianluna08.github.io/tlapixqui/** (rama `gh-pages`). Para actualizarla:
`npm run pwa` y luego `powershell -File tools/publish-pwa.ps1` (usa GitHub CLI, no necesita git).
Para probar sin publicar, reenvío de puertos por USB (`chrome://inspect` → Port forwarding
`8790 → localhost:8790`). Lógica en `pwa/linkcheck.js`, pruebas en `tests/linkcheck.test.cjs`.

Extensión para Chrome (MV3, JS puro, sin backend) que detiene tarjeta, CLABE, CURP, RFC y contraseñas
cuando van a un destino riesgoso y los deja pasar cuando el destino es confiable.

```
riesgo = sensibilidad del dato × riesgo del destino
≥ 0.6 bloquear (XDP_DROP) · ≥ 0.3 avisar · < 0.3 pasar (XDP_PASS)
```

![Demo en pantalla dividida](docs/img/demo-pantalla-dividida.png)

| Qué se probó | Resultado |
|---|---|
| Pruebas unitarias del motor | 16/16 |
| Pruebas de punta a punta en Chromium con la extensión cargada | 16/16 |
| Red Team: 25 técnicas de exfiltración, veredicto por llegada real al servidor | 22 detenidas. **No** se detienen 3, declaradas: cifrado cuando el dato solo existe como variable de JavaScript (llega) y `fetch` desde un Worker y desde un service worker (**sale la 1.ª petición de 6**; se detecta, se avisa y se corta el resto) |
| Control: los mismos ataques **sin** extensión | 19/19 llegan (los ataques sí funcionan) |
| Kits de phishing reproducidos con la red interceptada | 3/3 sin fuga, aun aceptando el aviso ámbar |
| Phishing real **sin usar listas** (30 mil dominios de Phishing.Database) | 49.5% con señal concreta; el resto pide confirmación |
| Phishing que usa marcas mexicanas, sin listas | CLABE bloqueada en 70.0% |
| Falsos positivos fuertes en 40 mil dominios legítimos | 0.2% |
| Detector DGA (25 familias de malware) | 52.3% con 0.26% de falsos positivos (la entropía sola: 7.5%) |

Detalle completo en [`docs/evaluacion.md`](docs/evaluacion.md).

---

## Arrancar en 2 minutos

Requisitos: Chrome 116+ y Node 18+ (solo para el laboratorio y las pruebas; la extensión no lo necesita).

1. **Cargar la extensión:** `chrome://extensions` → *Modo de desarrollador* → *Cargar descomprimida* → carpeta `extension/`.
   El ID al cargarla descomprimida siempre es `lgomdhphngidkmobiplohhdaembhnocp` (el manifest trae `key`). La versión de la Chrome Web Store tiene otro ID, `ifpbebfoljajphnekdgmmdbkaomjdmgg`, y es el que usan las políticas de `docs/politica/*-chrome.*`.
2. **Levantar el laboratorio:** `npm run lab`
3. **Elegir modo Demo** en el popup de la extensión (muestra el veredicto y nunca envía nada).
4. Abrir **http://banco-ejemplo.localhost:8787/split.html** y dar clic en *Confirmar* de cada lado.

Todo el laboratorio vive en `*.localhost`, que Chrome resuelve a 127.0.0.1. La extensión evalúa
`banorte-seguro.example.localhost` como `banorte-seguro.example`, pero el tráfico real va a tu máquina:
**ningún dato de prueba sale, ni siquiera al banco real**, aunque la extensión no estuviera en modo demo.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run lab` | Laboratorio local: demo, pantalla dividida, Red Team y el «atacante» que registra lo que le llega |
| `npm test` | Pruebas unitarias del motor (Node, sin navegador) |
| `npm run e2e` | Punta a punta en Chromium real: demo, protección, modo sombra, Red Team, control sin extensión, rendimiento |
| `npm run video` | Graba el video de respaldo siguiendo el guion de 2 minutos → `docs/demo-respaldo.mp4` |
| `npm run eval` | Evaluación contra datos reales (phishing, legítimos, DGA) → `docs/evaluacion.md` |
| `npm run data` | Descarga y recompila PSL, Phishing.Database y Tranco; baja también OpenPhish y el dataset DGA solo para `npm run eval` y `npm run dga`, sin empaquetarlos (necesita internet) |
| `npm run dga` | Reentrena y recalibra el detector DGA |
| `npm run cage -- lista.txt` | **Jaula:** prueba en sitios reales sin que salga un byte de prueba |
| `npm run replay -- carpeta` | Reproduce kits de phishing capturados con toda la red interceptada |
| `npm run zip` | Empaqueta la extensión → `dist/` |
| `npm run store` | Paquete para la Chrome Web Store (sin `key`) + capturas y mosaicos → `dist/`. Guía completa: [`docs/chrome-web-store.md`](docs/chrome-web-store.md) |

Para `e2e`, `video`, `cage` y `replay`: `npm i` y luego `npx playwright install chromium`.

## Cómo decide

**Detección.** El regex solo propone candidatos; la matemática decide.

| Dato | Validación | Sensibilidad | Etiqueta |
|---|---|---:|---|
| Tarjeta | Luhn + prefijo de marca (Visa, Mastercard, Amex) | 1.0 | PCI DSS |
| CLABE | Dígito de control 3-7-1 + clave de banco del catálogo de Banxico (muestra «CLABE de Banorte») | 0.9 | LFPDPPP |
| CURP | Formato + fecha real + entidad + dígito verificador | 0.7 | LFPDPPP |
| RFC | Formato + fecha real + dígito verificador (verificado con `SAT970701NN3`) | 0.6 | LFPDPPP |
| Contraseña | Campo `type=password`, y rastreo del valor si luego sale por `fetch` | 0.7 | LFPDPPP |

Antes de detectar se deshacen los trucos baratos: separadores (`4242-4242 4242.4242`), dígitos de ancho
completo, caracteres invisibles, URL-encoding y hasta dos capas de base64. Los campos divididos (4 cajas de
4 dígitos, CLABE en 3+3+11+1) se juntan y los campos ocultos también se revisan.

**Destino.** La señal más alta que dispare, explicada en una frase en el aviso:

| Señal | Riesgo | Ejemplo |
|---|---:|---|
| Lista de amenazas | 1.0 | 391,935 dominios de Phishing.Database en un filtro de Bloom |
| Imita una marca | 0.9 | `banorte-seguro.example`, `bamorte.com`, `bаnorte.com` (cirílica), `banorte.com.secure-login.xyz` |
| Canal de exfiltración | 0.9 | `api.telegram.org/bot…`, webhooks de Discord, Google Apps Script |
| Parece DGA | 0.7 | `qx7v2kz9plm4tb.example` |
| IP directa | 0.7 | `http://203.0.113.9/post.php` |
| Hosting de usuarios | 0.6 | `*.github.io`, `*.netlify.app`, Google Forms, `*.duckdns.org` |
| Sin cifrar (http) | 0.5 | Formulario que envía por http |
| Desconocido | 0.4 | Cualquier dominio sin otras señales |
| Popular | 0.1 | Top 10 mil |
| Verificado | 0.0 | Dominio oficial de 33 marcas, procesadores de pago, `.gob.mx` |

## Qué hay en la carpeta

```
extension/            la extensión (cárgala tal cual)
  core/               motor compartido: corre igual en Chrome y en Node
  data/               PSL, marcas, catálogo CLABE, feeds, popularidad, modelo DGA (generados por tools/)
  content/            mundo aislado (detecta y decide qué mostrar), mundo MAIN (ganchos), aviso blindado
  background.js       reputación + decisión + contador; aquí viven los datos pesados
  popup/              modo, contador exportable, «¿qué tan riesgoso es este dominio?»
demo/                 laboratorio local, páginas «Banco Ejemplo», Red Team, remate
tools/                compilar datos, calibrar DGA, e2e, evaluación, jaula, replay de kits, video, zip
tests/                pruebas unitarias
docs/                 evaluación, reportes, capturas, políticas GPO/Intune/macOS/Linux, guía de pitch
```

## Probar contra sitios reales (sin fugar nada)

La regla del plan sigue en pie: **nunca mandar datos de prueba a sitios reales**. Estas cinco formas lo
respetan. Guía completa en [`docs/probar-en-sitios-reales.md`](docs/probar-en-sitios-reales.md).

1. **La jaula** (`npm run cage`): abre el sitio real, *después* corta la red e intercepta todo, escribe
   datos sintéticos y envía. Mide qué decide la extensión y si alguna petición con el dato llegó a la red.
   Ya validada con control positivo: sin extensión, cada envío aparece como fuga; con extensión, cero.
2. **Replay de kits** (`npm run replay`): carga el HTML de un kit en su URL original con la red 100%
   interceptada. Los kits reales se bajan de urlscan.io (`tools/urlscan-kits.mjs`), que ya los visitó.
3. **Modo sombra** (popup → *Sombra*): el equipo navega normal un par de días; la extensión decide pero no
   detiene y cuenta solo totales. Así se miden falsos positivos con uso real.
4. **Phishing de mañana** (`tools/eval-nuevos.cjs`): empaqueten hoy, bajen el feed en 3 días y evalúen solo
   los dominios nuevos. Es la cifra más honesta para el jurado.
5. **Evaluación por nombre** (`npm run eval`): cientos de miles de dominios reales sin visitar ninguno.

## Permisos, dichos con honestidad

- Pide `storage` (política administrada y contador), `webRequest` y `declarativeNetRequestWithHostAccess` (red de seguridad, ver Novedades) y `host_permissions` en `<all_urls>`. No pide `tabs` ni `alarms`. Según la tabla oficial de Chrome, `webRequest` y `declarativeNetRequestWithHostAccess` no muestran advertencia de instalación; falta confirmar el efecto de `host_permissions` al subir a la tienda.
- Sí corre un content script en todos los sitios: Chrome lo muestra como «leer y cambiar tus datos en todos los sitios».
- El dato completo nunca sale del content script: al service worker solo viaja el tipo y `····1234`.
- **Lee el contenido de las peticiones, en local:** la red de seguridad (`webRequest`) revisa el cuerpo de las peticiones de la pestaña para reconocer datos sensibles; no guarda ni envía nada de lo que lee.
- **Una sola petición de red:** la descarga diaria de la lista pública de amenazas (archivo firmado, sin cookies ni referer, sin nada de lo que escribes o visitas). Se apaga en el menú o con la política `autoUpdate`; apagada, no hay red. Frase para el jurado: *«Lo que escribes y visitas nunca sale del navegador; solo bajamos una lista pública, firmada»*.

## Política administrada (nivel 3)

`chrome.storage.managed` con el esquema de `extension/managed_schema.json`. Ejemplos listos en
`docs/politica/` para Windows (GPO/Intune), macOS (perfil de configuración) y Linux. Lo que fija el
administrador gana y aparece con candado en el popup: modo, umbrales, sensibilidad por tipo, tipos activos,
listas de dominios permitidos y bloqueados, si se permite «Enviar de todos modos» y si se descarga la lista diaria
(`autoUpdate`: apágala en redes sin salida a internet; sin ella rige la lista empaquetada).

## Limitaciones honestas

Díganlas antes de que se las pregunten.

- **Cifrado por la página.** No se descifra nada. Desde la v1.1.2 se acusa por **contexto**, y solo con las tres cosas juntas: un bloque opaco (base64/hex) de tamaño compatible con un dato sensible que la página tiene **escrito en un campo** (o que la persona tecleó en los últimos 2 min, aunque el kit borre el campo), enviado a un destino riesgoso. Después decide el riesgo del destino: a un sitio de confianza o desconocido pasa (0.7 × 0.4 = 0.28); a una imitación se bloquea. **Es una heurística, no una garantía:** un token legítimo del mismo tamaño hacia un destino riesgoso también coincidiría, y no se midió la tasa de falsos positivos en navegación real. **No cubre** un cifrado donde el dato solo existe como variable de JavaScript y nunca estuvo en un campo (el «Cifrado XOR» del Red Team, que sigue llegando), ni un campo que la página borre antes de que la persona lo teclee. No envuelve `crypto.subtle` ni `btoa`: sería otro gancho en el mundo hostil de la página y el contexto ya cubre AES/WebCrypto, CryptoJS y XOR cuando el dato está en un campo.
- **Un carácter por petición.** Desde la v1.1.2 se **correlaciona con las teclas reales** de la persona (eventos de confianza, solo en memoria): una petición que lleva justo la tecla que acaba de pulsar cuenta; en un campo sensible bastan 2 (**sale 1**), en otro hacen falta 4. Ya no depende del nombre del parámetro, de las pausas ni del subdominio (se agrupa por dominio aproximado). Medido con alguien escribiendo de verdad en Chromium: tecleando normal 5 → **1**; rotando el subdominio 18 → **1**; rotando el parámetro 18 → **1**; con pausas de 16 s 5 → **1**. **Sigue saliendo la 1.ª tecla**: hace falta verla para correlacionarla. Sin correlación (nadie tecleó: ruta del Red Team) se mantiene el umbral de 6. Un juego que mande cada tecla pulsada a su servidor coincidiría con el patrón, pero solo molesta si ese servidor es riesgoso.
- **Fuera de alcance:** WebRTC y apps de escritorio. Los service workers y Web Workers de la página ya los ve la red de seguridad, pero solo después de que sale la 1.ª petición (ver arriba).
- **Red de seguridad: lo que NO cubre.** (1) La 1.ª petición sale siempre. (2) Peticiones en ráfaga paralela (varias a la vez, antes de que la regla exista) salen todas. (3) Cuerpos de más de 256 KB se ignoran: un atacante puede **rellenar** la petición para esquivar esta capa. (4) Los frames de un WebSocket (solo se ve el saludo) y WebRTC. (5) Datos cifrados por la página (ver límite del cifrado). (6) Lo que no sea el destino exacto: cambia de dominio y vuelve a salir una vez.
- **Una página puede robar un `fetch` limpio** de formas que aún no cubrimos (detenemos `iframe.contentWindow.fetch` y `frames[n].fetch`, pero un atacante adaptativo puede buscar otra puerta). El gancho MAIN es para kits no adaptativos; el mundo aislado sigue decidiendo.
- **Formularios con `target="_blank"`:** tras aprobar, la ventana se abre y el dato llega (prueba e2e, incluso con `form.submit()` de la página). Lo que **no** se pudo medir es el bloqueador de ventanas real: el Chromium de Playwright no lo aplica. Falta probarlo a mano en Chrome, sobre todo con un iframe de otro origen (el gesto de aprobación ocurre en el marco superior).
- ~~Avisos dentro de iframes chicos~~ → resuelto: en un marco menor de 560×420 el aviso se muestra en la página principal y la respuesta vuelve al marco de origen.
- **Reputación casi en tiempo real, no en tiempo real:** la lista se actualiza una vez al día (firmada; ver Novedades). Entre dos actualizaciones, un phishing recién reportado no aparece; la fecha de la lista se ve en el popup.
- **Un dominio nuevo y sin señales** queda en «avisar», no en bloquear. Una CLABE ahí da 0.36.
- **Política administrada:** Chrome tarda en entregarla al arrancar. Desde la v1.1.1 rige el **último respaldo conocido** (guardado en `storage.local`) mientras llega; solo en el primerísimo arranque, sin respaldo todavía, rige la configuración local por esos segundos.
- Probado en Chromium/Chrome (MV3). **Edge:** mismo motor y mismo paquete; guía, paquete y políticas en [`docs/edge.md`](docs/edge.md), con prueba en Edge real pendiente de correr (`npm run e2e:edge`). No en Firefox.

## Qué agregamos respecto al plan v2

- **Canal de exfiltración (0.9):** los kits reales mandan los datos a bots de Telegram y webhooks; `api.telegram.org` es popular, pero `/bot…/sendMessage` no recibe CLABEs legítimas. Salió de reproducir kits.
- **Hosting derivado del feed real:** 60 plataformas más (DNS dinámico como `duckdns.org`, con 16 mil phishings) y `blogspot.*` por país.
- **Higiene del feed:** 29 dominios legítimos venían en Phishing.Database (`bit.ly`, `gravatar.com`…). Se excluyen; 49 mil se guardan solo como hostname exacto.
- **DGA con bigramas:** la entropía sola detecta 7.5% al mismo nivel de error; con bigramas, 52.3%.
- **Typosquatting calibrado:** Damerau-Levenshtein con presupuesto por longitud y «esqueleto» anti-homógrafos (`banort3`, `rnercadolibre`).
- **Más canales cubiertos:** `XMLHttpRequest`, `sendBeacon`, `WebSocket`, `<img src>`, `window.open`, `location.href` (Navigation API), formularios en Shadow DOM cerrado, `iframe.contentWindow.fetch`.
- **Aviso en la «top layer»** (`<dialog>.showModal()`): ningún z-index de la página lo tapa, y si lo borran vuelve.
- **Anti DOM clobbering:** el destino se lee con `getAttribute`, porque un `<input name="action">` hace mentir a `form.action`.
- **Canal privado entre mundos:** nodo desconectado pasado en `MouseEvent.relatedTarget` durante `document_start`; síncrono y la página no lo puede escuchar ni falsificar.
- **Contraseñas** como quinto tipo (0.7): pasan en un sitio desconocido (0.28) y se bloquean en una imitación (0.63).
- **Modo sombra** para medir con uso real, y **contador exportable** solo con totales.
- Nota: el plan dice que el dominio DGA de la demo «recibe aviso», pero con la fórmula da CLABE 0.9 × DGA 0.7 = 0.63, que es bloqueo. Si quieren ámbar en ese paso, usen una tarjeta en un dominio desconocido (`/tarjeta`).

## Datos y licencias

- **Tlapixqui:** uso académico y no comercial, con atribución; sin redistribución ni obras derivadas. Ver `LICENSE`.
- Datos empaquetados: Public Suffix List (MPL 2.0) · Phishing.Database (MIT) · popularidad: Alexa top-10k histórico (regenerar con Tranco) · catálogo de bancos: participantes SPEI de Banxico. Avisos y licencias completos en [`extension/THIRD_PARTY_NOTICES.txt`](extension/THIRD_PARTY_NOTICES.txt).
- **OpenPhish no se empaqueta.** Sus [términos](https://openphish.com/terms.html) prohíben redistribuir el feed y el uso comercial. Solo se usa en privado para medir (`npm run eval`, en `rawdata/`, que no se publica); en la evaluación publicada van solo totales. Para incluirlo haría falta su permiso por escrito. Sin listas, las heurísticas ya marcan el 87.3% de sus URLs.
- El modelo DGA se calibró con el dataset de Cucchiarelli et al. (2021); el dataset no se empaqueta.
- Las etiquetas PCI DSS y LFPDPPP son orientativas, no una opinión legal.
- Datos de prueba: tarjeta pública de prueba `4242 4242 4242 4242`; CLABE, CURP y RFC sintéticos con dígito verificador válido.

## Para el pitch

Guion, respuestas a preguntas difíciles con los números reales y contenido para las seis láminas en
[`docs/pitch.md`](docs/pitch.md).
