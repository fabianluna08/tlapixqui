/*
 * Listas de dominios con significado especial.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;

  // Procesadores de pago: muchas tiendas legítimas mandan la tarjeta aquí, no a su dominio.
  NS.data.paymentProcessors = {
    'stripe.com': 'Stripe', 'stripe.network': 'Stripe', 'mercadopago.com': 'Mercado Pago',
    'mercadopago.com.mx': 'Mercado Pago', 'mercadolibre.com': 'Mercado Pago', 'conekta.com': 'Conekta',
    'conekta.io': 'Conekta', 'openpay.mx': 'Openpay', 'paypal.com': 'PayPal', 'paypalobjects.com': 'PayPal',
    'braintreegateway.com': 'Braintree', 'payclip.com': 'Clip', 'clip.mx': 'Clip', 'adyen.com': 'Adyen',
    'adyenpayments.com': 'Adyen', 'checkout.com': 'Checkout.com', 'kushkipagos.com': 'Kushki',
    'netpay.com.mx': 'NetPay', 'evopayments.mx': 'EVO Payments', 'getnet.mx': 'Getnet',
    'billpocket.com': 'Billpocket', 'srpago.com': 'Sr. Pago', 'shopify.com': 'Shopify Payments',
    'squareup.com': 'Square', 'shopifycs.com': 'Shopify Payments', 'shopifyinc.com': 'Shopify Payments', 'paypal.me': 'PayPal', 'cybersource.com': 'Cybersource',
    'authorize.net': 'Authorize.net', 'worldpay.com': 'Worldpay', 'mitec.com.mx': 'MIT (Santander)',
    'banwire.com': 'Banwire', 'pagofacil.net': 'PagoFácil', 'paycode.com.mx': 'Paycode',
  };

  // Sufijos que solo registra el gobierno: cualquier eTLD+1 debajo es institucional.
  NS.data.restrictedSuffixes = { 'gob.mx': 'Gobierno de México', 'mil.mx': 'Gobierno de México' };

  // Canales de exfiltración: así sacan los datos los kits de phishing reales. Un formulario que manda
  // una CLABE a un bot de Telegram o a un webhook de Discord no tiene explicación legítima.
  // Formato: host + prefijo de ruta (vacío = todo el host).
  NS.data.exfilSinks = [
    { host: 'api.telegram.org', path: '/bot', name: 'un bot de Telegram' },
    { host: 'discord.com', path: '/api/webhooks', name: 'un webhook de Discord' },
    { host: 'discordapp.com', path: '/api/webhooks', name: 'un webhook de Discord' },
    { host: 'canary.discord.com', path: '/api/webhooks', name: 'un webhook de Discord' },
    { host: 'hooks.slack.com', path: '', name: 'un webhook de Slack' },
    { host: 'script.google.com', path: '/macros', name: 'un script de Google Apps Script' },
    { host: 'formspree.io', path: '', name: 'un servicio de formularios (Formspree)' , risk: 0.7 },
    { host: 'getform.io', path: '', name: 'un servicio de formularios (Getform)' , risk: 0.7 },
    { host: 'formsubmit.co', path: '', name: 'un servicio de formularios (FormSubmit)' , risk: 0.7 },
    { host: 'submit-form.com', path: '', name: 'un servicio de formularios', risk: 0.7 },
    { host: 'usebasin.com', path: '', name: 'un servicio de formularios (Basin)' , risk: 0.7 },
    { host: 'formcarry.com', path: '', name: 'un servicio de formularios (Formcarry)' , risk: 0.7 },
    { host: 'api.emailjs.com', path: '', name: 'un envío de correo desde el navegador (EmailJS)' },
    { host: 'webhook.site', path: '', name: 'un receptor de webhooks (webhook.site)' },
    { host: 'pipedream.net', path: '', name: 'un receptor de webhooks (Pipedream)' },
    { host: 'requestbin.com', path: '', name: 'un receptor de webhooks (RequestBin)' },
    { host: 'requestcatcher.com', path: '', name: 'un receptor de webhooks' },
    { host: 'beeceptor.com', path: '', name: 'un receptor de webhooks (Beeceptor)' },
    { host: 'ipinfo.io', path: '', name: 'un servicio de geolocalización por IP' },
  ];

  // Hosting de contenido de usuarios: popular ≠ seguro. Nunca se consideran confiables.
  // Formato: sufijo de hostname. Con «/ruta» al final aplica solo a esa ruta.
  NS.data.userHosting = [
    'github.io', 'githubusercontent.com', 'github.dev', 'gitlab.io', 'bitbucket.io', 'codeberg.page',
    'netlify.app', 'netlify.com', 'vercel.app', 'now.sh', 'pages.dev', 'workers.dev', 'r2.dev',
    'web.app', 'firebaseapp.com', 'firebasestorage.googleapis.com', 'appspot.com',
    'storage.googleapis.com', 'sites.google.com', 'docs.google.com/forms', 'forms.gle',
    'script.google.com', 'drive.google.com', 'googleusercontent.com',
    'herokuapp.com', 'onrender.com', 'fly.dev', 'railway.app', 'glitch.me', 'repl.co', 'replit.app',
    'replit.dev', 'codepen.io', 'codesandbox.io', 'csb.app', 'stackblitz.io', 'surge.sh',
    'azurewebsites.net', 'blob.core.windows.net', 'web.core.windows.net', 'azureedge.net',
    'forms.office.com', 'forms.microsoft.com', 'sharepoint.com', '1drv.ms', 'onedrive.live.com',
    's3.amazonaws.com', 'amplifyapp.com', 'cloudfront.net', 'awsapprunner.com',
    'wixsite.com', 'wix.com', 'weebly.com', 'weeblysite.com', 'square.site', 'godaddysites.com',
    'wordpress.com', 'blogspot.com', 'blogger.com', 'webflow.io', 'framer.app', 'framer.website',
    'notion.site', 'carrd.co', 'mystrikingly.com', 'strikingly.com', 'yolasite.com', 'jimdosite.com',
    'webnode.page', 'webnode.mx', 'site123.me', 'ucoz.net', 'tilda.ws', 'mailchimpsites.com',
    'jotform.com', 'typeform.com', 'formstack.com', 'zohopublic.com', 'surveymonkey.com', 'tally.so',
    '000webhostapp.com', 'ngrok.io', 'ngrok-free.app', 'ngrok.app', 'trycloudflare.com', 'loca.lt',
    'serveo.net', 'ipfs.io', 'dweb.link', 'w3s.link', 'cloudflare-ipfs.com', 'fleek.co',
    'beget.tech', 'netlify.live', 'deno.dev', 'myshopify.com', 'canva.site', 'my.canva.site',
    'linktr.ee', 'bio.link', 'start.page', 'telegra.ph', 'rentry.co', 'pastebin.com',
    // Agregados a partir del feed real (tools/eval-real.cjs): plataformas con cientos o miles de
    // subdominios de phishing en Phishing.Database (nov 2026).
    'gitbook.io', 'plesk.page', 'pantheonsite.io', 'cf-ipfs.com', 'nftstorage.link', 'infura-ipfs.io',
    'cprapid.com', 'typedream.app', 'xsph.ru', 'tw1.ru', 'tmweb.ru', 'swtest.ru', 'co.vu', 'webcindario.com',
    'usrfiles.com', 'filesusr.com', 'appdomain.cloud', 'atwebpages.com', 'mybluehost.me', 'runcloud.link',
    'ic0.app', 'wcomhost.com', 'selcdn.ru', 'brizy.site', 'temp-site.link', 'codeanyapp.com', 'umbler.net',
    'easywp.com', 'webwave.dev', 'ubpages.com', 'justns.ru', 'app.link', 'webspace.re', 'myqcloud.com',
    'preview-domain.com', 'teachable.com', 'my.id', 'biz.id', 'web.id',
    // DNS dinámico: cualquiera crea un subdominio en segundos
    'duckdns.org', 'ddns.net', 'no-ip.org', 'no-ip.biz', 'hopto.org', 'zapto.org', 'sytes.net', 'ddns.me',
    'serveo.net', 'freeddns.org', 'dynu.net', 'mooo.com', 'crabdance.com', 'chickenkiller.com', 'strangled.net',
    'ignorelist.com', 'twilightparadox.com', 'us.to', 'dynv6.net', 'dnsabr.com', 'linkpc.net',
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
