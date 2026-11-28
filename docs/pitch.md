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
| **Cliente** | Empresas medianas (50 a 500 equipos) y despachos contables: las áreas de finanzas, nómina, cuentas por pagar y RH. **Primer mercado: Querétaro** (8,797 PyMEs y los proveedores de 50 parques industriales) |
| **Quién decide y paga** | Director de finanzas o dueño, normalmente a través de su proveedor de TI (MSP) |
| **Canal** | MSPs y despachos que atienden a muchas PyMEs: instalan por GPO o Intune en todos sus clientes |
| **Por qué ahora** | Nueva LFPDPPP (DOF, 20 mar 2025): medidas de seguridad técnicas obligatorias y multas de 100 a 320,000 UMA |
| **Modelo** | Suscripción por equipo al mes (ver «Modelo de negocio») |
| **Persona de ejemplo** | Coordinadora de nómina de una constructora con 200 empleados: sube CLABEs al portal del banco, RFCs al SAT, CURPs al IMSS, y recibe correos «del proveedor» con portales para «actualizar datos» |

**Evidencia de que hay terreno** (citar la fuente si preguntan):
- Kaspersky, sep 2025 – sep 2026: 114 millones de intentos de phishing bloqueados en México, 2.º de Latinoamérica (Expansión, 10 nov 2026).
- CONDUSEF, 1.er trimestre 2026: de 5,201 mdp reclamados por fraude, los bancos devolvieron 1,265 (24 de cada 100) (El Imparcial, 6 jul 2026).
- INEGI ENVE 2025: 38.7% de los negocios de Querétaro fue víctima de algún delito, 2.º lugar nacional (Publimetro Querétaro, 11 nov 2026).
- INEGI DENUE (jul 2026): Querétaro tiene 8,797 pequeñas y medianas empresas y 50 parques industriales (ficha de la Secretaría de Economía).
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
Se regenera con `node tools/record-pitch.mjs`. Todo lo que se ve es real: la extensión cargada, el laboratorio local,
el sitio real httpbin.org y, en el Red Team «sin protección», un navegador que no tiene la extensión. Los dos Red
Team van acelerados (está escrito en pantalla) y su marcador final se queda 5 segundos. La IP pública que httpbin
devuelve se tapa en el video.

| Tiempo | Quién | En pantalla |
|---|---|---|
| 0:00–0:25 | Persona 1 | Tarjetas: 38.7% de los negocios de Querétaro, víctimas de un delito en 2025 (INEGI) → 312 mil intentos de phishing al día (Kaspersky) |
| 0:25–0:50 | Persona 2 | Tarjetas: 11,213 mdp reclamados y el banco devuelve 24 de cada 100 → 8,797 PyMEs y 50 parques industriales en Querétaro: nómina y cuentas por pagar |
| 0:50–1:20 | Persona 3 | Tarjetas: la solución (dato × destino) y cómo lo hace |
| 1:20–1:45 | Persona 4 | Red Team sin Tlapixqui (acelerado) → 0/20 |
| 1:45–2:00 | Persona 4 | Red Team con Tlapixqui (acelerado) → 18/20 |
| 2:00–2:30 | Persona 5 | Sitio real (httpbin.org): Tlapixqui apagado en `chrome://extensions` → la tarjeta llega; a las 2:12 se prende → aviso y no sale |
| 2:30–2:42 | Persona 1 | Tarjeta: suscripción por equipo al mes, empezando en Querétaro |
| 2:42–3:00 | Persona 1 | Cierre: «Detectar el dato es lo fácil. Lo que decide es a dónde va» |

**Para ponerle la voz de los cinco:** cada quien graba su bloque en el celular viendo el video (que el primero
cuente «3, 2, 1» para sincronizar), o graben todo de corrido en una sala callada con un solo celular pasándolo de
mano en mano, que es más fácil. Luego:
`ffmpeg -i docs/pitch-video.mp4 -i voz.m4a -c:v copy -c:a aac -shortest pitch-final.mp4`, o júntenlo en Clipchamp
o CapCut.

## Pitch de 3 minutos (cinco voces)

**Reparto:** la Persona 1 abre y cierra, así que debe ser quien hable con más soltura. La Persona 4 debería ser quien
más sepa del Red Team (es lo que más preguntan) y la Persona 5 quien pueda hacer la demo en vivo si se la piden.
Cambien los nombres en la tabla y quédense cada quien con su bloque.

**El hilo:** problema con cifras reales (50 s) → solución (30 s) → prueba de que funciona: Red Team y sitio real
(70 s) → negocio en una frase y cierre (30 s). Unas 400 palabras: ensáyenlo dos veces con el video y cronómetro.

**Los relevos:** cada quien termina su bloque con una frase que le pasa la palabra al siguiente (ya está en el
guion). No se presenten uno por uno al inicio: se come tiempo. Los nombres van al final.

### Preparación (solo si hay demo en vivo, 10 minutos antes)

| Dónde | Qué |
|---|---|
| Ventana A (**incógnito**, sin Tlapixqui) | `http://redteam.localhost:8787/redteam.html`, con *Limpiar* ya presionado |
| Ventana B, pestaña 1 | La misma página del Red Team, con Tlapixqui en modo **Protección** |
| Ventana B, pestaña 2 | `chrome://extensions` |
| Ventana B, pestaña 3 | `https://httpbin.org/forms/post` |

- `npm run lab` corriendo. En la ventana A **no** debe aparecer el ícono de Tlapixqui.
- Plan B: el video. Si algo no responde en 5 segundos, no lo arreglen: «les mostramos la grabación» y sigan.

### Guion

| Tiempo | Quién | Qué dice |
|---|---|---|
| **0:00–0:25** · El problema | **Persona 1** | «Casi cuatro de cada diez negocios en Querétaro fueron víctimas de un delito el año pasado. Somos el segundo estado del país, según el INEGI, y cada negocio perdió en promedio sesenta y cuatro mil pesos. Y el crimen ya no solo entra por la puerta: en México hay trescientos doce mil intentos de phishing al día.» |
| **0:25–0:50** · En la empresa | **Persona 2** | «Cuando funcionan, duele: en la primera mitad de este año se reclamaron más de once mil millones de pesos a los bancos por fraude, y de cada cien pesos el banco devolvió… veinticuatro. Aquí en Querétaro hay casi nueve mil pequeñas y medianas empresas y cincuenta parques industriales. En cada una, alguien de nómina o de pagos a proveedores escribe CLABEs, RFCs y CURPs todo el día. El antivirus revisa el sitio. Nadie revisa el dato antes de que salga.» |
| **0:50–1:20** · La solución | **Persona 3** | «Para eso hicimos Tlapixqui, que en náhuatl quiere decir “el que guarda”. Es una extensión de Chrome que revisa dos cosas: qué dato sale y a dónde va. Reconoce CLABE, RFC, CURP y tarjeta con su dígito verificador, y califica el destino: si imita a un banco o si ya se sabe que es phishing. La misma CLABE pasa al banco real y se bloquea en la página falsa. Y todo se queda en tu computadora. Pero no nos crean a nosotros…» |
| **1:20–2:00** · Red Team | **Persona 4** | «La primera vez que lo enseñamos nos dijeron: “¿y ya? Es una ventana roja”. Así que lo atacamos. Juntamos veinte trucos que usan los kits de phishing de verdad: campos escondidos, letras de otro alfabeto que se ven iguales, mandar el dato por WebSocket o a un bot de Telegram. Sin Tlapixqui… los veinte llegan al atacante. Con Tlapixqui… paramos dieciocho. Los dos que pasan están publicados en el repositorio: preferimos decirlo nosotros.» |
| **2:00–2:30** · Es real | **Persona 5** | «¿Y si es una página armada para la demo? Este es httpbin, un sitio real que te regresa lo que le mandas. Apago Tlapixqui… mando una tarjeta… y aquí está, tal cual, del otro lado. Lo prendo, mando exactamente lo mismo… y ya no sale.» |
| **2:30–3:00** · Negocio y cierre | **Persona 1** | «¿Cómo lo vendemos? Suscripción por equipo al mes. Empezamos aquí: las PyMEs de Querétaro, sus despachos contables y los proveedores de los parques industriales, con un piloto gratis de dos semanas que solo mide. Detectar el dato es lo fácil; lo que decide es a dónde va. Somos [nombres], de Querétaro, y esto es Tlapixqui. Gracias.» |

**Para que no suene leído (ni a IA):**

- No se lo aprendan palabra por palabra. Apréndanse las cifras y el orden de las ideas, y díganlo como se lo
  contarían a un amigo. Las cifras sí, exactas.
- Las pausas marcadas con «…» son para que el video alcance a mostrar el resultado; no las rellenen.
- La Persona 5 debe decir «lo prendo» justo cuando se ve el interruptor (2:12).
- Lo de «¿y ya?» es verdad y le da personalidad: díganlo con humor, no a la defensiva.

### Si van justos de tiempo

1. La Persona 1 quita «y cada negocio perdió en promedio sesenta y cuatro mil pesos».
2. La Persona 3 quita «si imita a un banco o si ya se sabe que es phishing».
3. Nunca recorten el Red Team ni el sitio real: es lo que convierte el «¿y ya?» en «ah, esto sí funciona».

### De dónde sale cada cifra (por si preguntan)

| Cifra | Fuente |
|---|---|
| 38.7% de los negocios de Querétaro fue víctima de algún delito en 2025 (nacional: 25.9%), 2.º lugar; pérdida promedio de 64,556 pesos por negocio | INEGI, ENVE, en Publimetro Querétaro (11 nov 2026). Ojo: son todos los delitos (sobre todo extorsión y robo), no solo fraude digital; por eso el guion dice «el crimen ya no solo entra por la puerta» |
| 108,419 empresas en Querétaro: 99,622 micro, 7,192 pequeñas y 1,605 medianas (8,797 PyMEs); 50 parques industriales | INEGI DENUE (consulta jul 2026) y parques (2024), en la ficha de Querétaro de la Secretaría de Economía (jul 2026) |
| 114 millones de intentos de phishing bloqueados en un año (≈312 mil al día), México 2.º de Latinoamérica | Kaspersky, sep 2025 – sep 2026, en Expansión (10 nov 2026). Son intentos bloqueados en sus usuarios, no víctimas |
| 11,213 millones de pesos reclamados por posible fraude, 1.er semestre 2026 | CONDUSEF, en Expansión (9 oct 2026) |
| El banco devuelve 24 de cada 100 pesos reclamados por fraude | Buró de Entidades Financieras de CONDUSEF, 1.er trimestre 2026 (5,201 mdp reclamados, 1,265 devueltos), en El Imparcial (6 jul 2026) |
| 20 técnicas, 0/20 sin protección, 18/20 con Tlapixqui | Nuestro Red Team (`docs/e2e-report.json`) |

### Durante las preguntas

- Respuestas de 20 segundos máximo; usa la tabla de «Preguntas difíciles» de abajo.
- Si no sabes algo: «no lo medimos todavía; lo que sí medimos es…» y das el número más cercano. Nunca inventes una cifra.
- Ten a la mano `docs/competencia-vt.md` (comparación con antivirus) y `docs/img/redteam-sin-extension.png`.

## Láminas de apoyo (si el formato pide presentación)

1. **Problema en Querétaro:** 38.7% de los negocios víctimas de un delito en 2025 (2.º lugar nacional); 312 mil intentos de phishing al día en México; 11,213 mdp reclamados y el banco devuelve 24 de cada 100; 8,797 PyMEs y 50 parques industriales donde nómina y cuentas por pagar capturan CLABE, RFC y CURP.
2. **La solución:** `riesgo = sensibilidad del dato × riesgo del destino`; la misma CLABE pasa al banco real y se bloquea en la falsa. Nombre: «Tlapixqui, “el que guarda” en náhuatl».
3. **Prueba:** el Red Team (0/20 sin protección, 18/20 con Tlapixqui) y el sitio real apagado/prendido, en el video (`docs/pitch-video.mp4`) o en vivo.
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
