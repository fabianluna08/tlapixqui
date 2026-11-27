# Evaluación contra datos reales

Generado por `tools/eval-real.cjs` el 25 de noviembre de 2026. Ninguna prueba visitó un sitio: se evalúan nombres de dominio con el mismo motor que corre en la extensión.

## Resumen

- **Phishing real que ninguna lista conoce:** sin usar las listas, las heurísticas marcan con una señal concreta (imitación, DGA, hosting de usuarios, IP, punycode, http) el **49.5%** de una muestra de 30,000 dominios de Phishing.Database y el **87.3%** de las 300 URLs de OpenPhish. El resto cae en «desconocido» (0.4), que con una tarjeta pide confirmación: nunca pasa en silencio.
- **Phishing contra marcas mexicanas:** de 4,181 dominios del feed que usan el nombre de una marca de nuestra lista, sin listas bloquearíamos una CLABE en el **70.1%**.
- **Falsos positivos fuertes** (un dominio legítimo marcado como imitación, DGA o IP; con una CLABE se bloquearía): **0.2%** de 40,000 dominios legítimos al azar y **0.0%** de los 9,883 más populares.
- **DGA:** detecta el **52.3%** de 25 familias de malware con **0.3%** de falsos positivos. La entropía sola, con la misma tasa de error, detectaría el 7.5%.
- **Lista empaquetada:** 391,935 dominios en 1,146 KB (filtro de Bloom). Falsos positivos medidos: 0.0005% (objetivo 0.0010%).

## 1. Phishing.Database sin listas (muestra de 30,000)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Desconocido | 15,091 | 50.3% | `newpayee-unregistered.com`, `update-jp.co`, `filinlove.com` |
| Hosting de usuarios | 11,224 | 37.4% | `grup-wa-youtuber07.duckdns.org`, `blogspot.is`, `afcu29n.pages.dev` |
| DGA | 2,957 | 9.9% | `ccqbkwqklftehjyi-dot-millinium.ey.r.appspot.com`, `pub-4e9dcc9c391f449d97cae3d5b9245010.r2.dev`, `pub-d4c790896a25480db5862311427a4490.r2.dev` |
| IP directa | 424 | 1.4% | `51.195.240.164`, `124.71.222.255`, `52.200.182.217` |
| Marca en subdominio | 143 | 0.5% | `b4a.app`, `amazongd.xyz`, `onlinesechsb.com` |
| Imita marca (contiene el nombre) | 89 | 0.3% | `amazon-clone-2-8bnr4qpya-swissjake.vercel.app`, `hsbc-payee-authorise-security.net`, `dhl-package-up.azurewebsites.net` |
| Popular | 47 | 0.2% | `benchmarkemail.com`, `esy.es`, `e-autopay.com` |
| Imita marca (typo) | 17 | 0.1% | `amazoon.pw`, `app-sandander-b5e295.ingress-daribow.ewp.live`, `anazon.pics` |
| Punycode | 7 | 0.0% | `xn--ntagran-6ya.com`, `xn--uir33sk5suea537n.vip`, `001.xn--p1acf` |
| Verificado | 1 | 0.0% | `mercadolibre.com.mx` |

Qué haría la extensión:

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 12.1% | 87.7% | 0.2% |
| Tarjeta (1.0) | 49.5% | 50.3% | 0.2% |

## 2. OpenPhish sin listas (300 URLs)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| DGA | 159 | 53.0% | `ifps62-458rn4tdu-arcadawebapps2.vercel.app`, `c1t77f-kehr8a7q8-arcadawebapps2.vercel.app`, `ifps62-ag1rcrr19-arcadawebapps2.vercel.app` |
| Hosting de usuarios | 87 | 29.0% | `dan-san2006.github.io`, `ephemeral-squirrel-f84ee4.netlify.app`, `instagramloginpassword.blogspot.com` |
| Desconocido | 36 | 12.0% | `vh.net.pl`, `vh.net.pl`, `sso-auth.com` |
| Sin cifrar | 15 | 5.0% | `business-support-partner.com`, `business-support-partner.com`, `websiteseguro.com` |
| Popular | 2 | 0.7% | `azure.com`, `secureserver.net` |
| Imita marca (contiene el nombre) | 1 | 0.3% | `dhl-deliverylogistic7876.s3.us-east-2.amazonaws.com` |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 53.3% | 46.0% | 0.7% |
| Tarjeta (1.0) | 82.3% | 17.0% | 0.7% |

## 3. Phishing que usa marcas mexicanas (4,181 dominios, sin listas)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Marca en subdominio | 1,812 | 43.3% | `weebly.com`, `accesobnt24.com`, `com091-sn92.com` |
| Desconocido | 1,082 | 25.9% | `01ezdhsga.s3.us-east-1.amazonaws.com`, `01fhsghaa.s3.us-east-1.amazonaws.com`, `03650873652.s3.eu-west-2.amazonaws.com` |
| Imita marca (contiene el nombre) | 800 | 19.1% | `1-amazon.duckdns.org`, `scotiaweb1-online-scotiabank.com`, `66a10966b6b74235c06a61f5--amazon-miko-clon.netlify.app` |
| DGA | 265 | 6.3% | `000jbjdvvdhjvbdjvndvdv.s3.us-east-2.amazonaws.com`, `007a5701-5600-455b-84dc-c684b82e196b.s3.ap-northeast-2.amazonaws.com`, `03ssrd3334phd00p4sh0s33drcorequemenxxkjw3450w1jklsha.s3-ap-southeast-1.amazonaws.com` |
| Hosting de usuarios | 156 | 3.7% | `02ahan-mail-recover-382ukakla.s3.amazonaws.com`, `0365.s3.amazonaws.com`, `0wad3887.s3.amazonaws.com` |
| Imita marca (typo) | 54 | 1.3% | `amazonz.workers.dev`, `aamazon-11.com`, `aamazon-12.com` |
| Verificado | 11 | 0.3% | `mercadolibre.com.bo`, `mercadolibre.com.mx`, `mercadolibre.com.uy` |
| Popular | 1 | 0.0% | `tumblr.com` |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 70.1% | 29.6% | 0.3% |
| Tarjeta (1.0) | 73.8% | 25.9% | 0.3% |

Muestra: `ghjhuji-bhuji-jnijj.s3.ap-south-1.amazonaws.com`, `amazon.ase-aq.com`, `amazon-caseid2232022.lnk.to`, `amazon.co.uk.9yuc.ru`, `amazonmk.shop`, `amazon-sale.today`, `amazonmail.xyz`, `amazon.magcb.com`, `amazon.aamazon-11.com`, `auth-prod-dwsn.auth.us-east-1.amazoncognito.com`, `amazon.cintonazz.com`, `login-live-comungracious.s3.us-east-2.amazonaws.com`, `amazon.jp.qiefin.com`, `mcompanytoday.s3.us-east-2.amazonaws.com`, `amazon.ntfaec.top`

## 4. Dominios legítimos (muestra de 40,000, sin listas)

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Desconocido | 37,794 | 94.5% | `5maseldescuento.es`, `poradaprawna.pl`, `carrefourkuwait.com` |
| Hosting de usuarios | 1,046 | 2.6% | `berry-blossoms.myshopify.com`, `blogspot.tw`, `blogspot.it` |
| Popular | 954 | 2.4% | `tumblr.com`, `wapka.mobi`, `tumblr.com` |
| Punycode | 96 | 0.2% | `xn--80aa3apibga0d.xn--90ais`, `xn--80aiocnlq.xn--p1ai`, `xn--80aidokfob8e.xn--p1ai` |
| DGA | 88 | 0.2% | `dc40b24004fa11f35b7.com`, `wkggjmkrkvot.com`, `7017042b83a65ea.com` |
| Gobierno | 10 | 0.0% | `prepasonora.gob.mx`, `congresochihuahua2.gob.mx`, `ooapas.gob.mx` |
| Imita marca (contiene el nombre) | 8 | 0.0% | `sat-integral.org.ua`, `sat-flachantennen.de`, `sat-support.tv` |
| Imita marca (typo) | 3 | 0.0% | `amazo.com`, `eta-beta.de`, `lancome-usa.com` |
| Verificado | 1 | 0.0% | `mercadolibre.co.cr` |

| Dato | Bloquear | Avisar | Pasar |
|---|---:|---:|---:|
| CLABE (0.9) | 0.2% | 97.3% | 2.4% |
| Tarjeta (1.0) | 2.9% | 94.7% | 2.4% |

Con listas activas, la tasa de falsos positivos fuertes es 0.3%: hay dominios del ranking de popularidad que de verdad aparecen en feeds de phishing (sitios comprometidos).

## 5. Los 9,883 dominios más populares

| Señal que decidió | Dominios | % | Ejemplos |
|---|---:|---:|---|
| Popular | 9,821 | 99.4% | `google.com`, `youtube.com`, `facebook.com` |
| Verificado | 30 | 0.3% | `amazon.com`, `fedex.com`, `mercadolivre.com.br` |
| Hosting de usuarios | 19 | 0.2% | `blogspot.in`, `blogspot.com.br`, `blogspot.jp` |
| Procesador de pagos | 8 | 0.1% | `paypal.com`, `shopify.com`, `squareup.com` |
| Gobierno | 4 | 0.0% | `sep.gob.mx`, `www.gob.mx`, `df.gob.mx` |
| Punycode | 1 | 0.0% | `xn--igbhe7b5a3d5a.com` |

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

De 392,178 entradas de Phishing.Database, 29 se excluyeron por ser dominios populares, oficiales o de hosting (por ejemplo `angelfire.com`, `apkpure.com`, `aseg.gob.mx`, `bio.link`, `bit.ly`, `ccm.net`), y 49,034 se guardaron solo como hostname exacto para no castigar a todo el dominio.

## Cómo leer estos números

- «Desconocido» no es un fallo: un dominio sin señales recibe 0.4, así que una tarjeta pide confirmación y una CLABE (0.36) también.
- La muestra legítima viene del ranking de Alexa del dataset DGA: es tráfico real, pero con sesgo hacia sitios en inglés.
- Ninguna de estas cifras usa la lista para evaluar la propia lista, salvo donde se indica «con listas».
