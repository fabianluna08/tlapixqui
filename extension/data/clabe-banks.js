/*
 * Prefijos de CLABE (3 dígitos) → institución.
 * Fuente: lista de participantes SPEI de Banxico (banxico.org.mx/cep-scl/listaInstituciones.do,
 * consultada el 24 nov 2026; se usan los últimos 3 dígitos de la clave) más claves históricas
 * de la ABM que aún aparecen en CLABEs viejas. Verifiquen contra Banxico antes de producción.
 */
(function (root) {
  'use strict';
  const NS = root.DNSShield;
  NS.data.clabeBanks = {
    '002': 'Banamex', '006': 'Bancomext', '009': 'Banobras', '012': 'BBVA México', '014': 'Santander',
    '019': 'Banjército', '021': 'HSBC', '030': 'BanBajío', '032': 'IXE', '036': 'Inbursa',
    '037': 'Interacciones', '042': 'Mifel', '044': 'Scotiabank', '058': 'Banregio', '059': 'Invex',
    '060': 'Bansi', '062': 'Afirme', '072': 'Banorte', '102': 'Royal Bank', '103': 'American Express',
    '106': 'Bank of America', '108': 'MUFG', '110': 'J.P. Morgan', '112': 'Monex', '113': 'Ve por Más',
    '116': 'ING', '124': 'Citi México', '126': 'Credit Suisse', '127': 'Banco Azteca', '128': 'Kapital',
    '129': 'Barclays', '130': 'Compartamos', '131': 'Famsa', '132': 'Multiva', '133': 'Actinver',
    '134': 'Walmart', '135': 'Nafin', '136': 'Intercam', '137': 'BanCoppel', '138': 'Ualá',
    '139': 'UBS', '140': 'Consubanco', '141': 'Volkswagen', '143': 'CIBanco', '145': 'Bbase',
    '147': 'Bankaool', '148': 'PagaTodo', '150': 'Inmobiliario', '151': 'Donde', '152': 'Bancrea',
    '154': 'Banco Covalto', '155': 'ICBC', '156': 'Sabadell', '157': 'Shinhan', '158': 'Mizuho',
    '159': 'Bank of China', '160': 'Banco S3', '166': 'Banco del Bienestar', '167': 'Hey Banco',
    '168': 'Hipotecaria Federal', '170': 'Revolut', '600': 'Monex CB', '601': 'GBM', '602': 'Masari',
    '605': 'Value', '606': 'Estructuradores', '607': 'Tiber', '608': 'Vector', '610': 'B&B',
    '614': 'Accival', '615': 'Merrill Lynch', '616': 'Finamex', '617': 'Valmex', '618': 'Única',
    '619': 'MAPFRE', '620': 'Profuturo', '621': 'CB Actinver', '622': 'Actinver', '623': 'Skandia',
    '626': 'CB Deutsche', '627': 'Zurich', '628': 'Zurich Vida', '629': 'Su Casita', '630': 'CB Intercam',
    '631': 'CI Bolsa', '632': 'Bulltick', '633': 'Sterling', '634': 'Fincomún', '636': 'HDI Seguros',
    '637': 'Order', '638': 'Nu México', '640': 'CB J.P. Morgan', '642': 'Reforma', '646': 'STP',
    '647': 'Telecomm', '648': 'Evercore', '649': 'Skandia', '651': 'Segmty', '652': 'Credicapital',
    '653': 'Kuspit', '655': 'Sofiexpress', '656': 'Unagra', '659': 'ASP Integra', '660': 'Altor',
    '661': 'Klar', '670': 'Libertad', '677': 'Caja Pop. Mexica', '680': 'Cristóbal Colón',
    '683': 'Caja Telefonistas', '684': 'Transfer', '685': 'FIRA', '688': 'Crediclub', '699': 'Fondeadora',
    '703': 'Tesored', '706': 'Arcus', '710': 'Nvio', '714': 'PPBalance', '715': 'Cashi', '720': 'MexPago',
    '721': 'albo', '722': 'Mercado Pago', '723': 'Cuenca', '725': 'CoopDesarrollo', '727': 'Transfer Direct',
    '728': 'Spin by OXXO', '729': 'Dep y Pag Dig', '730': 'Clip', '732': 'Peibo', '734': 'Finco Pay',
    '738': 'Fintoc', '901': 'CLS', '902': 'Indeval', '903': 'CoDi Valida',
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
