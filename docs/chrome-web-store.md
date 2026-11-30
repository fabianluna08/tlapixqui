# Subir Tlapixqui a la Chrome Web Store

Todo lo que pide el panel de desarrollador, listo para copiar y pegar. Generar el paquete y las imágenes:

```
npm run store
```

Deja en `dist/`:

| Archivo | Para qué |
|---|---|
| `tlapixqui-chrome-web-store-v1.1.0.zip` | El paquete que se sube. Es `extension/` **sin** el campo `key` del manifest (la tienda lo rechaza y asigna su propio ID) y con `LICENSE.txt` |
| `store/1-bloqueo-imitacion.png` … `store/5-menu-mis-sitios.png` | Capturas 1280×800 |
| `store/mosaico-440x280.png` | Mosaico promocional pequeño |
| `store/marquesina-1400x560.png` | Marquesina (opcional) |
| `store/icono-128.png` | Ícono de la tienda |

Las capturas se generan con la extensión real en modo Protección contra el laboratorio local: ningún dato de prueba sale de la máquina.

## Pasos (≈15 minutos)

1. Entrar a https://chrome.google.com/webstore/devconsole con la cuenta de Google que será la dueña (con verificación en dos pasos).
2. Registrarse como desarrollador y pagar la cuota única (5 USD al escribir esto; el panel muestra el monto exacto).
3. **Nuevo elemento** → subir `dist/tlapixqui-chrome-web-store-v1.1.0.zip`.
4. Llenar las pestañas **Ficha de Play Store**, **Privacidad** y **Distribución** con los textos de abajo.
5. **Enviar para revisión.** Suele tardar de días a un par de semanas; con acceso a todos los sitios, la revisión es más detallada.
6. Cuando la aprueben, copiar el **ID** que asignó la tienda y actualizar `docs/politica/` (ver al final).

## Ficha

**Nombre:** Tlapixqui: protección contra phishing y fraude bancario

Sale del `name` del manifest (55 de 75 caracteres). La marca sola no dice qué hace ni aparece al buscar «phishing»
o «fraude». El `short_name` sigue siendo «Tlapixqui» para la barra y los menús, donde no cabe uno largo. Sin
nombres de bancos en el título: podría leerse como imitación o respaldo y es causa de rechazo.

**Resumen** (va en el manifest, 106 de 132 caracteres):

> El que guarda: detiene tarjeta, CLABE, CURP, RFC, NSS y clave de elector cuando van a un destino riesgoso.

**Categoría:** Privacidad y seguridad (o la más cercana que ofrezca el panel).

**Idioma:** Español (Latinoamérica).

**Descripción:**

```
Tu dato vale según a dónde va.

Tlapixqui («el que guarda», en náhuatl) detiene tus datos sensibles cuando van a un sitio peligroso y los deja pasar cuando el sitio es confiable. Pensado para México.

QUÉ PROTEGE
• Tarjetas (Visa, Mastercard, Amex), validadas con el algoritmo de Luhn
• CLABE, con su dígito de control y el catálogo de bancos de Banxico
• CURP, RFC, NSS del IMSS y clave de elector del INE
• Contraseñas

CÓMO DECIDE
riesgo = sensibilidad del dato × riesgo del destino
Una CLABE hacia un sitio que imita a tu banco se bloquea. La misma CLABE hacia el dominio oficial del banco pasa sin molestar. Cada aviso te explica el porqué con el cálculo.

El destino se califica con señales como:
• Imitación de marcas mexicanas (bancos, SAT, IMSS, paqueterías, tiendas), incluidos errores de dedo, letras de otros alfabetos y subdominios engañosos
• Lista de 390 mil dominios de phishing (Phishing.Database)
• Canales que usan los ladrones de datos: bots de Telegram, webhooks de Discord
• Dominios generados por malware, IPs directas, hosting gratuito, sitios sin cifrar

TAMBIÉN
• Aviso antes de escribir: si el sitio ya es peligroso, te avisa al dar clic en el campo, antes de la primera tecla
• Mis sitios: marca tus sitios de confianza o bloquéalos con un clic
• Modo sombra para medir antes de bloquear y modo demo para presentaciones
• Para empresas: configurable por política (GPO, Intune, macOS, Linux)

PRIVACIDAD
Sin servidor propio: todo se revisa en tu navegador. El dato completo nunca sale de la página; solo se guardan tus ajustes y un contador de totales en tu equipo. La única petición de red es la descarga diaria de la lista pública de phishing (archivo firmado, sin enviar nada tuyo); se puede apagar en el menú.

Tlapixqui no está afiliado a ninguno de los bancos, empresas ni dependencias que menciona; sus nombres se usan solo para detectar imitaciones.
```

**Sitio web:** https://github.com/fabianluna08/tlapixqui

**URL de asistencia:** https://github.com/fabianluna08/tlapixqui

## Privacidad

**Propósito único:**

> Proteger a la persona de enviar datos sensibles (tarjetas, CLABE, CURP, RFC, NSS, clave de elector y contraseñas) a sitios riesgosos: revisa cada envío dentro del navegador y lo deja pasar, avisa o lo detiene según qué tan sensible es el dato y qué tan riesgoso es el destino.

**Justificación de permisos:**

| Permiso | Justificación |
|---|---|
| `storage` | Guardar en el equipo los ajustes de la persona (modo de protección, sitios de confianza y bloqueados) y un contador local de totales. Además, leer la política administrada (`storage.managed`) cuando una organización configura la extensión. Nada se envía fuera del navegador. |
| `activeTab` | Cuando la persona abre el menú de la extensión, leer el dominio de la pestaña actual para rellenar «Mis sitios» y que pueda marcarlo como de confianza o bloqueado con un clic. Solo se usa al abrir el menú. |
| `webRequest` | Red de seguridad: observar (sin poder cancelar ni modificar) las peticiones que la página hace por canales donde el script de contenido no llega: Web Workers y service workers de la página. Se lee el contenido localmente, solo para reconocer datos sensibles (tarjeta, CLABE, CURP…) enviados a un sitio riesgoso; nada se guarda ni se envía. Si encuentra uno, avisa a la persona y corta lo que siga hacia ese destino. Se puede apagar con la política `networkNet: false`. |
| `declarativeNetRequestWithHostAccess` | Solo para cortar, con una regla de sesión (se borra al cerrar el navegador) y limitada a la pestaña, las peticiones siguientes hacia un destino que acaba de recibir un dato sensible. No bloquea contenido de forma general; las reglas las crea la extensión únicamente tras esa detección. |
| `host_permissions` (`<all_urls>`) | Necesario para que `webRequest` y la regla de corte funcionen en cualquier destino (el phishing puede estar en cualquier dominio). Es el mismo alcance que ya tienen los scripts de contenido. |
| Permiso de host (scripts de contenido en `<all_urls>`) | El phishing puede estar en cualquier dominio, incluidos los recién creados, así que la revisión tiene que correr en todas las páginas. El script de contenido detecta datos sensibles en formularios y envíos (form, fetch, XHR, sendBeacon, WebSocket) antes de que salgan de la página y muestra el aviso. Se ejecuta al inicio del documento y en todos los marcos porque los kits de phishing envían desde iframes y con JavaScript. No lee ni guarda el historial y no hace peticiones de red. |

> **Antes de subir la versión con la red de seguridad:** `webRequest` y `declarativeNetRequestWithHostAccess` **no muestran advertencia de instalación** según la tabla oficial de permisos de Chrome (verificado el 30 de noviembre de 2026). Lo que esa tabla **no dice** es si agregar `host_permissions: ["<all_urls>"]` cambia la advertencia respecto a los scripts de contenido en `<all_urls>` que ya existen. Confírmalo al subir el borrador: si el panel anuncia permisos nuevos o advierte que los usuarios tendrán que volver a aceptar, evalúa antes de publicar, porque Chrome **desactiva la extensión** hasta que la persona acepte.

**¿Usa código remoto?** No. Todo el **código** va dentro del paquete y la extensión nunca descarga ni ejecuta código. Desde la v1.1.1 descarga cada día un archivo de **datos** (la lista de dominios de phishing) desde `fabianluna08.github.io/tlapixqui/lista/lista.json`; solo lo acepta si su firma ECDSA verifica con la llave pública empaquetada, no lo ejecuta ni lo interpreta como código, y se puede apagar (menú o política `autoUpdate`). Declarar esto en el panel (pestaña Privacidad) **antes** de publicar esa versión.

**Uso de datos:** aunque nada sale del navegador, **hay que declararlo**. Las preguntas frecuentes de Google
(User Data FAQ, Q3) dicen: «Extensions are required to disclose how they handle user data, even when data is
processed or stored locally». «Handle» incluye leer y usar el dato. Este formulario se muestra en público en la ficha.

| Categoría | Marcar | Por qué |
|---|---|---|
| Información de identificación personal | Sí | Lee CURP, RFC, NSS y clave de elector |
| Información de salud | No | No la busca ni la usa |
| Información financiera y de pagos | Sí | Lee tarjeta y CLABE |
| Información de autenticación | Sí | Revisa contraseñas |
| Comunicaciones personales | Sí | Revisa el cuerpo de lo que envía la página, incluidos correos y mensajes, para buscar datos sensibles |
| Ubicación | No | No lee IP, GPS ni región |
| Historial web | No | Lee la URL actual solo al revisar un envío; no guarda una lista de páginas |
| Actividad del usuario | Sí | Vigila las peticiones de red de la página y lo que se escribe en campos de contraseña |
| Contenido de sitios web | Sí | Lee formularios y lo que la página envía |

Certificar las tres declaraciones: no se vende ni se transfiere a terceros, no se usa para fines ajenos al propósito
único, no se usa para evaluar solvencia ni otorgar préstamos. La política de privacidad describe exactamente estas
mismas categorías (Google pide que coincidan).

**Política de privacidad:** https://fabianluna08.github.io/tlapixqui/privacidad.html

**Instrucciones para el revisor** (si el panel las pide):

```
No requiere cuenta ni configuración. Para probarla:
1. Abra el menú de la extensión → «¿Qué tan riesgoso es este destino?» → escriba banorte-seguro.example → Evaluar. Resultado: riesgo 0.9, imita a banorte.com.
2. Abra https://httpbin.org/forms/post, escriba la tarjeta de prueba 4242 4242 4242 4242 en el campo «Telephone» y envíe. Aparece el aviso ámbar «Revisa antes de enviar» (dominio desconocido): puede cancelar.
3. En el menú, cambie a modo «Demo»: muestra el veredicto y nunca envía nada.
La extensión no hace peticiones de red; todo se evalúa en el navegador.
```

## Distribución

**Visibilidad:** para el hackatón conviene **No listada**: solo la instala quien tenga el enlace, no aparece en búsquedas. Se puede cambiar a Pública después.

**Regiones:** México (o todas).

## Después de la aprobación

1. **Hecho:** el ID de la tienda es `ifpbebfoljajphnekdgmmdbkaomjdmgg` y ya está en `docs/politica/*-chrome.*` y en el README. El ID cambia: el de desarrollo (`lgomdhphngidkmobiplohhdaembhnocp`, fijo por la `key` del manifest) no sirve para la versión de la tienda. Reemplazarlo por el ID de la tienda en `docs/politica/windows-chrome.reg`, `linux-chrome.json` y `macos-chrome.mobileconfig`, y en el README.
2. Cada versión nueva: subir `version` en `extension/manifest.json`, correr `npm run store` y subir el zip en el panel. Cada actualización pasa por revisión.

## Riesgos que conviene saber

- **Nombres de marcas:** la descripción los menciona para describir lo que detecta, sin logos, y aclara que no hay afiliación.
- **Ganchos en la página** (`content/main-hook.js` corre en el mundo MAIN y envuelve `fetch`, `XMLHttpRequest`, etc.): el revisor puede preguntar. La justificación del permiso de host lo explica; el código no está ofuscado y es legible.
- **Listas de amenazas:** van empaquetadas y solo se actualizan con una versión nueva. OpenPhish no se incluye porque sus términos prohíben redistribuirlo.
