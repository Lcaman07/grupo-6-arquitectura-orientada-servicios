/**
 * Servicio EXTERNO simulado: "SUNAT Cloud API" — REST / JSON (versión moderna en la nube)
 * ----------------------------------------------------------------------------
 *   GET {SUNAT_CLOUD_URL}/salud
 *   GET {SUNAT_CLOUD_URL}/contribuyentes/{ruc}
 *   GET {SUNAT_CLOUD_URL}/zonas/{ubigeo}/resumen?muestra=15
 *
 * Representa el destino de la migración a la nube (patrón Strangler Fig): entrega los MISMOS datos
 * que el servicio SOAP legado (mocks/sunatMock.js), pero en JSON y con otros nombres de campos.
 * Errores: JSON { error: { codigo, mensaje } } con HTTP 400 / 404 (no se reintentan) o 503 (sí se reintenta).
 * Su modo de falla se simula aparte (SUNAT_CLOUD) para probar que el legado y la nube son independientes.
 */
const express = require('express');
const datos = require('./datos');
const simulacion = require('./simulacion');

const router = express.Router();
const error = (res, http, codigo, mensaje) => res.status(http).json({ error: { codigo, mensaje } });

router.use(simulacion.middleware('SUNAT_CLOUD', (res, mensaje) => error(res, 503, 'SERVICIO_NO_DISPONIBLE', mensaje)));

router.get('/salud', (req, res) =>
  res.json({ status: 'UP', servicio: 'SUNAT Cloud API - contribuyentes (simulado)', version: 'v1', modo: simulacion.obtener().SUNAT_CLOUD }));

const contribuyente = (c) => ({
  ruc: c.ruc,
  razonSocial: c.razonSocial,
  tipoContribuyente: c.tipo,
  nombreComercial: c.nombreComercial === '-' ? null : c.nombreComercial,
  estado: c.estado,
  condicionDomicilio: c.condicion,
  actividadEconomica: { ciiu: c.ciiu, descripcion: c.actividad },
  domicilio: { ubigeo: c.ubigeo, departamento: c.departamento, provincia: c.provincia, distrito: c.distrito, direccion: c.direccion },
  fechaInscripcion: c.fechaInscripcion,
});

router.get('/contribuyentes/:ruc', (req, res) => {
  const { ruc } = req.params;
  if (!/^\d{11}$/.test(ruc)) return error(res, 400, 'RUC_FORMATO', 'El RUC debe tener 11 dígitos');
  if (!datos.rucValido(ruc)) return error(res, 404, 'RUC_INEXISTENTE', `El RUC ${ruc} no es válido (dígito verificador)`);
  return res.json({ data: contribuyente(datos.datosRuc(ruc)) });
});

router.get('/zonas/:ubigeo/resumen', (req, res) => {
  const { ubigeo } = req.params;
  const tam = Math.min(50, Math.max(0, parseInt(req.query.muestra || '10', 10) || 0));
  if (!/^(\d{2}|\d{4}|\d{6})$/.test(ubigeo)) return error(res, 400, 'UBIGEO_FORMATO', 'El ubigeo debe tener 2, 4 o 6 dígitos');
  const r = datos.resumenZona(ubigeo);
  if (!r) return error(res, 404, 'UBIGEO_INEXISTENTE', `No existe el ubigeo ${ubigeo}`);
  return res.json({
    data: {
      ubigeo,
      totales: { contribuyentes: r.total, activos: r.activos, habidos: r.habidos, bajas: r.bajas },
      sectores: Object.entries(r.sectores).map(([seccion, v]) => ({ seccion, cantidad: v.cantidad, activos: v.activos })),
      muestra: datos.muestraZona(ubigeo, tam).map(contribuyente),
    },
  });
});

module.exports = router;
