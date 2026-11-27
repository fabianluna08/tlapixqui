/*
 * Marcas que el phishing en México imita más, con sus dominios oficiales (eTLD+1).
 * `tokens`: nombres que, si aparecen en un dominio que no es el oficial, delatan imitación.
 *   - tokens de 6+ letras se buscan como subcadena (banorteseguro, mi-banorte, banort3…)
 *   - `short`: tokens cortos o ambiguos solo cuentan como palabra completa (sat-pagos, bbva-mx)
 * Verifiquen cada dominio oficial antes de producción: una marca puede estrenar dominios.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  NS.data.brands = [
    // Bancos
    { name: 'Banorte', domains: ['banorte.com', 'banorte.com.mx'], tokens: ['banorte'] },
    { name: 'BBVA México', domains: ['bbva.mx', 'bbva.com', 'bancomer.com', 'bbvanet.com.mx'], tokens: ['bancomer', 'bbvanet'], short: ['bbva'] },
    { name: 'Santander', domains: ['santander.com.mx', 'santander.com'], tokens: ['santander'] },
    { name: 'Banamex', domains: ['banamex.com', 'citibanamex.com', 'banamex.com.mx'], tokens: ['banamex', 'citibanamex'] },
    { name: 'HSBC México', domains: ['hsbc.com.mx', 'hsbc.com'], tokens: [], short: ['hsbc'] },
    { name: 'Scotiabank', domains: ['scotiabank.com.mx', 'scotiabank.com'], tokens: ['scotiabank'] },
    { name: 'Banco Azteca', domains: ['bancoazteca.com.mx', 'bancoazteca.com'], tokens: ['bancoazteca', 'bazteca'] },
    { name: 'Inbursa', domains: ['inbursa.com', 'inbursa.com.mx'], tokens: ['inbursa'] },
    { name: 'BanCoppel', domains: ['bancoppel.com', 'coppel.com'], tokens: ['bancoppel', 'coppel'] },
    { name: 'Banregio', domains: ['banregio.com'], tokens: ['banregio'] },
    { name: 'Afirme', domains: ['afirme.com', 'afirme.com.mx'], tokens: ['afirme'] },
    { name: 'BanBajío', domains: ['bb.com.mx', 'bancodelbajio.com.mx'], tokens: ['banbajio', 'bancodelbajio'] },
    { name: 'Hey Banco', domains: ['heybanco.com'], tokens: ['heybanco'] },
    { name: 'Nu México', domains: ['nu.com.mx', 'nubank.com.br'], tokens: ['nubank', 'numexico'] },
    { name: 'Banco del Bienestar', domains: ['bancodelbienestar.fintech.gob.mx'], tokens: ['bancodelbienestar', 'bienestarazteca'] },
    { name: 'Klar', domains: ['klar.mx'], tokens: [], short: ['klar'] },
    { name: 'Stori', domains: ['storicard.com'], tokens: ['storicard'] },
    { name: 'Spin by OXXO', domains: ['spinbyoxxo.com.mx'], tokens: ['spinbyoxxo'], short: ['oxxo'] },
    // Pagos y comercio
    { name: 'Mercado Pago', domains: ['mercadopago.com.mx', 'mercadopago.com', 'mercadopago.com.ar', 'mercadopago.com.br', 'mercadopago.cl', 'mercadopago.com.co', 'mercadopago.com.pe', 'mercadopago.com.uy'], tokens: ['mercadopago'] },
    { name: 'Mercado Libre', domains: ['mercadolibre.com.mx', 'mercadolibre.com', 'mercadolibre.com.ar', 'mercadolivre.com.br', 'mercadolibre.cl', 'mercadolibre.com.co', 'mercadolibre.co.cr', 'mercadolibre.com.ec', 'mercadolibre.com.pe', 'mercadolibre.com.uy', 'mercadolibre.com.ve', 'mercadolibre.com.bo', 'mercadolibre.com.py', 'mercadolibre.com.do', 'mercadolibre.com.gt', 'mercadolibre.com.hn', 'mercadolibre.com.ni', 'mercadolibre.com.pa', 'mercadolibre.com.sv', 'mercadolibre.com.pr', 'mercadolivre.com'], tokens: ['mercadolibre', 'mercadolivre'] },
    { name: 'Amazon México', domains: ['amazon.com.mx', 'amazon.com'], tokens: [], short: ['amazon'] },
    { name: 'Liverpool', domains: ['liverpool.com.mx'], tokens: [], short: ['liverpool'] },
    // Gobierno
    { name: 'SAT', domains: ['sat.gob.mx'], tokens: [], short: ['sat'] },
    { name: 'IMSS', domains: ['imss.gob.mx'], tokens: [], short: ['imss'] },
    { name: 'Infonavit', domains: ['infonavit.org.mx'], tokens: ['infonavit'] },
    { name: 'CFE', domains: ['cfe.mx', 'cfe.gob.mx'], tokens: [], short: ['cfe'] },
    { name: 'Gobierno de México', domains: ['gob.mx'], tokens: [], short: ['gobmx', 'renapo'] },
    // Telecom
    { name: 'Telcel', domains: ['telcel.com', 'mitelcel.com'], tokens: ['telcel'] },
    { name: 'Telmex', domains: ['telmex.com'], tokens: ['telmex'] },
    // Paqueterías
    { name: 'Correos de México', domains: ['correosdemexico.gob.mx'], tokens: ['correosdemexico', 'sepomex'] },
    { name: 'Estafeta', domains: ['estafeta.com'], tokens: ['estafeta'] },
    { name: 'DHL', domains: ['dhl.com', 'dhl.com.mx'], tokens: [], short: ['dhl'] },
    { name: 'FedEx', domains: ['fedex.com'], tokens: [], short: ['fedex'] },
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
