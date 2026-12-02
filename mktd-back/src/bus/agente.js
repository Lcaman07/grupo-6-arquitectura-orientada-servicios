/**
 * Service Agent del Bus SOA (middleware de entrada/salida)
 * ----------------------------------------------------------------------------
 * Envuelve cada endpoint que es una ENTRADA al bus (análisis de zona, bus/analisis, lote, reproceso):
 *   - al entrar  : incomingMessages++, guarda la hora de inicio, Wire Tap "BUS_ENTRADA"
 *   - al salir OK: outgoingMessages++ y la latencia, Wire Tap "BUS_SALIDA"
 *   - si responde con error (codigoRespuesta "99"): el mensaje ORIGINAL va a la Dead Letter Queue
 *     (motivo VALIDACION), Wire Tap "BUS_RECHAZO". El error se responde igual al cliente.
 * No cambia la respuesta: solo la observa (patrón no intrusivo).
 */
const metricas = require('./metricas');
const auditoria = require('./auditoria');
const dlq = require('./dlq');

const agente = (operacion) => (req, res, next) => {
  const inicio = Date.now();
  metricas.incrementIncoming(operacion);
  auditoria.wireTap({ evento: 'BUS_ENTRADA', operacion, detalle: { metodo: req.method, ruta: req.originalUrl, canalCliente: req.get('X-Channel') || null } });

  const jsonOriginal = res.json.bind(res);
  res.json = (body) => {
    const tiempoMs = Date.now() - inicio;
    const error = body && body.codigoRespuesta === '99';
    if (error) {
      metricas.recordRechazado();
      auditoria.wireTap({ evento: 'BUS_RECHAZO', operacion, tiempoMs, estado: 'RECHAZADO', detalle: { mensaje: body.mensajeRespuesta } });
      //-- el mensaje original queda en la DLQ; no se espera a que termine de guardarse
      if (!req.sinDlq) {
        dlq.deadLetter({ operacion, motivo: dlq.MOTIVOS.VALIDACION, payload: req.body, error: body.mensajeRespuesta }).then((id) => {
          if (id) auditoria.wireTap({ evento: 'DLQ_GUARDADO', operacion, detalle: { idBusDlq: id } });
        });
      }
    } else {
      metricas.recordOutgoing(tiempoMs);
      const a = body && body.analisis;
      auditoria.wireTap({
        evento: 'BUS_SALIDA', operacion, tiempoMs,
        estado: a ? a.estado : 'OK',
        canal: a ? a.canal : (body && body.canal) || null,
        backend: a && a.empresarial ? a.empresarial.backend || null : null,
        detalle: a ? { idAnalisisZona: a.idAnalisisZona, ubigeo: a.zona && a.zona.ubigeo, indiceAtractivo: a.indicadores && a.indicadores.indiceAtractivo } : null,
      });
    }
    return jsonOriginal(body);
  };
  next();
};

module.exports = agente;
