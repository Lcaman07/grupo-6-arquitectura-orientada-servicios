/**
 * Regla de estrangulamiento (patrón Strangler Fig) para migrar la SUNAT a la nube
 * ----------------------------------------------------------------------------
 * El Servicio Empresarial habla con un PUERTO (integracion/empresarialPort.js) que tiene dos adaptadores:
 *   LEGACY -> SUNAT legado  SOAP/XML   (integracion/sunatSoapAdapter.js)
 *   CLOUD  -> SUNAT Cloud   REST/JSON  (integracion/sunatCloudAdapter.js)
 * En cada llamada se decide cuál usar:
 *   1. Cabecera X-Channel: cloud   -> CLOUD   (forzar la nube, ej. pruebas)
 *      Cabecera X-Channel: legacy  -> LEGACY  (forzar el legado, ej. volver atrás)
 *   2. Si la operación ya fue migrada (parámetro STRANGLER_OPERACIONES_NUBE de la multitabla 031) -> CLOUD
 *   3. En cualquier otro caso -> LEGACY
 * Así la migración avanza operación por operación y se revierte cambiando un parámetro, sin tocar el dominio.
 */
const parametros = require('../utils/parametros');
const contexto = require('../utils/contexto');

const OPERACIONES = ['getDatosPrincipales', 'getResumenPorUbigeo'];
const PARAMETRO = 'STRANGLER_OPERACIONES_NUBE';

/** Operaciones que ya fueron migradas a la nube */
function operacionesNube() {
  return String(parametros.texto(PARAMETRO) || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => OPERACIONES.includes(s));
}

/**
 * @param {string} operacion getDatosPrincipales | getResumenPorUbigeo
 * @returns {{backend:'CLOUD'|'LEGACY', motivo:string}}
 */
function decidir(operacion) {
  const canal = String(contexto.canalActual() || '').trim().toLowerCase();
  if (canal === 'cloud') return { backend: 'CLOUD', motivo: 'Cabecera X-Channel: cloud' };
  if (canal === 'legacy') return { backend: 'LEGACY', motivo: 'Cabecera X-Channel: legacy' };
  if (operacionesNube().includes(operacion)) return { backend: 'CLOUD', motivo: `Operación ${operacion} migrada a la nube` };
  return { backend: 'LEGACY', motivo: `Operación ${operacion} aún en el legado` };
}

module.exports = { OPERACIONES, PARAMETRO, operacionesNube, decidir };
