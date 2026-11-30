# Plan para cerrar las limitaciones

Fuente: «Limitaciones honestas» del README. Cada punto trae qué se hace, cómo se mide que funcionó y cuánto cuesta. Regla del plan: **ninguna limitación se da por cerrada sin un ataque nuevo en el Red Team** (`demo/public/redteam.js`) que antes llegaba y después se detiene, y sin que los falsos positivos de `npm run eval` se queden en 0.2 %.

Esfuerzo: **S** = una tarde · **M** = unos días · **L** = una a dos semanas.

## Orden recomendado

| Fase | Qué | Esfuerzo | Por qué primero |
|---|---|---|---|
| 1 ✔ | Rápidos y sin riesgo: #5 `target="_blank"`, #6 avisos en iframes, #9 política tardía | S + S + S | Defectos de uso reales, sin permisos nuevos |
| 2 ✔ | Red de seguridad en la red: #3 y #4 con `webRequest` (**parcial**: detecta y corta lo siguiente; no puede evitar la 1.ª petición) | L | Cierra de golpe «otra puerta» y los service workers |
| 3 ✔ | Datos al día: #7 lista firmada (hecho) y #8 dominios recién registrados (**descartado con datos**) | M + — | Es lo que más mueve la detección de phishing nuevo |
| 4 ✔ | Cifrado y teclas sueltas: #1 (parcial, por contexto) y #2 (1 tecla en vez de 5/18) | M + M | Lo más difícil; se apoya en la fase 2 |
| 5 | Firefox | L | Ampliar alcance, no seguridad |

---

## 1. Cifrado por la página (XOR, AES)

**Estado (fase 4): parcial, por contexto.** No se descifra nada ni se envuelve `btoa`/`crypto.subtle` (otro gancho en el mundo hostil, y el contexto ya cubre lo importante). Se acusa solo con **tres cosas juntas**: (1) bloque opaco en la petición (`NS.netscan.opaqueCandidates`: base64/hex de 16+ caracteres con algún dígito, que no es JWT ni UUID), (2) de tamaño compatible (`n … n+512` bytes) con un dato sensible que la página tiene **escrito en un campo ahora** o que la persona **tecleó** en los últimos 2 min (sobrevive a que el kit borre el campo), y (3) el riesgo del destino decide: `cifrado 0.7 × destino` → popular/desconocido **pasa**, imitación **bloquea**.
- **Red Team:** `XOR sobre un campo escrito` y `AES-GCM (WebCrypto) sobre un campo` se **detienen antes de salir**. El `Cifrado XOR` original (dato solo como constante de JS) **sigue llegando**: sin dato en un campo no hay contexto. Es el único hueco de cifrado declarado.
- **Pruebas:** 2 de reconocimiento de bloques, 1 de decisión por destino, ataques en Chromium real y un escenario con la persona tecleando de verdad y el kit borrando el campo (sin la memoria de lo tecleado, **sale**; con ella, se detiene: comprobado por mutación).
- **Honestidad sobre falsos positivos:** el bloque opaco por sí solo es **muy común** (tokens, CSRF, ids de sesión). No se midió la tasa en navegación real; lo que la acota es que exige un dato sensible escrito **y** un destino riesgoso, y que a un destino desconocido o de confianza solo puede pasar. No hay corpus de tráfico real para medirlo; si se consigue, es lo primero que habría que medir.
- **No cubre:** dato que nunca estuvo en un campo; campo borrado antes de teclear; la red de seguridad del service worker no aplica esta heurística (no ve el DOM).

## 2. Un carácter por petición

**Estado (fase 4): hecho en lo medible.** El content script guarda en memoria (nunca sale) las teclas de **confianza** de los últimos 10 s; una petición que lleva justo la tecla que acaba de pulsar cuenta como coincidencia (la ventana es por tecla, no entre peticiones). En un campo sensible (tarjeta, CLABE, contraseña…) bastan **2**; en otro, **4**. Se agrupa por dominio aproximado (`siteKey`, sin la lista de sufijos públicos).

| Con alguien escribiendo la CLABE de verdad (Chromium) | Antes | Ahora |
|---|---|---|
| Tecleando normal | 5 de 18 | **1** |
| Rotando el subdominio en cada tecla | 18 de 18 | **1** |
| Rotando el nombre del parámetro | 18 de 18 | **1** |
| Pausas de 16 s entre teclas | 5 de 5 | **1** |
| Destino legítimo (el banco verdadero) | — | llegan las 18, **sin ningún aviso** |

- **Sigue saliendo la 1.ª tecla**: hace falta verla para correlacionar.
- **Pruebas:** 12 unitarias nuevas (incluidas falsos positivos: prefijos de búsqueda, paginación, latidos; y 5 mutaciones, una de ellas reveló un hueco de cobertura que se cerró) y 6 e2e.
- **Falso positivo conocido:** un juego o editor que mande cada tecla pulsada a su servidor coincide con el patrón; solo molesta si ese servidor es riesgoso (a uno desconocido o de confianza pasa). El aviso verde de «envío revisado» ya no se muestra para señales de patrón (teclas, cifrado).
- **No cubre:** una tecla que se manda desde un Worker (la red de seguridad no ve el teclado); teclas sin evento de confianza (pegado desde el portapapeles manda el valor completo, que sí lee el detector normal).

## 3. Fuera del alcance del navegador (service workers, WebRTC)

**Estado (fase 2): parcial.**
- **Service workers y Web Workers: detectados, no impedidos.** La red de seguridad (punto 4) los ve; la 1.ª petición sale, el resto se corta y se avisa. Red Team: **sale 1 de 6** (sin la extensión salen las 6).
- **WebRTC: sin hacer.** `RTCDataChannel` no pasa por `webRequest`. Pendiente: envolver `RTCDataChannel.prototype.send` en el hook MAIN (**S**).
- **Apps de escritorio y llamadas:** fuera de alcance de una extensión; se mantiene como límite declarado.

## 4. «Otra puerta» para un `fetch` limpio

**Estado (fase 2): parcial, con un límite que no se puede quitar.** `chrome.webRequest.onBeforeRequest` con `requestBody` mira cualquier petición sin importar la API que la hizo (Workers, service workers, la puerta que un atacante adaptativo encuentre). **En MV3 `webRequest` solo observa: no puede cancelar.** Por eso:

| | Hook de la página | Red de seguridad |
|---|---|---|
| Cuándo | **antes** de que salga el dato | **después** de que sale la 1.ª petición |
| Qué logra | impide la fuga | convierte una fuga silenciosa en una detectada, avisa («YA SALIÓ») y corta lo que siga |
| Qué no ve | Workers, service workers, otras puertas | ráfagas paralelas, cuerpos > 256 KB (se puede rellenar), WebSocket (solo el saludo), WebRTC |

- Mismos detectores que el hook (`core/netscan.js`, compartido). Solo actúa en nivel de bloqueo; en aviso solo cuenta. Respeta lo que la persona aprobó con el aviso del hook (por pestaña y destino, 60 s). Se apaga con `networkNet: false`.
- Corta con una regla de sesión (`declarativeNetRequest`): limitada a la pestaña si la hay; si la petición viene de un service worker (sin pestaña), cubre ese destino hasta cerrar el navegador.
- **Permisos:** `webRequest`, `declarativeNetRequestWithHostAccess` y `host_permissions: <all_urls>`. Según la tabla oficial de Chrome (30-nov-2026) los dos primeros **no muestran advertencia** (`declarativeNetRequest` sin `WithHostAccess` sí: «Bloquear contenido en cualquier página», por eso no se usa). **No verificado:** el efecto de `host_permissions` sobre la advertencia; confirmarlo al subir a la tienda (si pide aceptar de nuevo, Chrome desactiva la extensión hasta que la persona acepte).
- **Costo:** 0.5 ms por POST típico de 1 KB, 12 ms por 50 KB, 0 sin cuerpo ni query; en el service worker, no en la página.
- **Pruebas:** 15 en el service worker simulado (4 mutaciones, cada una hace fallar una), 5 de paridad de escaneo y 9 en Chromium real (con control sin extensión). Hallazgo al refactorizar: borré por error dos bloques de `isolated.js` y las 61 pruebas unitarias **pasaron igual**; solo lo atrapó el e2e. Lección: el content script solo se prueba de verdad en Chromium.
- **Pendiente:** si se quiere evitar la 1.ª petición hace falta bloquear en el camino, que MV3 solo permite a extensiones instaladas por política de empresa (`webRequestBlocking`). Es una vía posible para el despliegue empresarial.

## 5. `target="_blank"` bloqueado por el bloqueador de ventanas
**Estado (fase 1):** no se reproduce en el flujo de aprobación (pruebas e2e: la ventana se abre y el dato llega). Queda **sin verificar** contra el bloqueador real: Playwright lo apaga y no se pudo activar aquí. Probar a mano en Chrome, con un iframe de otro origen. Si falla, aplicar la idea de abajo.
**Idea:** al aprobar, abrir una ventana en blanco **dentro del clic de aprobación** (hay gesto del usuario) y enviar el formulario hacia ella con `form.target`. **Se mide:** prueba e2e con formulario `_blank`. **S**

## 6. Avisos dentro de iframes chicos
**Estado (fase 1): hecho.** Relevo por el service worker (`relay-show` / `overlay-show` / `relay-result`) para marcos < 560×420; con pruebas e2e.
**Idea:** mandar el aviso al **marco superior** (`chrome.tabs.sendMessage` con `frameId: 0`) y devolver la decisión al iframe origen. **Se mide:** e2e con iframe de 200×100 y botón visible. **S**

## 7. Reputación no es en tiempo real
**Estado (fase 3): hecho** — ver [`docs/lista-firmada.md`](lista-firmada.md).
- Un workflow de GitHub reconstruye la lista cada día, la **firma con ECDSA P-256** (no Ed25519: el WebCrypto de Chrome solo lo trae desde la 137 y el mínimo soportado es la 116) y la publica en `gh-pages/lista/`.
- La extensión la baja (≈1.24 MB comprimido), verifica la firma, exige que sea más nueva y que no sea < 50 % de la actual, y si algo falla sigue con la anterior. Se apaga en el menú o con `autoUpdate: false`.
- **Pruebas:** 13 del núcleo (con pruebas de mutación: romper la firma, el rollback o la fecha futura hace fallar alguna), 10 con el service worker simulado y 8 en Chromium real (la verificación ECDSA corre en el service worker de verdad). Un hallazgo: una entrada basura de Tranco (`_wildcard_.ph`) no pasaba el validador; se corrigió en `build-data`, no relajando el cliente.
- **Pendiente para publicarlo (no es código):** poner el secreto `UPDATE_SIGNING_KEY`, correr el workflow una vez, subir la versión de la extensión, **declarar la descarga en el panel de la tienda y publicar la política de privacidad nueva antes de la versión**.

## 8. Dominio nuevo y sin señales queda en «avisar»
**Estado (fase 3): descartado, con evidencia.** La idea era un filtro de dominios recién registrados (NRD) para subir el riesgo de un desconocido. Se midió antes de construirlo, con el feed gratuito de WhoisDS (términos: reutilizable, incluso comercialmente, sin licencia; **tope de 70,000 dominios por día**, es una muestra y no el total), 11 días = 766,294 dominios únicos:

| Conjunto | En el NRD |
|---|---|
| Phishing.Database (290,575 dominios registrables) | 53 → **0.02 %** |
| Tranco top 10k (legítimos) | 2 → **0.02 %** |
| Tranco 10k–210k, 40 mil al azar (legítimos) | 7 → **0.02 %** |
| OpenPhish, 273 dominios **frescos** | **0** (235 ya están en hosting de usuarios, que el motor marca; de los otros 38, ninguno) |

La señal no separa phishing de legítimo: se quedaría en ruido. **No se implementa.** Dos reservas honestas: (1) el feed gratuito es una muestra con tope (no sé qué fracción del total), uno completo de pago podría comportarse distinto, pero no hay datos para afirmarlo; (2) la muestra fresca (273) es chica. Se reabre si hay una fuente completa y gratuita con licencia clara.
**Corrección al plan original:** decía que con riesgo ~0.6 «una CLABE en un dominio nuevo pasa de 0.36 a bloqueo». Era un error de cuenta: 0.9 × 0.6 = 0.54, que sigue siendo aviso.

## 9. Política administrada tarda en llegar
**Estado (fase 1): hecho.** Respaldo en `storage.local`; `tests/background-policy.test.cjs` (5 pruebas; 4 fallan sin el arreglo).
**Idea:** guardar la última política administrada en `chrome.storage.local` y aplicarla desde el arranque mientras `storage.managed` responde; la fresca la reemplaza. **Se mide:** arranque en frío con `allowOverride: false` no permite saltarse el aviso en los primeros segundos. **S**

## 10. Firefox
Cambios previstos: `browser_specific_settings`, `background.scripts` en vez de service worker, verificar el mundo `MAIN` (Firefox 128+) y el canal privado (`relatedTarget`) y las capas de red. Publicar en AMO. **Se mide:** e2e con Playwright-Firefox. **L**

---

## Pendientes que no son código
- **ID de la Chrome Web Store:** las políticas de `docs/politica/*-chrome.*` siguen con el ID de desarrollo; cambiarlo por el que asignó la tienda.
- **Edge:** publicar en Edge Add-ons y poner su ID en `docs/politica/*-edge.*` (ver `docs/edge.md`).
- **Ficha técnica y pitch:** regenerar los PDF/videos con las cifras nuevas (Red Team 20/21 desde v1.1.1).
