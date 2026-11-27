# Tlapixqui contra los competidores en VirusTotal

Corrida: 2026-11-27T22:54:23.951Z · 60 dominios al azar (semilla 7) de muestra-dia-cero.txt · etiqueta `dia-cero`.

**Qué se mide.** Los mismos dominios de phishing, que Phishing.Database agregó entre el 2 de octubre y el 25 de
noviembre de 2026 y que **no** estaban en la lista empaquetada de Tlapixqui. VirusTotal reporta qué marca hoy cada
motor (Google Safe Browsing, Kaspersky, BitDefender…). Tlapixqui se evalúa **sin internet y sin listas**, solo con
heurísticas, que es su situación con un dominio que no conoce.

**Ojo, no es una carrera justa a favor de nadie:** los competidores llevan hasta 8 semanas viendo estos dominios
(sus listas se actualizan); Tlapixqui los ve por primera vez. Y un motor que «no marca» puede ser porque nunca lo
analizó. Solo se consultaron nombres de dominio a la API de VirusTotal; no se visitó ningún sitio.

## Resumen

| | Dominios | % |
|---|---:|---:|
| VirusTotal los conoce | 59 | 98.3% |
| Al menos un motor los marca hoy | 59 | 98.3% |
| **Google Safe Browsing** los marca hoy | sin dato | — |
| Tlapixqui, sin listas: señal concreta (riesgo > 0.4) | 13 | 21.7% |
| Tlapixqui, sin listas: bloquearía una tarjeta (riesgo ≥ 0.6) | 13 | 21.7% |
| Tlapixqui, sin listas: bloquearía una CLABE | 2 | 3.3% |
| Tlapixqui, sin listas: dejaría pasar una tarjeta en silencio (riesgo < 0.3) | 0 | 0.0% |
| Ningún motor los marca, pero Tlapixqui bloquearía una tarjeta | 1 | 1.7% |
| Tlapixqui bloquearía una tarjeta y Google Safe Browsing no los marca | sin dato | — |
| Google Safe Browsing los marca y Tlapixqui no bloquearía | sin dato | — |

Señal que decidió en Tlapixqui: unknown 47 · hosting 11 · dga 2.

## Detección por motor (sobre los 59 que VirusTotal conoce)

| Motor | Marca | % |
|---|---:|---:|
| alphaMountain.ai | 58 | 98.3% |
| Fortinet | 41 | 69.5% |
| SOCRadar | 40 | 67.8% |
| Gridinsoft | 36 | 61.0% |
| VIPRE | 36 | 61.0% |
| Webroot | 35 | 59.3% |
| BitDefender | 32 | 54.2% |
| G-Data | 32 | 54.2% |
| Lionic | 29 | 49.2% |
| Forcepoint ThreatSeeker | 27 | 45.8% |
| ESET | 26 | 44.1% |
| Sophos | 26 | 44.1% |
| CyRadar | 22 | 37.3% |
| Kaspersky | 19 | 32.2% |
| LevelBlue | 19 | 32.2% |

Motores conocidos que no aparecen arriba: Google Safebrowsing sin dato · Netcraft 18.6% · Avira sin dato · Phishtank 0.0% · OpenPhish 0.0% · Trustwave sin dato · Emsisoft 13.6%.

## Limitaciones

- **Google Safe Browsing no aparece en los reportes de dominio de VirusTotal** (se consulta sobre URLs completas), así que este experimento no dice nada de Google. Para medirlo hace falta la API de Safe Browsing o consultas por URL.
- 60 dominios: el margen de error es amplio (±13 puntos aprox.).
- La muestra viene de un feed internacional (carteras cripto, servicios de EE. UU.); casi no hay marcas mexicanas, que es donde Tlapixqui tiene ventaja.
- VirusTotal muestra el último análisis de cada dominio, no cuándo lo marcó cada motor por primera vez.
- Tlapixqui decide con el dato además del dominio: este experimento solo compara la parte del destino.

Reproducir: `node tools/vt-compare.cjs rawdata/vt/muestra-dia-cero.txt --label dia-cero` (clave en ~/.vt_api_key) y `node tools/vt-report.cjs`.
