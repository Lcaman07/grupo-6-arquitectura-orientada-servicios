/**
 * Controladores del Bus SOA (Cap. 4): entrada VETRO, KPIs, Dead Letter Queue, auditoría y Strangler Fig
 */
const busService = require('../services/busService');
const { MktdTXException, MktdSOAException } = require('../exceptions');
const { error } = require('../utils/respuesta');

/** Errores de validación del mensaje -> HTTP 422 (Unprocessable Entity), como pide la guía; el Service Agent lo envía a la DLQ */
const conValidacion422 = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (e) {
    if (e instanceof MktdTXException || e instanceof MktdSOAException) return res.status(422).json(error(e.msjError, e.errors || null));
    throw e;
  }
};

module.exports = {
  procesarAnalisis: conValidacion422((req) => busService.procesarAnalisis(req.body)),
  validarMensaje: async (req, res) => {
    req.sinDlq = true; //-- es una prueba de formato: no se encola
    return conValidacion422((r) => busService.validarMensaje(r.body))(req, res);
  },
  metricas: async (req, res) => res.json(await busService.obtenerMetricas()),
  reiniciarMetricas: async (req, res) => res.json(await busService.reiniciarMetricas()),
  dlqListar: async (req, res) => res.json(await busService.dlqListar(req.query)),
  dlqMostrar: async (req, res) => res.json(await busService.dlqMostrar(req.params.id)),
  dlqReprocesar: async (req, res) => {
    req.sinDlq = true; //-- un reproceso fallido no crea otro mensaje: actualiza el mismo
    res.json(await busService.dlqReprocesar(req.params.id, req.body));
  },
  dlqDescartar: async (req, res) => res.json(await busService.dlqDescartar(req.params.id, req.body)),
  auditLogs: async (req, res) => res.json(await busService.auditLogs(req.query)),
  auditTraza: async (req, res) => res.json(await busService.auditTraza(req.params.traceId)),
  stranglerObtener: async (req, res) => res.json(await busService.stranglerObtener()),
  stranglerGuardar: async (req, res) => res.json(await busService.stranglerGuardar(req.body)),
  rutas: async (req, res) => res.json(busService.rutas()),
  health: async (req, res) => {
    const h = await busService.health();
    res.status(h.status === 'DOWN' ? 503 : 200).json(h);
  },
};
