/**
 * W3C Trace Context (cabecera traceparent) — https://www.w3.org/TR/trace-context/
 * ----------------------------------------------------------------------------
 *   traceparent: 00-<trace-id 32 hex>-<parent-id/span-id 16 hex>-<flags 2 hex>
 *   ej.          00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
 *
 * - Si la petición trae un traceparent válido se CONSERVA su trace-id (la transacción sigue siendo la misma)
 *   y se crea un span-id nuevo para este salto (MarketData es un nuevo "eslabón" de la cadena).
 * - Si no trae, o es inválido, se genera uno nuevo.
 * - Cada llamada a INEI / SUNAT envía un span hijo con el mismo trace-id: así se puede seguir una
 *   transacción de punta a punta en la bitácora y en logs/audit-log.jsonl.
 */
const crypto = require('crypto');

const VERSION = '00';
const RE = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;
const nuevoId = (bytes) => crypto.randomBytes(bytes).toString('hex');

/** Valida un traceparent; devuelve sus partes o null */
function parse(valor) {
  const m = RE.exec(String(valor || '').trim().toLowerCase());
  if (!m) return null;
  const [, version, traceId, parentId, flags] = m;
  //-- la especificación prohíbe ids de puros ceros y la versión ff
  if (version === 'ff' || /^0+$/.test(traceId) || /^0+$/.test(parentId)) return null;
  return { version, traceId, parentId, flags };
}

const formatear = (traceId, spanId, flags = '01') => `${VERSION}-${traceId}-${spanId}-${flags}`;

/**
 * Lee el traceparent entrante o genera uno nuevo.
 * @returns {{traceId:string, spanId:string, parentId:string|null, flags:string, traceparent:string, heredado:boolean}}
 */
function parseOrGenerate(entrante) {
  const p = parse(entrante);
  const traceId = p ? p.traceId : nuevoId(16);
  const spanId = nuevoId(8);
  const flags = p ? p.flags : '01';
  return { traceId, spanId, parentId: p ? p.parentId : null, flags, traceparent: formatear(traceId, spanId, flags), heredado: Boolean(p) };
}

/** Span hijo para una llamada saliente (mismo trace-id, span-id nuevo) */
function hijo(traza) {
  const spanId = nuevoId(8);
  return { traceId: traza.traceId, spanId, traceparent: formatear(traza.traceId, spanId, traza.flags || '01') };
}

module.exports = { parse, parseOrGenerate, hijo, formatear };
