/**
 * Dead Letter Channel del Bus SOA
 * ----------------------------------------------------------------------------
 * Un mensaje que no se puede procesar (validación fallida, o fuente caída después de los reintentos
 * y sin dato en caché) NO se pierde ni bloquea el bus: se guarda tal como llegó en la tabla bus_dlq
 * (Zero Data Loss) para revisarlo y reprocesarlo luego desde Integración SOA > Bus SOA.
 * Guardar en la DLQ nunca debe tumbar la respuesta: si falla, solo se registra en el log.
 */
const repo = require('../repositories/busDlqRepository');
const metricas = require('./metricas');
const auditoria = require('./auditoria');
const contexto = require('../utils/contexto');
const { getLogger } = require('../utils/logger');

const LOGGER = getLogger('dlq');
const MOTIVOS = { VALIDACION: 'VALIDACION', FALLA_FUENTE: 'FALLA_FUENTE', ERROR: 'ERROR' };

/**
 * @param {{operacion:string, motivo:string, payload:any, error:string, intentos?:number}} m
 * @returns {Promise<number|null>} id del mensaje en la DLQ
 */
async function deadLetter({ operacion, motivo, payload, error, intentos = 1 }) {
  const traza = contexto.trazaActual();
  metricas.incrementDeadLettered();
  auditoria.wireTap({ evento: 'DLQ', operacion, motivo, error, detalle: { payload } });
  try {
    const fila = await repo.crear({
      traceId: traza ? traza.traceId : null,
      operacion,
      motivo,
      payload: JSON.stringify(payload === undefined ? null : payload),
      error: String(error || 'Error no especificado').slice(0, 500),
      intentos,
      estado: 'PENDIENTE',
    });
    LOGGER.warn(`Mensaje ${operacion} enviado a la DLQ (#${fila.idBusDlq}, ${motivo}): ${error}`);
    return Number(fila.idBusDlq);
  } catch (e) {
    LOGGER.error(`No se pudo guardar en la DLQ: ${e.message}`);
    return null;
  }
}

module.exports = { MOTIVOS, deadLetter };
