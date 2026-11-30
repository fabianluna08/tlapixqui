# Plan para cerrar las limitaciones

Fuente: «Limitaciones honestas» del README. Cada punto trae qué se hace, cómo se mide que funcionó y cuánto cuesta. Regla del plan: **ninguna limitación se da por cerrada sin un ataque nuevo en el Red Team** (`demo/public/redteam.js`) que antes llegaba y después se detiene, y sin que los falsos positivos de `npm run eval` se queden en 0.2 %.

Esfuerzo: **S** = una tarde · **M** = unos días · **L** = una a dos semanas.

## Orden recomendado

| Fase | Qué | Esfuerzo | Por qué primero |
|---|---|---|---|
| 1 ✔ | Rápidos y sin riesgo: #5 `target="_blank"`, #6 avisos en iframes, #9 política tardía | S + S + S | Defectos de uso reales, sin permisos nuevos |
| 2 | Red de seguridad en la red: #3 y #4 con `webRequest` | L | Cierra de golpe «otra puerta» y los service workers |
| 3 | Datos al día: #7 lista firmada y #8 dominios recién registrados | M + M | Es lo que más mueve la detección de phishing nuevo |
| 4 | Cifrado y teclas sueltas: #1 y #2 | M + M | Lo más difícil; se apoya en la fase 2 |
| 5 | Firefox | L | Ampliar alcance, no seguridad |

---

## 1. Cifrado por la página (XOR, AES)

**Hoy:** el dato sale irreconocible. Es el único ataque del Red Team que llega.
**Idea:** no intentar descifrar; mirar **antes** del cifrado y mirar **después** con otra señal.
- **Antes:** en el hook MAIN envolver `btoa`, `TextEncoder.prototype.encode`, `crypto.subtle.encrypt/digest/sign` y `String.fromCharCode.apply`; pasar su entrada por los detectores y, si hay dato sensible y luego sale una petición opaca a ese destino, tratarla como hallazgo. Cubre AES/WebCrypto y casi todos los kits reales.
- **Después:** carga opaca (alta entropía, base64 largo) **+** campo sensible con valor escrito por la persona **+** destino riesgoso → aviso. No bloquea nada sin las tres cosas juntas.
**No cerrará:** un cifrado hecho con aritmética propia sobre `charCodeAt` (el XOR del Red Team) sin pasar por ninguna API envuelta. La señal «después» es la que lo atrapa; sin ella queda como límite declarado.
**Se mide:** nuevos ataques `aes-webcrypto`, `xor-con-btoa` y `xor-puro`; los dos primeros deben detenerse, el tercero sólo con la señal combinada.
**Riesgo:** falsos positivos con apps legítimas que cifran (banca real). Mitigación: sólo cuenta si el destino es gris o peor. **M**

## 2. Un carácter por petición

**Hoy (v1.1.1):** se reconoce al 6.º carácter; los primeros 5 salen. No cubre mezcla de campos, pausas > 15 s ni reparto entre hosts.
- **Bajar a 2–3 caracteres** cuando el flujo coincide con lo que la persona **tecleó de verdad** (`typedDigits` ya existe): si dos peticiones seguidas llevan exactamente los dos últimos dígitos tecleados en un campo sensible, se corta desde la 3.ª.
- **Pausas:** tolerar pausas largas si hay correlación con el teclado (la persona escribe despacio).
- **Reparto entre hosts y mezcla de campos:** agrupar por **dominio registrable** (no por host) y por **secuencia de pertenencia** al campo tecleado, no por nombre de parámetro.
**Se mide:** ataques `teclazo-lento` (20 s entre teclas), `teclazo-hosts` (rota subdominios) y `teclazo-mezcla`; y «caracteres filtrados» baja de 5 a ≤ 2 en el caso base.
**Riesgo:** correlación con teclado = más estado en el content script; hay que acotarlo y borrarlo (privacidad). **M**

## 3. Fuera del alcance del navegador (service workers, WebRTC)

**Hoy:** el content script no ve un `fetch` hecho por un service worker que la página registró ni un `RTCDataChannel`.
- **WebRTC:** envolver `RTCDataChannel.prototype.send` en el hook MAIN. **S**
- **Service workers:** no se pueden envolver desde la página; se cubren con la **capa de red** (punto 4). **Depende de #4**
- **Apps de escritorio y llamadas:** fuera de alcance de una extensión; se mantiene como límite declarado (honesto).
**Se mide:** ataques `webrtc-datachannel` y `service-worker-fetch`.

## 4. «Otra puerta» para un `fetch` limpio

**Hoy:** se detienen `iframe.contentWindow.fetch` y `frames[n]`; un atacante adaptativo busca otra.
**Idea de fondo:** dejar de jugar al gato y al ratón en la página y agregar una **red de seguridad independiente de la API**: `chrome.webRequest.onBeforeRequest` con `requestBody` (observacional en MV3) en el service worker, que ve **cualquier** petición, también las de workers.
- Detecta el contenido con el mismo motor; si lo encuentra y el destino es de bloqueo, agrega el host a una regla dinámica de `declarativeNetRequest` (corta lo siguiente) y avisa a la pestaña.
- **Límite honesto:** en MV3 `webRequest` es sólo de observación; la primera petición ya salió. Por eso es una **red**, no la barrera principal (que sigue siendo el hook).
- **Costo:** permiso `webRequest` + `<all_urls>` ya concedido; hay que revisar con la Chrome Web Store y actualizar la política de privacidad. Es el cambio más sensible de revisión.
**Se mide:** ataque `puerta-nueva` (p. ej. `fetch` obtenido de un `<iframe srcdoc>` o de `Worker`) que hoy llegaría; con la red debe cortarse a partir de la 2.ª petición. **L**

## 5. `target="_blank"` bloqueado por el bloqueador de ventanas
**Estado (fase 1):** no se reproduce en el flujo de aprobación (pruebas e2e: la ventana se abre y el dato llega). Queda **sin verificar** contra el bloqueador real: Playwright lo apaga y no se pudo activar aquí. Probar a mano en Chrome, con un iframe de otro origen. Si falla, aplicar la idea de abajo.
**Idea:** al aprobar, abrir una ventana en blanco **dentro del clic de aprobación** (hay gesto del usuario) y enviar el formulario hacia ella con `form.target`. **Se mide:** prueba e2e con formulario `_blank`. **S**

## 6. Avisos dentro de iframes chicos
**Estado (fase 1): hecho.** Relevo por el service worker (`relay-show` / `overlay-show` / `relay-result`) para marcos < 560×420; con pruebas e2e.
**Idea:** mandar el aviso al **marco superior** (`chrome.tabs.sendMessage` con `frameId: 0`) y devolver la decisión al iframe origen. **Se mide:** e2e con iframe de 200×100 y botón visible. **S**

## 7. Reputación no es en tiempo real
- **Actualización diaria firmada:** un workflow de GitHub Actions regenera `threats-feed` y `popular` cada día, lo **firma con Ed25519**, y la extensión descarga el paquete (≈1.5 MB, sin consultar sitio por sitio) y verifica la firma antes de usarlo. Los datos no son código: cumple la política de código remoto de la tienda.
- Tranco con el filtro de imitadores ya incluido (v1.1.1). El popup muestra la fecha.
**Se mide:** una lista alterada o con firma inválida se rechaza (prueba); la antigüedad máxima baja de ~30 días a ≤ 2. **M**

## 8. Dominio nuevo y sin señales queda en «avisar»
**Idea:** agregar un filtro de Bloom de **dominios recién registrados** (feeds públicos de NRD) a la actualización diaria; «registrado hace < 30 días» sube el riesgo del desconocido de 0.4 a ~0.6 sin consultar a nadie (nada sale del navegador).
**Se mide:** CLABE en dominio nuevo pasa de 0.36 a bloqueo en el conjunto de prueba; falsos positivos sobre sitios legítimos recientes (revisar con Tranco). **M**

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
