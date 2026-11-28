# Pitch: guion, láminas y preguntas difíciles

**Enfoque:** Tlapixqui no se vende como «otro antiphishing para todos» (ahí Google y los antivirus ganan con listas
que se actualizan cada minuto, y el 97% de la gente navega en el celular). Se vende como **protección de datos
mexicanos para empresas**: el área de finanzas, nómina y RH captura CLABEs, RFCs y CURPs en Chrome todo el día, y
nadie más revisa esos datos antes de que salgan.

Todos los números salen de `docs/evaluacion.md`, `docs/eval-dia-cero.md`, `docs/e2e-report.json` y
`docs/competencia-vt.md`. Si cambian el motor, vuelvan a correr `npm run eval && npm run e2e`.
**No usar:** «70% de CLABE bloqueada en phishing con marcas mexicanas» (la muestra era 84% Amazon, incluidos
servidores `amazonaws`) ni «detectamos el phishing de día cero».

## La frase

> Cada día, en una empresa mexicana, alguien de nómina o cuentas por pagar captura CLABEs, RFCs y CURPs en el
> navegador. Basta un portal falso del SAT o del banco, o un formulario que no debía recibirlos, para perder dinero
> y cargar con una sanción de la ley de datos. **Tlapixqui revisa cada envío antes de que salga y lo detiene si va a
> donde no debe. Sin mandar nada a la nube, y TI lo instala en un día por política.**

En una línea: *«Un filtro DNS te dice a dónde vas. Nosotros sabemos qué te están quitando.»*

## A quién le vendemos

| | |
|---|---|
| **Cliente** | Empresas medianas (50 a 500 equipos) y despachos contables: las áreas de finanzas, nómina, cuentas por pagar y RH |
| **Quién decide y paga** | Director de finanzas o dueño, normalmente a través de su proveedor de TI (MSP) |
| **Canal** | MSPs y despachos que atienden a muchas PyMEs: instalan por GPO o Intune en todos sus clientes |
| **Por qué ahora** | Nueva LFPDPPP (DOF, 20 mar 2025): medidas de seguridad técnicas obligatorias y multas de 100 a 320,000 UMA |
| **Modelo** | Suscripción por equipo al mes (ver «Modelo de negocio») |
| **Persona de ejemplo** | Coordinadora de nómina de una constructora con 200 empleados: sube CLABEs al portal del banco, RFCs al SAT, CURPs al IMSS, y recibe correos «del proveedor» con portales para «actualizar datos» |

**Evidencia de que hay terreno** (citar la fuente si preguntan):
- CONDUSEF, 1er semestre 2026: 2.52 millones de reclamaciones por posible fraude, 11,213 mdp reclamados (Expansión, 9 oct 2026).
- Hasta 45% de las empresas en México sufrió un intento o un fraude, y ~70% de las mipymes no tiene responsable de ciberseguridad (Konfío, citado por Publimetro, dic 2025).
- Nadie más valida datos mexicanos: Microsoft Purview detecta la CURP solo por patrón, sin dígito verificador, y no trae CLABE ni RFC; Prisma Access Browser no documenta CLABE ni RFC (documentación oficial de cada uno).
- Cuidado: en la ley, «dato sensible» es el que puede causar discriminación. CLABE y RFC son datos patrimoniales o identificativos: digan «datos personales y financieros», no «sensibles».

## Modelo de negocio: suscripción

| Plan | Para quién | Qué incluye | Precio |
|---|---|---|---|
| **Gratis** | Personas | Extensión y app del teléfono. Es la vitrina y genera confianza en la marca | 0 |
| **Empresa** | PyMEs y despachos, por equipo al mes | Instalación por GPO o Intune, modo sombra, sitios de confianza y bloqueados de la empresa, umbrales por tipo de dato, soporte; **siguiente paso:** lista de sitios peligrosos actualizada a diario; después, consola de reportes | Hipótesis: unas decenas de pesos por equipo al mes, a validar |
| **Socio TI** | Proveedores de TI (MSP) y despachos que atienden a muchas PyMEs | Precio por volumen para revenderlo a sus clientes, con su propia marca en los avisos | Descuento por volumen |

- **Primera venta:** piloto de 2 semanas en **modo sombra**, gratis. La empresa ve cuántas CLABEs, RFCs y CURPs
  habrían salido a sitios riesgosos sin que se bloquee nada. Con ese reporte se cierra la suscripción.
- **Siguiente paso, parte de lo que se paga:** «La versión de empresa actualiza la lista a diario. Solo descarga la
  lista firmada; nunca envía qué visitas.» Hoy la lista va dentro del paquete y se actualiza con cada versión. En el
  plan Empresa se descargaría completa una vez al día, firmada por nosotros, y se revisaría en el equipo. Nadie se
  entera de qué sitios visita el empleado ni de qué datos escribe. La lista actualizada es una de las razones para
  renovar la suscripción cada mes.
- **Costo de operación casi cero:** no hay servidor de consultas que mantener; la lista diaria es un archivo estático
  (por ejemplo, en GitHub Pages).
- **Por qué pagarían:** la nueva LFPDPPP obliga a tener medidas técnicas de seguridad y las multas van de 100 a
  320,000 UMA. Una licencia empresarial de DLP no la paga una PyME y además no reconoce CLABE ni RFC.
- **Qué falta validar:** el precio y quién firma. Antes del pitch, pregúntenle a 2 o 3 contadores o proveedores de
  TI si lo pagarían y cuánto; «2 de 3 dijeron que sí» vale más que cualquier lámina.

## Video del pitch (para enviar)

`docs/pitch-video.mp4`: 3:00 exactos, 1280×720, sin audio, sincronizado con el guion de abajo para narrarlo encima.
Se regenera con `node tools/record-pitch.mjs`. Todo lo que se ve es real: la extensión cargada, el laboratorio local
y, en el Red Team «sin protección», un navegador que no tiene la extensión. Los dos Red Team van acelerados (está
escrito en pantalla) y su marcador final se queda 5 segundos.

| Tiempo | En pantalla |
|---|---|
| 0:00–0:25 | Tarjetas: 11,213 mdp reclamados por fraude (CONDUSEF) → nómina y cuentas por pagar |
| 0:25–0:40 | Pantalla dividida: «La misma CLABE. Lo único distinto: a dónde va» |
| 0:40–1:00 | Clic en el campo CLABE → «Antes de escribir»; a los 0:58, *Entiendo el riesgo, escribir* |
| 1:00–1:15 | *Confirmar* izquierda → bloqueado; a 1:08, *Confirmar* derecha → el banco real pasa |
| 1:15–1:40 | Red Team sin Tlapixqui (acelerado) → 0/20 |
| 1:40–1:55 | Red Team con Tlapixqui (acelerado) → 18/20 |
| 1:55–2:07 | El menú: lo que ve TI |
| 2:07–2:25 | Tarjeta: suscripción por equipo al mes |
| 2:25–2:45 | Sitio real (httpbin.org): Tlapixqui apagado en `chrome://extensions` → la tarjeta llega y httpbin la devuelve; prendido → aviso y no sale |
| 2:45–3:00 | Cierre: «Detectar el dato es lo fácil. Lo que decide es a dónde va» |

**Para ponerle tu voz:** graba la narración (celular o OBS) siguiendo el video y júntalos con
`ffmpeg -i docs/pitch-video.mp4 -i voz.m4a -c:v copy -c:a aac -shortest pitch-final.mp4`.
O ábrelo en un editor (Clipchamp, CapCut) y graba la voz ahí mismo.

## Pitch de 3 minutos (una persona)

Lo narras tú solo sobre el video (`docs/pitch-video.mp4`), que corre de fondo con los datos clave en subtítulos.
Unas 330 palabras habladas: a ritmo tranquilo caben en 3:00. Ensáyalo con cronómetro y con el video dos veces; si te
pasas, recorta lo marcado como *(opcional)*. La columna «Qué haces» y la preparación de abajo solo aplican si te
piden demo en vivo.

**Por qué se ve «fácil» y cómo evitarlo:** una ventana roja al enviar un formulario parece un regex y un `alert()`.
El Red Team hace visible lo difícil: 20 formas reales de sacar una CLABE, sin protección todas llegan; con Tlapixqui
se detienen 18 y las 2 que pasan las dices tú.

### Preparación (solo si hay demo en vivo, 10 minutos antes)

Todo abierto y en orden, para no buscar nada en vivo:

| Dónde | Qué | Cómo llegas |
|---|---|---|
| Ventana A, pestaña 1 | `http://banco-ejemplo.localhost:8787/split.html` (extensión en **modo Demo**) | `Ctrl+1` |
| Ventana A, pestaña 2 | `docs/img/redteam-con-extension.png` (marcador 18/20) | `Ctrl+2` |
| Ventana A, pestaña 3 | `http://banco-ejemplo.localhost:8787/remate.html` | `Ctrl+3` |
| Ventana B (**incógnito**) | `http://redteam.localhost:8787/redteam.html`, con *Limpiar* ya presionado | `Alt+Tab` |

- `npm run lab` corriendo. Ícono de Tlapixqui fijado en la barra de la ventana A.
- En la ventana B **no** debe aparecer el ícono de Tlapixqui (si aparece, quítale el permiso de incógnito).
- Recarga la pestaña 1 justo antes de empezar, para que no haya avisos previos aceptados.
- Plan B: `docs/demo-respaldo.mp4` en otra pestaña. Si algo no responde en 5 segundos, no lo arregles: «les muestro
  la grabación» y sigue el guion.

### Guion

| Tiempo | Qué haces | Qué dices |
|---|---|---|
| **0:00–0:25** · El problema | Pestaña 1 a pantalla completa, sin tocar nada | «Nada más en la primera mitad de este año, la gente en México reclamó más de once mil millones de pesos por fraudes bancarios. Eso lo dice CONDUSEF. Y en una empresa, ¿quién corre más riesgo? No es el director. Es quien hace la nómina o les paga a los proveedores, porque se la pasa escribiendo CLABEs y RFCs. Le llega un correo con un portal falso del banco… y ya.» |
| **0:25–0:40** · La idea | Señala las dos mitades | «Ella es esa persona. De los dos lados escribe la misma CLABE. Lo único que cambia es a dónde la manda. De eso se trata Tlapixqui, que en náhuatl quiere decir “el que guarda”.» |
| **0:40–1:00** · Antes de escribir | Clic **dentro del campo CLABE** de la izquierda. Sale «ANTES DE ESCRIBIR» | «Fíjense: todavía no escribe nada y ya le salió el aviso. Este sitio se hace pasar por el banco, y hay páginas falsas que se roban cada tecla al momento, sin que le des enviar. Por eso avisamos antes. Ella dice “ya entendí” y escribe de todos modos.» Clic en *Entiendo el riesgo, escribir*. |
| **1:00–1:15** · El bloqueo | Clic en *Confirmar* de la izquierda, luego en *Confirmar* de la derecha | «Le da enviar… y no sale. Se bloquea y le decimos por qué. A la derecha está el banco de verdad, y ahí no pasa nada. Si le saliera un aviso a cada rato, lo desinstalaba.» |
| **1:15–1:40** · El Red Team | `Alt+Tab` a la ventana B. Clic en *Atacar todo*. Espera el marcador **0/20** | «La primera vez que lo enseñamos, nos dijeron: “¿y ya?”. Entonces juntamos veinte trucos que de verdad usan los kits de phishing: campos escondidos, letras de otro alfabeto que se ven iguales, mandarlo a un bot de Telegram… Sin Tlapixqui, los veinte le llegan al atacante.» |
| **1:40–1:55** · Con Tlapixqui | `Alt+Tab` a la ventana A, `Ctrl+2` (captura 18/20) | «Con Tlapixqui paramos dieciocho. Los dos que se nos escapan están escritos en el repositorio. Preferimos decirlo nosotros antes de que nos lo encuentren.» |
| **1:55–2:25** · El negocio | Clic en el ícono de Tlapixqui para abrir el menú | «Esto es lo que ve el de sistemas. Lo instala en todas las compus en un día, y las primeras dos semanas solo mide, no bloquea nada. Al final le enseñamos al dueño cuántas CLABEs y RFCs se le habrían ido a donde no debían. Así vendemos. Cobramos por equipo al mes y llegamos a las PyMEs con quien ya les da soporte de TI. *(Opcional:)* En la versión de empresa, la lista de sitios peligrosos se actualiza diario, y nunca mandamos qué páginas visitas. Y con la nueva ley de datos personales, les toca proteger esto sí o sí.» |
| **2:25–2:45** · Es real | En `chrome://extensions` apaga Tlapixqui, manda la tarjeta de prueba en `httpbin.org/forms/post`; préndelo y repite | «Y para que vean que no es una página armada para la demo: este es un sitio real, que te regresa lo que le mandas. Apago Tlapixqui… y la tarjeta sale tal cual. Lo prendo, mando lo mismo… y ya no sale.» |
| **2:45–3:00** · Cierre | `Ctrl+3` (remate) | «Encontrar el dato es lo fácil. Lo difícil es saber si debe salir. Estamos buscando un despacho contable para el primer piloto. Soy [tu nombre], esto es Tlapixqui. Gracias.» |

**Para que no suene leído (ni a IA):**

- No te lo aprendas palabra por palabra. Apréndete el orden de las ideas y dilo como se lo contarías a un amigo.
- Las pausas marcadas con «…» son para que el video alcance a mostrar el resultado; no las rellenes.
- Si se te sale una muletilla o cambias una frase, no pasa nada. Lo que se oye a IA es el texto perfecto leído
  con prisa.
- Lo de «¿y ya?» es verdad y le da personalidad: dilo con humor, no a la defensiva.

### Si vas justo de tiempo

1. Quita la última frase del bloqueo (1:00–1:15): «Si le saliera un aviso a cada rato, lo desinstalaba».
2. Acorta el negocio a: «Cobramos por equipo al mes. La primera venta es un piloto gratis de dos semanas que solo mide».
3. Nunca recortes el Red Team: es lo que convierte el «¿y ya?» en «ah, esto no es un regex».

### Durante las preguntas

- Respuestas de 20 segundos máximo; usa la tabla de «Preguntas difíciles» de abajo.
- Si no sabes algo: «no lo medimos todavía; lo que sí medimos es…» y das el número más cercano. Nunca inventes una cifra.
- Ten a la mano `docs/competencia-vt.md` (comparación con antivirus) y `docs/img/redteam-sin-extension.png`.

## Láminas de apoyo (si el formato pide presentación)

1. **Problema** (para la empresa): la frase de arriba, el dato de CONDUSEF y la LFPDPPP 2025. Nombre: «Tlapixqui, “el que guarda” en náhuatl».
2. **La idea:** `riesgo = sensibilidad del dato × riesgo del destino`, tres colores, ejemplos 0.81 y 0. «Un filtro DNS te dice a dónde vas; nosotros sabemos qué te están quitando.»
3. **Demo:** el video (`docs/pitch-video.mp4`), o en vivo si lo permiten.
4. **Por qué funciona** (una fila, un número):
   - Valida con dígito verificador CLABE (con catálogo de Banxico), tarjeta, CURP, RFC, NSS y clave de elector. Nadie más valida CLABE ni RFC.
   - Red Team: 18 de 20 técnicas de robo de datos detenidas; sin la extensión llegan las 20 (imagen: `docs/img/redteam-sin-extension.png` junto a `redteam-con-extension.png`).
   - 0.25% de falsos positivos fuertes en 40 mil sitios legítimos (99 sitios).
   - Ante un sitio que ninguna lista conoce, una CLABE o tarjeta casi nunca sale en silencio (0.1% de 1,146 dominios de phishing nuevos): como mínimo pide confirmación.
   - Ninguna petición de red: nada sale del equipo.
5. **Para TI y el negocio:** se instala por GPO o Intune, modo sombra, sitios de confianza de la empresa, sin consola en la nube. Suscripción en tres planes (Gratis, Empresa por equipo al mes, Socio TI) y primera venta con un piloto gratis de 2 semanas en modo sombra. Para los empleados, una app gratis que revisa enlaces de SMS y WhatsApp.
6. **Límites honestos y siguiente paso:** contra phishing internacional ya conocido, las listas de Google y los antivirus son mejores, y somos complemento, no reemplazo. Solo Chrome y Edge de escritorio. Falta una consola central de reportes. **Siguiente paso:** piloto de 2 semanas en modo sombra con un despacho contable, y en el plan Empresa la lista actualizada a diario («solo descarga la lista firmada; nunca envía qué visitas»).

## Preguntas difíciles

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué no basta con un filtro DNS (Quad9, Umbrella)? | Porque el DNS solo ve el dominio. Para bloquear todo lo desconocido rompe internet, y si no lo bloquea deja pasar lo nuevo. No ve la ruta (Google Forms, bots de Telegram), no ve el dato y con DNS cifrado el navegador se lo salta. Somos complementarios: el DNS filtra destinos, nosotros cuidamos qué sale. |
| ¿Y si me envenenan el DNS? | Si te mandan a un servidor falso con el nombre real del banco, la defensa principal es HTTPS: el impostor no tiene el certificado del banco y Chrome lo bloquea. Si la página llega sin cifrar (http) con el nombre del banco, Tlapixqui no la trata como oficial: «oficial sin cifrar», riesgo 0.7, y la CLABE se bloquea. Un banco real nunca pide datos por http. |
| ¿Google Safe Browsing no hace esto? | Safe Browsing evalúa el sitio, no el dato, y no sabe qué es una CLABE. Para cuidar tu privacidad manda partes de la URL a Google (en modo mejorado, también contenido). Medimos 60 dominios de phishing recientes en VirusTotal (`docs/competencia-vt.md`): los antivirus con listas ya los conocen (BitDefender 54%, Fortinet 70%, Kaspersky 32%) y nosotros, sin listas, bloqueamos una tarjeta en 22% y en el resto pedimos confirmación. Contra phishing internacional ya conocido, las listas ganan; por eso somos una capa más, enfocada en datos mexicanos, no un reemplazo. (Google no aparece en esos reportes de VirusTotal: no lo medimos.) |
| ¿Y Microsoft Purview? | Purview no trae CLABE ni RFC, su CURP no valida dígito verificador y requiere licencias empresariales que una PyME no paga. Además, en Chrome documenta archivos, no lo que se escribe en formularios. |
| ¿Y Netcraft, que es gratis? | Netcraft bloquea contraseñas y tarjetas que van a otro dominio y recopila los dominios que visitas. Nosotros cubrimos CLABE, CURP, RFC, NSS e INE, graduamos el riesgo del destino, avisamos antes de escribir y no mandamos nada a ningún lado. |
| ¿Qué porcentaje de mi riesgo cubren de verdad? | El que pasa por el navegador de escritorio, que es donde nómina y finanzas capturan esos datos. No cubrimos llamadas, apps de escritorio ni archivos. Para Edge funciona igual (también es Chromium) y TI puede exigir Chrome o Edge por política. |
| ¿Cuántas alertas al mes y cuántas falsas? | Para eso es el modo sombra: dos semanas midiendo sin bloquear. En laboratorio: 0.25% de falsos positivos fuertes en 40 mil sitios legítimos y 0% en los 10 mil más populares. Lo que se marque de más, TI lo agrega a sitios de confianza. |
| ¿Y si el sitio manda cada tecla por separado? | Ninguna petición lleva el dato completo. Por eso avisamos al dar clic en el campo, antes de la primera tecla, si el sitio ya es peligroso. Si la persona decide escribir de todos modos, el hueco sigue: es un límite declarado. |
| ¿Esto no es solo regex? | El regex encuentra candidatos; los dígitos verificadores deciden. Una CLABE al azar pasa el dígito 1 de cada 10 veces, y además exigimos que el banco exista en el catálogo de Banxico. |
| ¿Y si envían por fetch, WebSocket…? | Cubrimos formularios, fetch, XHR, sendBeacon, WebSocket, `form.submit()`, imágenes, `window.open`, `location.href` y Shadow DOM. El Red Team lo demuestra con llegada real al servidor. |
| ¿La página puede apagar el aviso? | Está en un shadow root cerrado y en la top layer; si lo borran vuelve, y los clics sintéticos no cuentan (`isTrusted`). |
| ¿No es invasivo para el empleado? | Todo es local y sin historial: el dato completo ni llega al resto de la extensión, solo el tipo y `····1234`. El contador para TI son totales, sin datos ni sitios. Política de privacidad publicada. |
| ¿Qué permisos pide? | `storage` y `activeTab`. Ninguno de red. Corre en todos los sitios para ver formularios, y nada sale del navegador. |
| ¿De dónde salen las listas y pueden usarlas? | Phishing.Database (MIT), con su aviso. OpenPhish lo quitamos del paquete porque sus términos prohíben redistribuirlo. |
| ¿Por qué no lo usa todo mundo, si funciona? | Porque el consumidor no paga y vive en el celular. Por eso vamos a empresas: ahí el riesgo está en Chrome de escritorio, hay quién pague y hay una ley que obliga. |
| ¿Cuál es el modelo de negocio? | Suscripción por equipo al mes, en tres planes: Gratis para personas, Empresa para PyMEs y Socio TI para proveedores que lo revenden. La primera venta es un piloto gratis de 2 semanas en modo sombra que muestra cuántos datos habrían salido. El siguiente paso del plan Empresa es la lista actualizada a diario, que es parte de lo que se paga. No hay servidor de consultas, así que el costo de operación es casi cero. El precio es una hipótesis que validamos con el piloto. |
| Si la lista se descarga de internet, ¿no pueden interceptarla o saber qué visito? | Se descarga completa, no se consulta sitio por sitio: nunca sale qué visitas. Va por HTTPS y firmada por nosotros, así que una lista alterada se rechaza. Si alguien bloquea la descarga, se queda la última lista buena y siguen las heurísticas, que no dependen de listas. |
| ¿Esto no se hace en una tarde? | La ventana roja sí. Lo difícil es que no se la salten: 20 técnicas reales de robo de datos (fetch, WebSocket, campo oculto, homógrafo, Shadow DOM, borrar el aviso…). Sin protección llegan todas; con Tlapixqui se detienen 18 de 20, y las 2 que pasan las publicamos. Más dígitos verificadores, 392 mil dominios en 1.1 MB sin red, 26 pruebas unitarias y 18 de punta a punta en Chrome. |
| ¿Por qué no basta un antivirus? | Los antivirus conocen muchos más sitios malos que nosotros, y no queremos reemplazarlos. Pero ninguno sabe qué es una CLABE. Nosotros revisamos su dígito verificador, vemos a dónde va, y todo se queda en la computadora. |
| ¿Les ha salido algún falso positivo en sitios reales? | Sí, y así lo corregimos. En tiktok.com, la página mandaba en segundo plano un ID numérico que pasaba el dígito verificador de una tarjeta. Ahora, en envíos de fondo, una tarjeta solo cuenta si la persona la escribió, si la llave dice que es tarjeta o si alguien la disfrazó. Lo cubre una prueba de punta a punta, y el Red Team sigue igual. Para eso es el modo sombra: dos semanas midiendo antes de bloquear. |
| ¿Qué impide que alguien lo copie? | El código se puede leer, pero no usar: licencia de uso académico y no comercial. Lo que cuesta copiar es lo que no se ve: la validación de datos mexicanos, el Red Team y la calibración de falsos positivos. |

## Para cada jurado

- **Negocio:** empresas medianas y despachos vía MSPs, ley que obliga (LFPDPPP 2025), costo de operación casi cero porque no hay servidor, piloto en modo sombra como primera venta.
- **CISO:** DLP para datos mexicanos sin nube, política administrada (`preWarn`, `allowPersonalLists`, umbrales, tipos), modo sombra, contador sin datos, licencias de datos revisadas.
- **Hacker:** el canal entre mundos (nodo desconectado en `MouseEvent.relatedTarget`), la lectura anti-clobbering, el aviso antes de escribir, «oficial sin cifrar» ante DNS envenenado, y las dos técnicas que todavía nos ganan.
- **Kernel / red:** XDP solo ve tráfico de entrada; con DoH/DoT y ECH la red pierde visibilidad, por eso el contenido se revisa en el navegador. Una capa de red es complemento, no reemplazo.
- **Pitch/branding:** un solo componente, tres estados, rojo y verde iguales salvo el color; el nombre en náhuatl cuenta qué hace.
