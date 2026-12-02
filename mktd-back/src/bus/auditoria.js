/**
 * Wire Tap de auditoría (patrón EIP) -> logs/audit-log.jsonl
 * ----------------------------------------------------------------------------
 * Copia cada mensaje del bus a un archivo JSON Lines (un JSON por línea) SIN intervenir en el flujo:
 *   - se escribe en segundo plano (setImmediate): el usuario no espera a la auditoría
 *   - si escribir falla, solo se avisa en el log; la transacción no se cae
 *   - cada línea lleva el traceId W3C: se puede reconstruir una transacción completa
 * Formato de cada línea:
 *   {"fecha":"...","traceId":"...","spanId":"...","evento":"BUS_SALIDA","operacion":"ANALISIS_ZONA",
 *    "canal":"ESTANDAR","backend":"...","usuario":"admin","estado":"COMPLETO","tiempoMs":120,"detalle":{...}}
 */
const fs = require('fs');
const path = require('path');
const config = require('../config');
const contexto = require('../utils/contexto');
const { getLogger } = require('../utils/logger');

const LOGGER = getLogger('auditoria');
const ARCHIVO = path.join(config.logging.dir, 'audit-log.jsonl');

/** Copia no intrusiva del mensaje (no devuelve nada ni lanza errores) */
function wireTap(evento) {
  const traza = contexto.trazaActual();
  const linea = {
    fecha: new Date().toISOString(),
    traceId: evento.traceId || (traza && traza.traceId) || null,
    spanId: evento.spanId || (traza && traza.spanId) || null,
    usuario: evento.usuario || contexto.usuarioActual(),
    ...evento,
  };
  setImmediate(() => {
    fs.promises
      .mkdir(path.dirname(ARCHIVO), { recursive: true })
      .then(() => fs.promises.appendFile(ARCHIVO, `${JSON.stringify(linea)}\n`, 'utf8'))
      .catch((e) => LOGGER.error(`No se pudo escribir la auditoría: ${e.message}`));
  });
}

/**
 * Lee la auditoría (lo más reciente primero)
 * @param {{traceId?:string, evento?:string, operacion?:string, limite?:number}} filtro
 */
async function leer({ traceId, evento, operacion, limite = 100 } = {}) {
  let texto;
  try {
    texto = await fs.promises.readFile(ARCHIVO, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const max = Math.max(1, Math.min(1000, Number(limite) || 100));
  const salida = [];
  const lineas = texto.split('\n');
  for (let i = lineas.length - 1; i >= 0 && salida.length < max; i--) {
    if (!lineas[i]) continue;
    let fila;
    try { fila = JSON.parse(lineas[i]); } catch (e) { continue; }
    if (traceId && fila.traceId !== traceId) continue;
    if (evento && fila.evento !== evento) continue;
    if (operacion && fila.operacion !== operacion) continue;
    salida.push(fila);
  }
  return salida;
}

module.exports = { wireTap, leer, ARCHIVO };
