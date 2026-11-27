# Phishing de día cero: solo heurísticas

Generado por `tools/eval-dia-cero.cjs`. Descarga: **27 nov 2026, 16:35 h CDMX** (`2026-11-27T22:35:19.202Z`). Lista empaquetada en la extensión: 391,935 dominios, compilada el 24 nov 2026, 23:31 h CDMX.
Ningún dominio de phishing se visitó ni se resolvió: se evalúan como texto con el mismo motor que corre en Chrome, con **todas las listas apagadas**.

## Resumen

- **Muestra:** 1,146 dominios de phishing que entraron a Phishing.Database después de la instantánea empaquetada y que la lista empaquetada no conoce.
- **Con señal concreta** (riesgo > 0.4: imitación, DGA, IP, hosting de usuarios, http): **28.1%** (322 de 1,146; IC 95 %: 25.6%–30.8%).
- **CLABE:** bloquear 3.8% · avisar 96.1% · pasar 0.1%. **Tarjeta:** bloquear 28.0% · avisar 71.9% · pasar 0.1%.
- **Imitan marcas mexicanas:** 0 de 1,146 (0.0%). **Con 0 casos no hay cifra de día cero para marcas mexicanas que se pueda presentar.**
- **Contraste, OpenPhish de hoy** (URLs completas, 297 fuera de la lista empaquetada): señal concreta en **80.5%** (IC 95 %: 75.6%–84.6%); CLABE bloqueada 45.5%, tarjeta bloqueada 65.7%; con marca mexicana: 1.
- **Falsos positivos fuertes** (riesgo ≥ 0.6) en legítimos mexicanos: 0.0% de 32 `.mx` populares; CLABE bloqueada en 0.0%.

## 1. De dónde salen los dominios «nuevos»

| Archivo | Dominios | Ya en la lista empaquetada | Último commit que lo cambió |
|---|---:|---:|---|
| `Phishing-Database/Phishing.Database/phishing-domains-NEW-today.txt` | 3 | 1 | 23 dic 2025, 06:38 h CDMX |
| `Phishing-Database/Phishing.Database/phishing-domains-NEW-last-hour.txt` | 0 | 0 | 2 oct 2026, 09:30 h CDMX |

El archivo de «altas de hoy» del repositorio principal no es de hoy, y el feed `phishing-domains-ACTIVE.txt` que empaquetamos dejó de cambiar el 2 oct 2026, 09:30 h CDMX: la lista «compilada el 25 de noviembre» es en realidad una instantánea de esa fecha. Por eso la muestra principal sale del repositorio central de altas, **`Phishing-Database/phishing`** (`additions/permanent/`): todo lo agregado entre el commit [`f02c7cb4`](https://github.com/Phishing-Database/phishing/commit/f02c7cb45339feae49a886135874221a38e7be35) (2 oct 2026, 05:58 h CDMX, el último antes de que ACTIVE se congelara) y [`76318bfa`](https://github.com/Phishing-Database/phishing/commit/76318bfa8fc7e4b0d543f72b87024528bbf1f698) (25 nov 2026, 12:52 h CDMX).

| Archivo de altas | En BASE | En HEAD | Agregados |
|---|---:|---:|---:|
| `domains.list` (hosts) | 3,547 | 4,660 | 1,113 |
| `domains.wildcard.list` (hosts) | 4,926 | 4,951 | 25 |
| `links.list` (hosts) | 6,948 | 7,294 | 346 |

Candidatos (unión de hosts, más los de NEW-today): **1,158**. Ya estaban en la lista empaquetada (filtro de Bloom con la misma cadena de sufijos que `reputation.js`): **12**. Quedan **1,146** verdaderamente nuevos para Tlapixqui.

## 2. Phishing nuevo, sin listas (1,146 dominios)

| Señal que decidió | Riesgo | Dominios | % | Ejemplos |
|---|---:|---:|---:|---|
| Desconocido | 0.4 | 823 | 71.8% | `1-password.cc`, `1688360.cc`, `1password-vault.co` |
| Hosting de usuarios | 0.6 | 277 | 24.2% | `165-154-235-16.cprapid.com`, `atomic-event.vercel.app`, `binance-1-2-11-uniswap.vercel.app` |
| DGA | 0.7 | 44 | 3.8% | `1y69gy2mdzaltz1.icu`, `5vobauua3ojpklx.icu`, `dwwcuivvbvhofficial.icu` |
| Popular | 0.1 | 1 | 0.1% | `encrypted-tbn0.gstatic.com` |
| Punycode | 0.5 | 1 | 0.1% | `tronscan.xn--fiqs8s` |

Qué haría la extensión:

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 3.8% | 96.1% | 0.1% |
| Tarjeta (1.0) | 28.0% | 71.9% | 0.1% |

Por qué la CLABE casi nunca se bloquea aquí: hosting de usuarios da 0.9 × 0.6 = 0.54 (avisar) y solo DGA (0.63) o imitación (0.81) llegan a 0.6. Lo marcado «Popular» es ruido del feed (un CDN legítimo que venía en `links.list`).

## 3. Subconjunto que imita marcas mexicanas (0 dominios)

Filtro por nombre con los tokens de `extension/data/brands.js` y la misma distinción que el motor: `tokens` como subcadena (al inicio o tras un separador) y `short` (bbva, hsbc, sat, oxxo, amazon…) solo como palabra completa, para no contar `amazonaws.com` como Amazon.

Ningún dominio nuevo usa el nombre de una marca mexicana de la lista.

**Referencia, no es día cero:** en `docs/evaluacion.md` (`tools/eval-real.cjs`), los 4,181 dominios con marca mexicana de *todo* el feed de Phishing.Database, evaluados también sin listas, dan CLABE bloqueada en 70.1%. Ese conjunto es phishing «viejo» (ya en listas) y su filtro cuenta los nombres cortos como subcadena (`amazonaws` entra como Amazon), así que no sustituye la cifra de día cero.

## 3b. Contraste: OpenPhish de hoy, solo heurísticas

Feed público de OpenPhish (último commit 27 nov 2026, 06:00 h CDMX): 300 URLs; 297 (277 hosts) no estaban en la lista empaquetada. Sus términos prohíben redistribuirlo: aquí van **solo totales**, sin ejemplos.

| Señal que decidió | Riesgo | Dominios | % | Ejemplos |
|---|---:|---:|---:|---|
| DGA | 0.7 | 134 | 45.1% | — |
| Hosting de usuarios | 0.6 | 60 | 20.2% | — |
| Desconocido | 0.4 | 58 | 19.5% | — |
| Sin cifrar | 0.5 | 44 | 14.8% | — |
| Marca en subdominio | 0.9 | 1 | 0.3% | — |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 45.5% | 54.5% | 0.0% |
| Tarjeta (1.0) | 65.7% | 34.3% | 0.0% |

URLs de OpenPhish que usan el nombre de una marca mexicana: **1** → CLABE bloquear 100.0% · avisar 0.0%.

## 4. Falsos positivos en dominios mexicanos legítimos

| Muestra | Dominios | Riesgo ≥ 0.6 | CLABE bloqueada | CLABE avisar |
|---|---:|---:|---:|---:|
| `.mx` de la lista de popularidad empaquetada | 32 | 0.0% | 0.0% | 0.0% |
| Dominios oficiales de las 33 marcas | 79 | 0.0% | 0.0% | 1.3% |

No hay `rawdata/tranco.csv` en esta máquina, así que no se midió la cola larga de sitios mexicanos.



**Sesgo:** esta muestra es fácil. Los populares reciben riesgo 0.1 por estar en la lista de popularidad, y los oficiales reciben 0 por definición (son la lista de marcas). Mide que las reglas no se disparen contra sitios conocidos, no la tasa de error en tiendas, despachos o municipios pequeños, que son los que caen en «desconocido» (0.4 → la CLABE pide confirmación).

## Limitaciones

- **«Nuevo» es relativo a Phishing.Database, no al mundo.** Que un dominio entre hoy a esta base no prueba que Safe Browsing o un antivirus no lo conocieran antes. No medimos a ningún competidor directamente.
- **No es «hoy» en sentido estricto.** El archivo NEW-today del repositorio principal está congelado; la muestra cubre las altas de 2 oct 2026, 05:58 h CDMX a 25 nov 2026, 12:52 h CDMX. Varios son reportes manuales de «falso negativo» (campañas contra carteras cripto y cooperativas de EE. UU.), no un flujo automático representativo.
- **Las marcas que conoce el motor son mexicanas.** Un dominio que imita a Ledger, Trezor o Navy Federal queda en «desconocido»: por diseño, no por error de medición. El porcentaje global no es el del público objetivo.
- **Solo el nombre.** No se mira el contenido de la página, el certificado ni la edad del dominio, que en la extensión tampoco se usan.
- **Muestra chica.** 1,146 dominios nuevos: los intervalos de confianza son amplios.
- **«Desconocido» no es dejar pasar:** con 0.4, la tarjeta (0.40) y la CLABE (0.36) piden confirmación. Pero tampoco es bloquear.
