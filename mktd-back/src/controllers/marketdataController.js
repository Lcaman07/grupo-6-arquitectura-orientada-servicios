/**
 * Controladores REST de MarketData (capa de exposición / control)
 * Solo convierten parámetros HTTP y delegan en la capa de servicios; devuelven JSON.
 *   Servicio Territorial  : GET  /api/v1/territorial/indicadores/:ubigeo
 *   Servicio Empresarial  : GET  /api/v1/empresarial/ruc/:ruc · GET /api/v1/empresarial/zona/:ubigeo
 *   Servicio Orquestador  : POST /api/v1/analisis/zona
 *   Consultas guardadas   : /api/v1/analisis/listados · mostrar/:id · comparar · dashboard
 *   Integración           : /api/v1/integracion/bitacora · estado · simulacion · limpiarCache
 */
const territorialService = require('../services/territorialService');
const empresarialService = require('../services/empresarialService');
const orquestadorService = require('../services/orquestadorService');
const analisisService = require('../services/analisisService');
const integracionService = require('../services/integracionService');
const referenciaService = require('../services/referenciaService');
const { toInt } = require('../utils/utilitarios');

const forzar = (req) => String(req.query.forzar || '').toLowerCase() === 'true';

module.exports = {
  territorialIndicadores: async (req, res) => res.json(await territorialService.indicadores(req.params.ubigeo, forzar(req))),
  territorialComparar: async (req, res) => res.json(await territorialService.comparar(req.query.ubigeos)),

  empresarialRuc: async (req, res) => res.json(await empresarialService.ruc(req.params.ruc, forzar(req))),
  empresarialZona: async (req, res) => res.json(await empresarialService.zona(req.params.ubigeo, forzar(req))),
  empresarialValidarRuc: async (req, res) => res.json(empresarialService.validarRuc(req.params.ruc)),

  analizarZona: async (req, res) => res.json(await orquestadorService.analizarZona(req.body)),
  analisisListados: async (req, res) => res.json(await analisisService.listar(req.query)),
  analisisMostrar: async (req, res) => res.json(await analisisService.mostrar(toInt(req.params.id))),
  analisisComparar: async (req, res) => res.json(await analisisService.comparar(req.query.ids)),
  dashboard: async (req, res) => res.json(await analisisService.dashboard()),
  analisisRanking: async (req, res) => res.json(await analisisService.ranking(req.query)),
  analisisLote: async (req, res) => res.json(await analisisService.lote(req.body)),
  analisisExportar: async (req, res) => {
    const r = await analisisService.exportar(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${r.nombre}"`);
    res.setHeader('X-Total-Filas', String(r.filas));
    res.send(r.contenido);
  },

  //-- Datos de referencia (multitabla)
  referenciaUbigeo: async (req, res) => {
    const { exito } = require('../utils/respuesta');
    res.json(exito({ zona: await referenciaService.resolverUbigeo(req.params.ubigeo) }));
  },
  referenciaBuscar: async (req, res) => {
    const { exito } = require('../utils/respuesta');
    res.json(exito({ listados: await referenciaService.buscarZonas(req.query.texto, toInt(req.query.limite) || 20) }));
  },
  referenciaSectores: async (req, res) => {
    const { exito } = require('../utils/respuesta');
    res.json(exito({ listados: await referenciaService.listaSectores() }));
  },

  bitacora: async (req, res) => res.json(await integracionService.bitacora(req.query)),
  estadoIntegracion: async (req, res) => res.json(await integracionService.estado()),
  simulacion: async (req, res) => res.json(await integracionService.simular(req.body)),
  limpiarCache: async (req, res) => res.json(await integracionService.limpiarCache()),
};
