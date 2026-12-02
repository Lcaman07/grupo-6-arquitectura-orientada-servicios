/**
 * PUERTO EMPRESARIAL (Arquitectura Hexagonal) — fuente de datos de contribuyentes
 * ----------------------------------------------------------------------------
 * El dominio (services/empresarialService.js) solo conoce este puerto:
 *   consultarRuc(ruc)                      -> { datos, intentos, tiempoMs, backend, reglaStrangler }
 *   resumenPorUbigeo(ubigeo, tamMuestra)   -> { datos, intentos, tiempoMs, backend, reglaStrangler }
 * Detrás hay dos adaptadores intercambiables con el MISMO contrato:
 *   SUNAT-LEGADO-SOAP  (sunatSoapAdapter)   y   SUNAT-CLOUD-REST  (sunatCloudAdapter)
 * La regla del Strangler Fig (bus/strangler.js) elige el adaptador en cada llamada.
 */
const sunatSoapAdapter = require('./sunatSoapAdapter');
const sunatCloudAdapter = require('./sunatCloudAdapter');
const strangler = require('../bus/strangler');
const metricas = require('../bus/metricas');

const LEGADO = 'SUNAT-LEGADO-SOAP';

function adaptador(operacion) {
  const regla = strangler.decidir(operacion);
  const usar = regla.backend === 'CLOUD'
    ? { impl: sunatCloudAdapter, backend: sunatCloudAdapter.BACKEND }
    : { impl: sunatSoapAdapter, backend: LEGADO };
  metricas.registrarBackend(usar.backend);
  return { ...usar, regla };
}

async function consultarRuc(ruc) {
  const a = adaptador('getDatosPrincipales');
  const r = await a.impl.consultarRuc(ruc);
  return { ...r, backend: a.backend, reglaStrangler: a.regla.motivo };
}

async function resumenPorUbigeo(ubigeo, tamanioMuestra) {
  const a = adaptador('getResumenPorUbigeo');
  const r = await a.impl.resumenPorUbigeo(ubigeo, tamanioMuestra);
  return { ...r, backend: a.backend, reglaStrangler: a.regla.motivo };
}

/** Estado de los dos backends (para el panel del Bus y /integracion/estado) */
async function salud() {
  const [legado, nube] = await Promise.all([sunatSoapAdapter.salud(), sunatCloudAdapter.salud()]);
  return { legado, nube };
}

module.exports = { consultarRuc, resumenPorUbigeo, salud, LEGADO, CLOUD: sunatCloudAdapter.BACKEND };
