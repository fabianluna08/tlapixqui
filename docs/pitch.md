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
| **Empresa** | PyMEs y despachos, por equipo al mes | Instalación por GPO o Intune, modo sombra, sitios de confianza y bloqueados de la empresa, umbrales por tipo de dato, soporte; después, consola de reportes | Hipótesis: unas decenas de pesos por equipo al mes, a validar |
| **Socio TI** | Proveedores de TI (MSP) y despachos que atienden a muchas PyMEs | Precio por volumen para revenderlo a sus clientes, con su propia marca en los avisos | Descuento por volumen |

- **Primera venta:** piloto de 2 semanas en **modo sombra**, gratis. La empresa ve cuántas CLABEs, RFCs y CURPs
  habrían salido a sitios riesgosos sin que se bloquee nada. Con ese reporte se cierra la suscripción.
- **Costo de operación casi cero:** no hay servidor que mantener; las listas se actualizan con cada versión.
- **Por qué pagarían:** la nueva LFPDPPP obliga a tener medidas técnicas de seguridad y las multas van de 100 a
  320,000 UMA. Una licencia empresarial de DLP no la paga una PyME y además no reconoce CLABE ni RFC.
- **Qué falta validar:** el precio y quién firma. Antes del pitch, pregúntenle a 2 o 3 contadores o proveedores de
  TI si lo pagarían y cuánto; «2 de 3 dijeron que sí» vale más que cualquier lámina.

## Demo de 2 minutos

**Por qué se ve «fácil» y cómo evitarlo:** una ventana roja al enviar un formulario parece un regex y un `alert()`.
Lo difícil no se ve. El Red Team lo hace visible: 20 formas reales de sacar una CLABE, primero sin protección
(todas llegan) y luego con Tlapixqui (18 detenidas, y las 2 que pasan las decimos nosotros).

**Preparación**

- Ventana 1 (con la extensión, en **modo Demo**): `npm run lab` y `http://banco-ejemplo.localhost:8787/split.html`.
- Ventana 2 (**incógnito**, donde la extensión está apagada por defecto): `http://redteam.localhost:8787/redteam.html`.
  Comprueben antes que el ícono de Tlapixqui no aparece en esa ventana.
- Abierta en otra pestaña: `docs/img/redteam-con-extension.png` (marcador 18/20 con Tlapixqui, capturado con la
  extensión real). Correrlo en vivo con la extensión dispara un aviso por ataque y no cabe en el tiempo.
- `docs/demo-respaldo.mp4` por si algo falla, y el popup a la mano.

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0:00–0:10 | Señalar las dos mitades | «Esta es la persona de nómina. La misma CLABE en las dos ventanas; lo único distinto es a dónde va.» |
| 0:10–0:30 | Clic **dentro del campo CLABE** de la izquierda | «Ni siquiera escribió. El sitio imita al banco y hay páginas que mandan cada tecla en cuanto la presionas: Tlapixqui avisa antes. CLABE 0.9 por imitación 0.9 = 0.81.» Elegir *Entiendo el riesgo, escribir*. |
| 0:30–0:45 | Clic en *Confirmar* izquierda | «Si aun así la envía: bloqueado. Y el aviso le explica por qué, con el cálculo.» |
| 0:45–1:05 | Ventana 2 (incógnito): *Atacar todo* | «Ahora, sin protección: 20 técnicas reales que usan los kits de phishing. Campo oculto, fetch, WebSocket, homógrafo, bot de Telegram…» El marcador queda en **0/20**: «Todas llegaron al servidor del atacante.» |
| 1:05–1:20 | Pestaña con la captura 18/20 | «Con Tlapixqui: 18 de 20 detenidas. Las 2 que pasan, cifrado propio y una tecla por petición, las publicamos nosotros. Un regex no hace esto.» |
| 1:20–1:45 | Abrir el popup | «Esto es lo que ve TI: modo sombra para medir dos semanas antes de bloquear, sitios de confianza de la empresa, contador sin datos personales. Se instala por GPO o Intune, y se cobra por equipo al mes.» |
| 1:45–2:00 | Abrir `/remate.html` | «Detectar el dato es lo fácil. Lo que decide es a dónde va.» |

Ensayado en Chromium: en modo demo, el aviso previo sale en la mitad falsa y no en la oficial, y *Confirmar* da
un aviso en cada mitad sin que llegue ningún envío. El Red Team marcó 0/20 sin extensión y 18/20 con ella
(`docs/img/redteam-sin-extension.png` y `redteam-con-extension.png`). En las pruebas automáticas son 19 de 21:
el ataque por `location.href` saca de la página y se prueba aparte, por eso en pantalla se ven 20.

Si van justos, se quita el paso del popup y se dice la línea de TI sobre la captura del Red Team.

## Seis láminas

1. **Problema** (para la empresa): la frase de arriba, el dato de CONDUSEF y la LFPDPPP 2025. Nombre: «Tlapixqui, “el que guarda” en náhuatl».
2. **La idea:** `riesgo = sensibilidad del dato × riesgo del destino`, tres colores, ejemplos 0.81 y 0. «Un filtro DNS te dice a dónde vas; nosotros sabemos qué te están quitando.»
3. **Demo en vivo.**
4. **Por qué funciona** (una fila, un número):
   - Valida con dígito verificador CLABE (con catálogo de Banxico), tarjeta, CURP, RFC, NSS y clave de elector. Nadie más valida CLABE ni RFC.
   - Red Team: 19 de 21 técnicas de robo de datos detenidas; sin la extensión llegan 19 de 19 (imagen: `docs/img/redteam-sin-extension.png` junto a `redteam-con-extension.png`).
   - 0.2% de falsos positivos fuertes en 40 mil sitios legítimos.
   - Ante un sitio que ninguna lista conoce, una CLABE o tarjeta casi nunca sale en silencio (0.1% de 1,146 dominios de phishing nuevos): como mínimo pide confirmación.
   - Ninguna petición de red: nada sale del equipo.
5. **Para TI y el negocio:** se instala por GPO o Intune, modo sombra, sitios de confianza de la empresa, sin consola en la nube. Suscripción en tres planes (Gratis, Empresa por equipo al mes, Socio TI) y primera venta con un piloto gratis de 2 semanas en modo sombra. Para los empleados, una app gratis que revisa enlaces de SMS y WhatsApp.
6. **Límites honestos y siguiente paso:** contra phishing internacional ya conocido, las listas de Google y los antivirus son mejores, y somos complemento, no reemplazo. Solo Chrome y Edge de escritorio. Falta una consola central de reportes. **Siguiente paso:** piloto de 2 semanas en modo sombra con un despacho contable.

## Preguntas difíciles

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué no basta con un filtro DNS (Quad9, Umbrella)? | Porque el DNS solo ve el dominio. Para bloquear todo lo desconocido rompe internet, y si no lo bloquea deja pasar lo nuevo. No ve la ruta (Google Forms, bots de Telegram), no ve el dato y con DNS cifrado el navegador se lo salta. Somos complementarios: el DNS filtra destinos, nosotros cuidamos qué sale. |
| ¿Y si me envenenan el DNS? | Si te mandan a un servidor falso con el nombre real del banco, la defensa principal es HTTPS: el impostor no tiene el certificado del banco y Chrome lo bloquea. Si la página llega sin cifrar (http) con el nombre del banco, Tlapixqui no la trata como oficial: «oficial sin cifrar», riesgo 0.7, y la CLABE se bloquea. Un banco real nunca pide datos por http. |
| ¿Google Safe Browsing no hace esto? | Safe Browsing evalúa el sitio, no el dato, y no sabe qué es una CLABE. Para cuidar tu privacidad manda partes de la URL a Google (en modo mejorado, también contenido). Medimos 60 dominios de phishing recientes en VirusTotal (`docs/competencia-vt.md`): los antivirus con listas ya los conocen (BitDefender 54%, Fortinet 70%, Kaspersky 32%) y nosotros, sin listas, bloqueamos una tarjeta en 22% y en el resto pedimos confirmación. Contra phishing internacional ya conocido, las listas ganan; por eso somos una capa más, enfocada en datos mexicanos, no un reemplazo. (Google no aparece en esos reportes de VirusTotal: no lo medimos.) |
| ¿Y Microsoft Purview? | Purview no trae CLABE ni RFC, su CURP no valida dígito verificador y requiere licencias empresariales que una PyME no paga. Además, en Chrome documenta archivos, no lo que se escribe en formularios. |
| ¿Y Netcraft, que es gratis? | Netcraft bloquea contraseñas y tarjetas que van a otro dominio y recopila los dominios que visitas. Nosotros cubrimos CLABE, CURP, RFC, NSS e INE, graduamos el riesgo del destino, avisamos antes de escribir y no mandamos nada a ningún lado. |
| ¿Qué porcentaje de mi riesgo cubren de verdad? | El que pasa por el navegador de escritorio, que es donde nómina y finanzas capturan esos datos. No cubrimos llamadas, apps de escritorio ni archivos. Para Edge funciona igual (también es Chromium) y TI puede exigir Chrome o Edge por política. |
| ¿Cuántas alertas al mes y cuántas falsas? | Para eso es el modo sombra: dos semanas midiendo sin bloquear. En laboratorio: 0.2% de falsos positivos fuertes en 40 mil sitios legítimos y 0% en los 10 mil más populares. Lo que se marque de más, TI lo agrega a sitios de confianza. |
| ¿Y si el sitio manda cada tecla por separado? | Ninguna petición lleva el dato completo. Por eso avisamos al dar clic en el campo, antes de la primera tecla, si el sitio ya es peligroso. Si la persona decide escribir de todos modos, el hueco sigue: es un límite declarado. |
| ¿Esto no es solo regex? | El regex encuentra candidatos; los dígitos verificadores deciden. Una CLABE al azar pasa el dígito 1 de cada 10 veces, y además exigimos que el banco exista en el catálogo de Banxico. |
| ¿Y si envían por fetch, WebSocket…? | Cubrimos formularios, fetch, XHR, sendBeacon, WebSocket, `form.submit()`, imágenes, `window.open`, `location.href` y Shadow DOM. El Red Team lo demuestra con llegada real al servidor. |
| ¿La página puede apagar el aviso? | Está en un shadow root cerrado y en la top layer; si lo borran vuelve, y los clics sintéticos no cuentan (`isTrusted`). |
| ¿No es invasivo para el empleado? | Todo es local y sin historial: el dato completo ni llega al resto de la extensión, solo el tipo y `····1234`. El contador para TI son totales, sin datos ni sitios. Política de privacidad publicada. |
| ¿Qué permisos pide? | `storage` y `activeTab`. Ninguno de red. Corre en todos los sitios para ver formularios, y nada sale del navegador. |
| ¿De dónde salen las listas y pueden usarlas? | Phishing.Database (MIT), con su aviso. OpenPhish lo quitamos del paquete porque sus términos prohíben redistribuirlo. |
| ¿Por qué no lo usa todo mundo, si funciona? | Porque el consumidor no paga y vive en el celular. Por eso vamos a empresas: ahí el riesgo está en Chrome de escritorio, hay quién pague y hay una ley que obliga. |
| ¿Cuál es el modelo de negocio? | Suscripción por equipo al mes, en tres planes: Gratis para personas, Empresa para PyMEs y Socio TI para proveedores que lo revenden. La primera venta es un piloto gratis de 2 semanas en modo sombra que muestra cuántos datos habrían salido. No hay servidor, así que el costo de operación es casi cero. El precio es una hipótesis que validamos con el piloto. |
| ¿Esto no se hace en una tarde? | La ventana roja sí. Lo difícil es que no se la salten: 20 técnicas reales de robo de datos (fetch, WebSocket, campo oculto, homógrafo, Shadow DOM, borrar el aviso…). Sin protección llegan todas; con Tlapixqui se detienen 18 de 20, y las 2 que pasan las publicamos. Más dígitos verificadores, 392 mil dominios en 1.1 MB sin red y 25 pruebas automáticas. |
| ¿Qué impide que alguien lo copie? | El código se puede leer, pero no usar: licencia de uso académico y no comercial. Lo que cuesta copiar es lo que no se ve: la validación de datos mexicanos, el Red Team y la calibración de falsos positivos. |

## Para cada jurado

- **Negocio:** empresas medianas y despachos vía MSPs, ley que obliga (LFPDPPP 2025), costo de operación casi cero porque no hay servidor, piloto en modo sombra como primera venta.
- **CISO:** DLP para datos mexicanos sin nube, política administrada (`preWarn`, `allowPersonalLists`, umbrales, tipos), modo sombra, contador sin datos, licencias de datos revisadas.
- **Hacker:** el canal entre mundos (nodo desconectado en `MouseEvent.relatedTarget`), la lectura anti-clobbering, el aviso antes de escribir, «oficial sin cifrar» ante DNS envenenado, y las dos técnicas que todavía nos ganan.
- **Kernel / red:** XDP solo ve tráfico de entrada; con DoH/DoT y ECH la red pierde visibilidad, por eso el contenido se revisa en el navegador. Una capa de red es complemento, no reemplazo.
- **Pitch/branding:** un solo componente, tres estados, rojo y verde iguales salvo el color; el nombre en náhuatl cuenta qué hace.
