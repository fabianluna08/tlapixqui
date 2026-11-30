# Evaluación contra datos reales

Generado por `tools/eval-real.cjs` el 30 de noviembre de 2026. Ninguna prueba visitó un sitio: se evalúan nombres de dominio con el mismo motor que corre en la extensión.

## Resumen

- **Phishing real que ninguna lista conoce:** sin usar las listas, las heurísticas marcan con una señal concreta (imitación, DGA, hosting de usuarios, IP, punycode, http) el **49.5%** de una muestra de 30,000 dominios de Phishing.Database y el **92.0%** de las 300 URLs de OpenPhish. El resto cae en «desconocido» (0.4), que con una tarjeta pide confirmación: nunca pasa en silencio.
- **Phishing contra marcas mexicanas:** de 4,181 dominios del feed que usan el nombre de una marca de nuestra lista, sin listas bloquearíamos una CLABE en el **70.0%**.
- **Falsos positivos fuertes** (un dominio legítimo marcado como imitación, DGA o IP; con una CLABE se bloquearía): **0.2%** de 40,000 dominios legítimos al azar y **0.0%** de los 10,000 más populares.
- **DGA:** detecta el **52.3%** de 25 familias de malware con **0.3%** de falsos positivos. La entropía sola, con la misma tasa de error, detectaría el 7.5%.
- **Lista empaquetada:** 391,935 dominios en 1,146 KB (filtro de Bloom). Falsos positivos medidos: 0.0005% (objetivo 0.0010%).

## 1. Phishing.Database sin listas (muestra de 30,000)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Desconocido | 15,012 | 50.0% | `newpayee-unregistered.com`, `update-jp.co`, `filinlove.com` |
| Hosting de usuarios | 11,223 | 37.4% | `grup-wa-youtuber07.duckdns.org`, `blogspot.is`, `afcu29n.pages.dev` |
| DGA | 2,957 | 9.9% | `ccqbkwqklftehjyi-dot-millinium.ey.r.appspot.com`, `pub-4e9dcc9c391f449d97cae3d5b9245010.r2.dev`, `pub-d4c790896a25480db5862311427a4490.r2.dev` |
| IP directa | 424 | 1.4% | `51.195.240.164`, `124.71.222.255`, `52.200.182.217` |
| Marca en subdominio | 144 | 0.5% | `b4a.app`, `amazongd.xyz`, `onlinesechsb.com` |
| Popular | 126 | 0.4% | `temporary.site`, `mncdn.com`, `neocities.org` |
| Imita marca (contiene el nombre) | 89 | 0.3% | `amazon-clone-2-8bnr4qpya-swissjake.vercel.app`, `hsbc-payee-authorise-security.net`, `dhl-package-up.azurewebsites.net` |
| Imita marca (typo) | 17 | 0.1% | `amazoon.pw`, `app-sandander-b5e295.ingress-daribow.ewp.live`, `anazon.pics` |
| Punycode | 7 | 0.0% | `xn--ntagran-6ya.com`, `xn--uir33sk5suea537n.vip`, `001.xn--p1acf` |
| Verificado | 1 | 0.0% | `mercadolibre.com.mx` |

Qué haría la extensión:

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 12.1% | 87.5% | 0.4% |
| Tarjeta (1.0) | 49.5% | 50.1% | 0.4% |

## 2. OpenPhish sin listas (300 URLs)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| DGA | 179 | 59.7% | — |
| Hosting de usuarios | 76 | 25.3% | — |
| Desconocido | 23 | 7.7% | — |
| Sin cifrar | 19 | 6.3% | — |
| Popular | 1 | 0.3% | — |
| Imita marca (contiene el nombre) | 1 | 0.3% | — |
| Imita marca (typo) | 1 | 0.3% | — |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 60.3% | 39.3% | 0.3% |
| Tarjeta (1.0) | 85.7% | 14.0% | 0.3% |

## 3. Phishing que usa marcas mexicanas (4,181 dominios, sin listas)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Marca en subdominio | 1,808 | 43.2% | `weebly.com`, `accesobnt24.com`, `com091-sn92.com` |
| Desconocido | 1,080 | 25.8% | `01ezdhsga.s3.us-east-1.amazonaws.com`, `01fhsghaa.s3.us-east-1.amazonaws.com`, `03650873652.s3.eu-west-2.amazonaws.com` |
| Imita marca (contiene el nombre) | 799 | 19.1% | `1-amazon.duckdns.org`, `scotiaweb1-online-scotiabank.com`, `66a10966b6b74235c06a61f5--amazon-miko-clon.netlify.app` |
| DGA | 265 | 6.3% | `000jbjdvvdhjvbdjvndvdv.s3.us-east-2.amazonaws.com`, `007a5701-5600-455b-84dc-c684b82e196b.s3.ap-northeast-2.amazonaws.com`, `03ssrd3334phd00p4sh0s33drcorequemenxxkjw3450w1jklsha.s3-ap-southeast-1.amazonaws.com` |
| Hosting de usuarios | 152 | 3.6% | `02ahan-mail-recover-382ukakla.s3.amazonaws.com`, `0365.s3.amazonaws.com`, `0wad3887.s3.amazonaws.com` |
| Imita marca (typo) | 54 | 1.3% | `amazonz.workers.dev`, `aamazon-11.com`, `aamazon-12.com` |
| Popular | 12 | 0.3% | `lnk.to`, `lnk.to`, `lnk.to` |
| Verificado | 11 | 0.3% | `mercadolibre.com.bo`, `mercadolibre.com.mx`, `mercadolibre.com.uy` |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 70.0% | 29.5% | 0.6% |
| Tarjeta (1.0) | 73.6% | 25.8% | 0.6% |

Muestra: `ghjhuji-bhuji-jnijj.s3.ap-south-1.amazonaws.com`, `amazon.ase-aq.com`, `amazon-caseid2232022.lnk.to`, `amazon.co.uk.9yuc.ru`, `amazonmk.shop`, `amazon-sale.today`, `amazonmail.xyz`, `amazon.magcb.com`, `amazon.aamazon-11.com`, `auth-prod-dwsn.auth.us-east-1.amazoncognito.com`, `amazon.cintonazz.com`, `login-live-comungracious.s3.us-east-2.amazonaws.com`, `amazon.jp.qiefin.com`, `mcompanytoday.s3.us-east-2.amazonaws.com`, `amazon.ntfaec.top`

## 4. Dominios legítimos (muestra de 40,000, sin listas)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Desconocido | 37,976 | 94.9% | `5maseldescuento.es`, `poradaprawna.pl`, `carrefourkuwait.com` |
| Hosting de usuarios | 1,046 | 2.6% | `berry-blossoms.myshopify.com`, `blogspot.tw`, `blogspot.it` |
| Popular | 772 | 1.9% | `tumblr.com`, `tumblr.com`, `tumblr.com` |
| Punycode | 96 | 0.2% | `xn--80aa3apibga0d.xn--90ais`, `xn--80aiocnlq.xn--p1ai`, `xn--80aidokfob8e.xn--p1ai` |
| DGA | 88 | 0.2% | `dc40b24004fa11f35b7.com`, `wkggjmkrkvot.com`, `7017042b83a65ea.com` |
| Gobierno | 10 | 0.0% | `prepasonora.gob.mx`, `congresochihuahua2.gob.mx`, `ooapas.gob.mx` |
| Imita marca (contiene el nombre) | 8 | 0.0% | `sat-integral.org.ua`, `sat-flachantennen.de`, `sat-support.tv` |
| Imita marca (typo) | 3 | 0.0% | `amazo.com`, `eta-beta.de`, `lancome-usa.com` |
| Verificado | 1 | 0.0% | `mercadolibre.co.cr` |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 0.2% | 97.8% | 2.0% |
| Tarjeta (1.0) | 2.9% | 95.2% | 2.0% |

Con listas activas, la tasa de falsos positivos fuertes es 0.3%: hay dominios del ranking de popularidad que de verdad aparecen en feeds de phishing (sitios comprometidos).

## 5. Los 10,000 dominios más populares

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Popular | 9,950 | 99.5% | `google.com`, `cloudflare.com`, `amazonaws.com` |
| Verificado | 20 | 0.2% | `amazon.com`, `mercadolivre.com.br`, `mercadolibre.com.ar` |
| Punycode | 12 | 0.1% | `xn--12c1ezaww.com`, `xn--l3ca4b6dsc1b.com`, `xn--18-3qi3cza3b2a2dxc4b9a.com` |
| Procesador de pagos | 11 | 0.1% | `shopify.com`, `paypal.com`, `stripe.com` |
| Hosting de usuarios | 5 | 0.1% | `blogspot.co.uk`, `blogspot.de`, `blogspot.ca` |
| exfil | 1 | 0.0% | `ipinfo.io` |
| Gobierno | 1 | 0.0% | `www.gob.mx` |

## 6. DGA por familia

| Familia | Detección |
|---|---:|
| rovnix | 99.9% |
| corebot | 99.8% |
| qadars | 98.6% |
| murofet | 97.5% |
| ranbyus | 92.8% |
| emotet | 92.8% |
| tinba | 91.3% |
| cryptolocker | 90.1% |
| fobber | 86.9% |
| ramdo | 82.1% |
| dircrypt | 79.4% |
| ramnit | 75.4% |
| necurs | 73.2% |
| padcrypt | 67.2% |
| pykspa | 39.0% |
| kraken | 19.4% |
| symmi | 17.6% |
| vawtrak | 3.0% |
| simda | 1.2% |
| nymaim | 0.3% |
| conficker | 0.2% |
| gozi | 0.0% |
| matsnu | 0.0% |
| pushdo | 0.0% |
| suppobox | 0.0% |

Las familias de diccionario (gozi, matsnu, suppobox, nymaim) arman dominios con palabras reales: por diseño no se ven aleatorios. Las de etiquetas cortas (conficker, pushdo, simda, kraken, vawtrak) quedan bajo el mínimo de 10 caracteres. Para esas está la lista.

## 7. Higiene de los feeds

De 392,178 entradas de Phishing.Database, 29 se excluyeron por ser dominios populares, oficiales o de hosting (por ejemplo `amazon.ie`, `angelfire.com`, `apkpure.com`, `aseg.gob.mx`, `bio.link`, `bit.ly`), y 48,293 se guardaron solo como hostname exacto para no castigar a todo el dominio.

## Cómo leer estos números

- «Desconocido» no es un fallo: un dominio sin señales recibe 0.4, así que una tarjeta pide confirmación y una CLABE (0.36) también.
- La muestra legítima viene del ranking de Alexa del dataset DGA: es tráfico real, pero con sesgo hacia sitios en inglés.
- Ninguna de estas cifras usa la lista para evaluar la propia lista, salvo donde se indica «con listas».
