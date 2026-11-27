# Pitch: guion, láminas y preguntas difíciles

Todos los números de aquí salen de `docs/evaluacion.md`, `docs/e2e-report.json` y `docs/replay-report.json`.
Si recompilan datos o cambian el motor, vuelvan a correr `npm run eval && npm run e2e` y actualicen.
La app del teléfono todavía no tiene números propios: usa el mismo motor, pero no se ha medido como revisor de
enlaces. No digan cifras de la app que no estén aquí.

**La historia en una frase:** *Tlapixqui detiene tu dato antes de que llegue a un sitio falso: en la computadora,
revisa lo que envías; en el teléfono, revisa el enlace antes de que lo abras. Sin servidor: nada sale de tu equipo.*

## Por qué el dato y no solo el dominio (DNS)

En una línea: *«Un filtro DNS te dice a dónde vas. Nosotros sabemos qué te están quitando.»*

El daño no ocurre al visitar un sitio, sino cuando el dato sale hacia él. Mirar solo el dominio obliga a elegir
entre bloquear de más o de menos; sumar el dato permite ser estricto solo cuando importa.

1. **Con solo el dominio se bloquea de más o de menos.** La mayoría de los sitios son desconocidos (tiendas
   nuevas, negocios pequeños). Bloquearlos rompe medio internet; dejarlos pasar deja pasar el phishing nuevo.
   Con el dato, el mismo sitio desconocido (0.4) recibe trato distinto:

   | Mismo sitio desconocido | Resultado |
   |---|---|
   | Buscar algo o dejar tu nombre | Pasa: no hay dato sensible |
   | Contraseña (0.7 × 0.4 = 0.28) | Pasa |
   | Tarjeta (1.0 × 0.4 = 0.40) | Avisa: la persona decide |
   | Tarjeta hacia un sitio que imita a su banco (1.0 × 0.9) | Bloquea |

2. **El mismo dominio puede ser legítimo o una trampa.** Google Forms tiene millones de formularios legítimos,
   pero una tarjeta hacia uno es casi siempre fraude. `api.telegram.org` es popular, pero una CLABE hacia
   `/bot…/sendMessage` es como los kits sacan los datos. DNS solo ve el nombre, no la ruta ni lo que se envía.
3. **La red ve cada vez menos.** DNS cifrado (DoH) y ECH esconden el destino, y el contenido va cifrado. El único
   lugar donde se ven juntos el dato y el destino es el navegador.
4. **No todas las fugas son phishing.** Pegar CURPs en una herramienta web desconocida o mandar la CLABE de la
   empresa al formulario equivocado: no hay sitio malicioso que bloquear, el problema es qué dato salió (DLP).
5. **Las reglas dependen del dato.** Una tarjeta la regula PCI DSS; CURP y CLABE, la LFPDPPP. Saber qué dato es
   permite políticas por tipo y avisos que explican qué se protegió.

El DNS sigue siendo útil como complemento (protege todas las apps, no solo el navegador): es la capa de la v2.

## Demo de 2 minutos

**Preparación**

- Computadora: extensión en **modo Demo**, `npm run lab`, `http://banco-ejemplo.localhost:8787/split.html` en
  pantalla completa, y `docs/demo-respaldo.mp4` abierto en otra pestaña por si algo falla.
- Teléfono: app instalada desde https://fabianluna08.github.io/tlapixqui/ y un SMS o WhatsApp **que ustedes se
  manden antes**, con este texto: `BBVA: Tu cuenta fue bloqueada. Verifica en https://bbva-mx-seguridad.com/login`.
  Proyecten el teléfono (duplicar pantalla) o pásenlo al jurado.
- Plan B del teléfono: abrir la app en la computadora y usar *Prueba con mensajes de ejemplo → Banco falso*.
- QR para la lámina de cierre: en Chrome, abrir la app → menú ⋮ → *Compartir* → *Crear código QR* → descargar.

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0:00–0:15 | Señalar las dos mitades | «La misma CLABE en las dos ventanas. Lo único distinto es a dónde va.» |
| 0:15–0:35 | Clic **dentro del campo CLABE** de la izquierda | «Ni siquiera escribí. Hay páginas falsas que mandan cada tecla en cuanto la presionas, así que Tlapixqui avisa *antes*: CLABE 0.9 por imitación 0.9 = 0.81.» Elegir *Entiendo el riesgo, escribir*. |
| 0:35–0:55 | Clic en *Confirmar* izquierda | «Y si aun así lo envío: XDP_DROP. El dominio contiene “banorte”, pero no es banorte.com.» |
| 0:55–1:10 | Clic en *Confirmar* derecha | «Misma CLABE, banorte.com: riesgo cero, pasa. Y en modo demo no le mandamos nada al banco real.» |
| 1:10–1:45 | Teléfono: mantener presionado el enlace del SMS → *Compartir* → *Tlapixqui* | «En el celular no hay extensiones, y por ahí llega el phishing. El mismo motor revisa el enlace antes de abrirlo: PELIGRO, imita a BBVA. Sin internet, y el mensaje no sale del teléfono.» |
| 1:45–2:00 | Abrir `/remate.html` | «Detectar el dato es lo fácil. Lo que decide es a dónde va.» |

Si van justos, se recorta el paso del *Confirmar* derecha. El bonus DGA (`/bonus`, «qx7v2kz9plm4tb») queda para
preguntas: da 0.63, rojo. Para enseñar el ámbar: `/tarjeta`, «Tarjeta 1.0 × desconocido 0.4 = 0.40».

Ensayado en Chromium: en modo demo, dentro de la pantalla dividida, el clic en la CLABE de la izquierda muestra
«Antes de escribir», en la derecha no, y después *Confirmar* da un aviso en cada mitad sin que llegue ningún POST.

## Siete láminas

1. **Problema.** Nombre en 10 segundos: «Somos Hijos de XDP; el proyecto se llama Tlapixqui, “el que guarda” en
   náhuatl». Luego tres líneas: el phishing no roba, pide; la CLABE viaja igual a un banco real que a uno falso;
   y el enlace llega al celular, donde no hay protección.
2. **La fórmula.** `riesgo = sensibilidad × riesgo del destino`, los tres estados con sus colores y los dos
   ejemplos de la demo (0.81 y 0).
3. **Demo en vivo.** Pantalla dividida + teléfono.
4. **Profundidad.** Una fila por pieza, con un número cada una:
   - Tarjeta con Luhn, CLABE 3-7-1 con catálogo de Banxico, CURP y RFC con dígito verificador, **NSS** (Luhn + contexto) y **clave de elector**.
   - Imitación de marca, homógrafos y typosquatting: 70.1% del phishing contra marcas mexicanas con la CLABE bloqueada, sin listas.
   - DGA con bigramas: 52.3% de 25 familias con 0.26% de falsos positivos (la entropía sola: 7.5%).
   - 391,935 dominios de phishing en 1.1 MB, sin red.
   - **Aviso antes de escribir**, y aviso blindado: shadow DOM cerrado, top layer, `isTrusted`, vuelve si lo borran.
   - Red Team: 19 de 21 técnicas detenidas; sin la extensión llegan 19 de 19. Pruebas en navegador: 16 de 16.
5. **En todos lados.** Tres columnas:
   - *Computadora:* extensión de Chrome, enviada a la Chrome Web Store (decir «en revisión» solo si ya la subieron).
   - *Teléfono:* app que se instala desde el navegador, revisa enlaces de SMS y WhatsApp, funciona sin internet.
   - *Empresa:* política por GPO, Intune, macOS o Linux; modo sombra para medir antes de bloquear.
6. **Límites honestos y v2.** Lo que todavía nos gana (cifrado por la página, un carácter por petición: el aviso
   antes de escribir lo reduce, no lo elimina), en el teléfono hay que compartir el enlace, y las listas se
   actualizan con cada versión. v2: filtro DNS local en Android para proteger todas las apps, y los ganchos eBPF
   del plan (XDP en el gateway, tc/cgroup_skb en el equipo, la extensión para el contenido).
7. **Cierre.** Tagline, QR a la app y equipo. Repositorio: github.com/fabianluna08/tlapixqui.

Identidad: escudo con el paquete que intenta salir por una puerta (`brand/logo.svg`), rojo `#F2555A`,
verde `#2FBF71`, neutro `#0E1116`, mono para `XDP_DROP` y la línea de cálculo. Imágenes listas en `docs/img/` y,
tras `npm run store`, en `dist/store/` (incluye «Antes de escribir» y el menú).

## Preguntas difíciles

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué no basta con bloquear dominios por DNS? | Porque el daño ocurre cuando el dato sale, no al visitar. Solo con el dominio hay que bloquear todos los sitios desconocidos (rompe internet) o dejarlos pasar (pasa el phishing nuevo). Con el dato, el mismo sitio desconocido deja pasar una búsqueda, avisa con una tarjeta y bloquea si además imita a un banco. Y DNS no ve la ruta (Google Forms, bots de Telegram) ni el contenido. «Un filtro DNS te dice a dónde vas; nosotros sabemos qué te están quitando.» |
| ¿Esto no es solo regex? | El regex encuentra candidatos; Luhn y los dígitos verificadores deciden. Una CLABE al azar con banco válido pasa 1 de cada 10 veces el dígito; además exigimos que el banco exista en el catálogo de Banxico. |
| ¿Y si el sitio envía por fetch? | Lo cubrimos, y también XHR, sendBeacon, WebSocket, `form.submit()`, imágenes, `window.open`, `location.href` y formularios en Shadow DOM. El Red Team lo demuestra con llegada real al servidor. |
| ¿Y si manda cada tecla por separado? | Ninguna petición lleva el dato completo, así que la revisión del envío no lo ve. Por eso, si el sitio ya es peligroso, avisamos al dar clic en el campo, antes de la primera tecla. Si la persona decide escribir de todos modos, ese hueco sigue abierto: es un límite declarado. |
| ¿El aviso antes de escribir no estorba? | Solo aparece donde el envío ya se bloquearía (rojo, ≥ 0.6). En un sitio que solo es desconocido no sale. Se apaga por política (`preWarn`). |
| ¿Cómo sé que su Red Team no está arreglado? | Corremos los mismos ataques sin la extensión: llegan 19 de 19. Con la extensión se detienen 19 de 21. |
| ¿Y un dominio nuevo que no esté en ninguna lista? | Sin listas, la mitad del phishing real ya trae una señal concreta (49.5% de 30 mil dominios); en el que usa marcas mexicanas bloqueamos la CLABE en 70.1%. Sin señales, una tarjeta pide confirmación, nunca pasa en silencio. |
| ¿Y en el celular? | Chrome en Android y iPhone no acepta extensiones. Por eso la app revisa el enlace antes de abrirlo, con el mismo motor: aparece en *Compartir*, funciona sin internet y el mensaje no sale del teléfono. Límite: hay que compartir el enlace; protege a quien duda. v2: filtro DNS local en Android. |
| ¿Quién la va a instalar? | Las empresas: el área de TI la instala a todo el personal con una política (GPO, Intune) y nadie tiene que hacer nada. Para personas, la tienda de Chrome y la app del teléfono. |
| ¿En qué es mejor que Safe Browsing o un antivirus? | Es complementaria. Ellos dependen de listas, que llegan tarde; nosotros detectamos imitaciones de marcas mexicanas sin listas y validamos CLABE, CURP, RFC, NSS e INE, que ellos no reconocen. Y no mandamos tus páginas a ningún servidor. |
| ¿Y si el phishing está en Google Forms o GitHub Pages? | El hosting de usuarios nunca se considera confiable aunque sea popular. La lista salió del feed real: `duckdns.org` sola tiene 16 mil phishings. |
| ¿Y si mandan el dato a Telegram? | Es como trabajan los kits reales. `api.telegram.org` es popular, pero `/bot…/sendMessage` es canal de exfiltración: 0.9. |
| ¿Por qué XDP si es una extensión? | El nombre del equipo viene de nuestro trabajo en red. En v2 la reputación vive en XDP en el gateway y en tc egress en el equipo. XDP solo ve tráfico de entrada; la salida del equipo se revisa con tc o cgroup_skb. |
| ¿Qué permisos pide? | `storage` (ajustes y contador en el equipo) y `activeTab` (leer el dominio de la pestaña solo al abrir el menú). Ninguno de red. Sí corre en todos los sitios para ver formularios, y nada sale del navegador. |
| ¿Y los falsos positivos? | 0.2% de 40 mil dominios legítimos al azar y 0% de los 10 mil más populares reciben una señal fuerte. La misma tarjeta a un banco o procesador de pagos pasa. Si algo se marca de más, la persona lo marca como sitio de confianza en «Mis sitios». |
| ¿El NSS no se confunde con un teléfono? | Solo cuenta si el campo o el texto dice «NSS», «IMSS» o «seguro social»; además debe pasar el dígito verificador. Un número suelto de 11 dígitos no dispara nada. |
| ¿La página puede apagar el aviso? | Está en un shadow root cerrado y en la top layer. Si lo borran, vuelve; los clics sintéticos no cuentan (`isTrusted`). Es una de las pruebas del Red Team. |
| ¿No es invasivo? | Todo es local y sin historial. El dato completo ni siquiera llega al service worker: solo el tipo y `····1234`. La persona siempre puede enviar de todos modos, salvo que su empresa lo impida por política. Política de privacidad publicada. |
| ¿De dónde salen las listas y pueden usarlas? | Phishing.Database (MIT), con su aviso incluido. OpenPhish lo quitamos del paquete porque sus términos prohíben redistribuirlo; solo lo usamos para medir en privado. |
| ¿Por qué el filtro de Bloom y no una lista? | 391,935 dominios caben en 1.1 MB con 1 falso positivo en 100 mil consultas, sin red. |

## Para cada jurado

- **Kernel:** XDP solo ve tráfico de entrada y trabaja con `xdp_buff`, antes de que exista `sk_buff`. En el endpoint la salida va por tc egress o `cgroup_skb/egress`. La reputación se compartiría con un mapa BPF que llena un proceso en espacio de usuario. DoH/DoT y ECH le quitan visibilidad a la red; por eso el contenido se revisa en el navegador.
- **Hacker:** el canal entre mundos (nodo desconectado en `MouseEvent.relatedTarget`), la lectura anti-clobbering, el `relatedTarget` que se «retargetea» en Shadow DOM y cómo lo resolvimos, el aviso antes de escribir contra los kits tecla por tecla, la trampa `https://banco.mx@sitio-falso.xyz` que detecta la app, y las dos técnicas que todavía nos ganan.
- **CISO:** PCI DSS y LFPDPPP en el aviso (orientativo), política administrada (incluidas `preWarn` y `allowPersonalLists`), modo sombra para medir antes de bloquear, contador exportable sin datos, y licencias de datos revisadas.
- **Negocio / impacto:** organizaciones primero (se instala por política, sin depender de que la persona lo haga), el teléfono como segunda línea, costo de operación casi cero porque no hay servidor.
- **Pitch/branding:** un solo componente, tres estados, el rojo y el verde iguales salvo el color; el nombre en náhuatl cuenta qué hace.
