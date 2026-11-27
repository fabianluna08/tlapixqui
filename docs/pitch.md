# Pitch: guion, láminas y preguntas difíciles

Todos los números de aquí salen de `docs/evaluacion.md`, `docs/e2e-report.json` y `docs/replay-report.json`.
Si recompilan datos o cambian el motor, vuelvan a correr `npm run eval && npm run e2e` y actualicen.

## Demo de 2 minutos

Preparación: extensión en **modo Demo**, `npm run lab`, `http://banco-ejemplo.localhost:8787/split.html`
en pantalla completa, y `docs/demo-respaldo.mp4` abierto en otra pestaña por si algo falla.

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0:00–0:20 | Señalar las dos mitades | «Esta CLABE es la misma en las dos ventanas. Lo único distinto es a dónde va.» |
| 0:20–0:50 | Clic en *Confirmar* izquierda | Leer en voz alta: «CLABE 0.9 por imitación 0.9 igual a 0.81: XDP_DROP. El dominio contiene “banorte”, pero no es banorte.com.» |
| 0:50–1:15 | Clic en *Confirmar* derecha | «Misma CLABE, banorte.com: riesgo cero, XDP_PASS. Y en modo demo no le mandamos nada al banco real.» |
| 1:15–1:40 | Abrir `/bonus` y confirmar | «qx7v2kz9plm4tb: ninguna lista lo conoce y aun así lo detectamos. Sus letras no forman sílabas de ningún idioma.» |
| 1:40–2:00 | Abrir `/remate.html` | «Detectar el dato es lo fácil. Lo que decide es a dónde va.» |

El paso del bonus es el primero que se recorta si van justos.
Nota: con la fórmula, el bonus da 0.63 (rojo, no ámbar como decía el plan). Si quieren enseñar el ámbar,
usen `/tarjeta`: «Tarjeta 1.0 × desconocido 0.4 = 0.40: revisa antes de enviar».

## Seis láminas

1. **Problema.** Nombre en 10 segundos: «Somos Hijos de XDP, por el hook de red del kernel de Linux con el
   que llevamos meses trabajando. En v2 este DLP llega a la red». Luego tres líneas: el phishing no roba,
   pide; la CLABE viaja igual a un banco real que a uno falso; el navegador no distingue.
2. **La fórmula.** `riesgo = sensibilidad × riesgo del destino`, los tres estados con sus colores, y los
   dos ejemplos de la demo (0.81 y 0).
3. **Demo en vivo.** Pantalla dividida.
4. **Profundidad.** Una fila por pieza, con un número cada una:
   - Luhn, CLABE 3-7-1 con catálogo de Banxico, CURP y RFC con dígito verificador.
   - Imitación de marca, homógrafos y typosquatting: 70% del phishing contra marcas mexicanas bloqueado sin listas.
   - DGA con bigramas: 52% de 25 familias con 0.26% de falsos positivos (la entropía sola: 7.5%).
   - 391,935 dominios de phishing en 1.1 MB, sin red.
   - Aviso blindado: shadow DOM cerrado, top layer, `isTrusted`, vuelve si lo borran.
   - Red Team: 19 de 21 técnicas detenidas, con control sin extensión.
5. **Limitaciones y v2.** Las dos que pasan en el Red Team (cifrado y un carácter por petición) y la tabla
   de ganchos eBPF del plan (XDP en el gateway, tc/cgroup_skb en el equipo, la extensión para el contenido).
6. **Cierre.** Tagline y equipo.

Identidad: escudo con el paquete que intenta salir por una puerta (`brand/logo.svg`), rojo `#F2555A`,
verde `#2FBF71`, neutro `#0E1116`, mono para `XDP_DROP` y la línea de cálculo.

## Preguntas difíciles

| Pregunta | Respuesta corta |
|---|---|
| ¿Esto no es solo regex? | El regex encuentra candidatos; Luhn y los dígitos verificadores deciden. Una CLABE al azar con banco válido pasa 1 de cada 10 veces el dígito; además exigimos que el banco exista en el catálogo de Banxico. |
| ¿Y si el sitio envía por fetch? | Lo cubrimos, y también XHR, sendBeacon, WebSocket, `form.submit()`, imágenes, `window.open`, `location.href` y formularios en Shadow DOM. El Red Team lo demuestra con llegada real al servidor. |
| ¿Cómo sé que su Red Team no está arreglado? | Corremos los mismos ataques sin la extensión: llegan 19 de 19. Con la extensión se detienen 19 de 21. |
| ¿Y un dominio nuevo que no esté en ninguna lista? | Sin listas, la mitad del phishing real ya trae una señal concreta (49.5% de 30 mil dominios); en el que usa marcas mexicanas bloqueamos la CLABE en 70%. Sin señales, una tarjeta pide confirmación, nunca pasa en silencio. |
| ¿Y si el phishing está en Google Forms o GitHub Pages? | El hosting de usuarios nunca se considera confiable aunque sea popular. La lista salió del feed real: `duckdns.org` sola tiene 16 mil phishings. |
| ¿Y si mandan el dato a Telegram? | Es como trabajan los kits reales. `api.telegram.org` es popular, pero `/bot…/sendMessage` es canal de exfiltración: 0.9. |
| ¿Por qué XDP si es una extensión? | El nombre viene de nuestro trabajo en red. En v2 la reputación vive en XDP en el gateway y en tc egress en el equipo. XDP solo ve tráfico de entrada; la salida del equipo se revisa con tc o cgroup_skb. |
| ¿Qué permisos pide? | Solo `storage`. Ninguno de red ni de pestañas. Sí corre en todos los sitios para ver formularios, y nada sale del navegador. |
| ¿Y los falsos positivos? | 0.2% de 40 mil dominios legítimos al azar y 0% de los 10 mil más populares reciben una señal fuerte. La misma tarjeta a un banco o procesador de pagos pasa. |
| ¿La página puede apagar el aviso? | Está en un shadow root cerrado y en la top layer. Si lo borran, vuelve; los clics sintéticos no cuentan (`isTrusted`). Es una de las pruebas del Red Team. |
| ¿No es invasivo? | Todo es local y sin historial. El dato completo ni siquiera llega al service worker: solo el tipo y `····1234`. La persona siempre puede enviar de todos modos, salvo que su empresa lo impida por política. |
| ¿Sirve para una empresa? | Sí: política por GPO, Intune o perfil de macOS (ejemplos en `docs/politica/`), con umbrales, tipos, listas y modo sombra para medir antes de bloquear. |
| ¿Por qué el filtro de Bloom y no una lista? | 391,935 dominios caben en 1.1 MB con 1 falso positivo en 100 mil consultas, sin red. |

## Para cada jurado

- **Kernel:** XDP solo ve tráfico de entrada y trabaja con `xdp_buff`, antes de que exista `sk_buff`. En el endpoint la salida va por tc egress o `cgroup_skb/egress`. La reputación se compartiría con un mapa BPF que llena un proceso en espacio de usuario. DoH/DoT y ECH le quitan visibilidad a la red; por eso el contenido se revisa en el navegador.
- **Hacker:** el canal entre mundos (nodo desconectado en `MouseEvent.relatedTarget`), la lectura anti-clobbering, el `relatedTarget` que se «retargetea» en Shadow DOM y cómo lo resolvimos, y las dos técnicas que todavía nos ganan.
- **CISO:** PCI DSS y LFPDPPP en el aviso (orientativo), política administrada, modo sombra para medir antes de bloquear, contador exportable sin datos.
- **Pitch/branding:** un solo componente, tres estados, el rojo y el verde iguales salvo el color.
