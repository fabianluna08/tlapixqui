# Lista de amenazas firmada y diaria

Cómo funciona, cómo se opera y qué **no** protege.

## Qué hace

Cada día un workflow de GitHub reconstruye la lista de amenazas (Phishing.Database + Tranco), la **firma** y la publica en
`https://fabianluna08.github.io/tlapixqui/lista/lista.json`. La extensión la baja, **verifica la firma** con la llave
pública que trae empaquetada y, solo si es válida y más nueva, reemplaza la lista que usa. Si algo falla, sigue con la
anterior: actualizar nunca deja peor que no actualizar.

```
Phishing.Database ─┐                                          ┌─ extensión (cada ~20 h)
Tranco ────────────┼─► build-data ─► build-update ─► gh-pages ┤   descarga → verifica ECDSA → aplica → guarda
PSL ───────────────┘   (CI diario)   (firma con k1)           └─ rechaza: firma mala · más vieja · futura · formato · lista < 50 %
```

Archivos: `extension/core/update.js` (verificar y aplicar), `extension/core/update-key.js` (llaves públicas),
`tools/build-update.mjs` (construir y firmar), `tools/gen-update-key.mjs` (llaves), `.github/workflows/lista-diaria.yml`.

## Formato

Sobre JSON: `{ "v":1, "kid":"k1", "payload":"<JSON como texto>", "sig":"<base64 ECDSA P-256/SHA-256, formato IEEE-P1363>" }`.
La firma cubre los bytes UTF-8 del `payload` tal cual; no hay canonización que pueda fallar. El payload lleva `builtAt`, el
filtro de Bloom de amenazas y la lista de populares. **Solo datos, nunca código.**

> El plan original decía Ed25519. Se usa ECDSA P-256 porque el WebCrypto de Chrome solo trae Ed25519 desde la versión 137
> y la extensión soporta desde la 116.

## Qué rechaza la extensión (todo con pruebas)

| Caso | Resultado |
|---|---|
| Un byte cambiado, firma de otra llave o llave desconocida | rechazado |
| Paquete válido pero **más viejo o igual** que el que ya tiene (replay / regresión) | rechazado |
| Fechado en el futuro (> 24 h) | rechazado |
| Formato: tamaños que no cuadran, base64 roto, entradas que no son dominios, > 8 MB | rechazado |
| Lista con **menos de la mitad** de dominios que la actual (origen roto o envenenado) | rechazado |
| Sin red, 304, HTTP de error, redirecciones | se conserva la lista actual; reintenta en 2 h |

Al arrancar vuelve a verificar la firma del paquete guardado; si no pasa, lo borra.

## Llaves

- **Pública:** en el repositorio y en la extensión (`update-key.js`).
- **Privada:** `~/.config/tlapixqui/update-k1.jwk` (modo 600) en la máquina de quien la generó, **fuera del repositorio**, y como
  secreto `UPDATE_SIGNING_KEY` del repositorio. **Respáldala** (gestor de contraseñas): si se pierde no se puede firmar y
  habría que sacar una versión de la extensión con otra llave.

Primera puesta en marcha:

```
gh secret set UPDATE_SIGNING_KEY < ~/.config/tlapixqui/update-k1.jwk
gh workflow run lista-diaria.yml        # primera publicación
curl -s https://fabianluna08.github.io/tlapixqui/lista/lista-info.json     # comprobar
```

Probar a mano, sin publicar: `npm run data` y luego `node tools/build-update.mjs --key ~/.config/tlapixqui/update-k1.jwk`
(deja `dist/lista/`).

### Rotación

1. `node tools/gen-update-key.mjs --kid k2 --add` agrega la pública de `k2` **sin quitar `k1`**.
2. Publicar una versión de la extensión que traiga `k1` y `k2`. Esperar a que casi todos la tengan.
3. Cambiar el secreto a la privada de `k2` y firmar con `--kid k2`. Más adelante, retirar `k1` en otra versión.

### Si la llave privada se filtra

Quien la tenga puede firmar listas que la extensión aceptará. Pasos: borrar el secreto del repositorio, generar `k2`, publicar una
versión nueva **solo con `k2`** (sin `k1`) y firmar con ella. **Límite:** las instalaciones que no actualicen la extensión seguirán
aceptando `k1`; no hay forma de revocarla de forma remota (sería otro canal de confianza). Por eso la privada vive solo en el
secreto de GitHub y en un respaldo cifrado.

## Privacidad

La única petición de red de la extensión es esta descarga: HTTPS, sin cookies, sin `referer`, sin identificadores y sin nada de
lo que la persona escribe o visita. GitHub, como en cualquier descarga, puede registrar IP y hora. Se apaga en el menú
(«Actualizar la lista cada día») o con la política `autoUpdate: false`; apagada no hay ninguna petición de red.
La política de privacidad (`pwa/privacidad.html`) y las declaraciones del panel de la Chrome Web Store **deben decir esto antes de
publicar la versión que trae la actualización**.

## Costos y límites

- **Peso:** 1.62 MB por paquete, ~1.24 MB comprimido por GitHub Pages. Cambia todos los días, así que el `ETag` casi nunca
  ahorra la descarga.
- **Ancho de banda:** GitHub Pages tiene un límite blando de ~100 GB al mes. Con 1.24 MB × 30 días eso son ~2,700 personas
  activas diarias. Si el uso crece, mover `lista/` a un alojamiento sin cargo por salida (p. ej. Cloudflare Pages o R2) y cambiar
  `UPDATE_URL` en `background.js` en una versión nueva.
- **Un workflow programado se desactiva a los 60 días sin actividad en el repositorio.** Si pasa, la lista envejece y el popup avisa.

## Qué NO protege

- **Compromiso de la llave o del pipeline.** Quien controle el secreto o el workflow firma lo que quiera. Hay topes (la lista
  no puede encogerse a la mitad, los dominios oficiales y populares no entran a la lista negra), pero no es una defensa
  completa.
- **Datos de origen envenenados.** Si Phishing.Database incluyera un dominio legítimo no popular, la extensión lo marcaría.
  `build-data` excluye populares, oficiales y plataformas de hosting; el resto depende de la fuente.
- **Congelar la lista.** Un atacante que sirva siempre el mismo paquete viejo (válido) impide actualizar. La extensión no lo
  puede distinguir de «hoy no hubo cambios»; el popup muestra la fecha de la lista y avisa si pasan más de 30 días.
- **Dominios recién registrados (NRD).** Se evaluó como señal adicional y **se descartó**: con el feed gratuito (70,000 por
  día) 0 de 273 phishings frescos de OpenPhish aparecieron en 11 días de NRD, y 0.02 % de phishing y 0.02 % de sitios
  legítimos coinciden, es decir, no distingue. Detalle en `docs/plan-limitaciones.md`.
