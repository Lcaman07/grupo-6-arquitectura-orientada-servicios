/**
 * ADAPTADOR SUNAT CLOUD (servicio de utilidad) — REST/JSON -> contrato interno de MarketData
 * ----------------------------------------------------------------------------
 * Segundo adaptador del puerto empresarial (Arquitectura Hexagonal, ver empresarialPort.js).
 * Devuelve EXACTAMENTE el mismo contrato que sunatSoapAdapter.js: el Servicio Empresarial
 * no se entera de si el dato vino del legado (SOAP) o de la nube (REST). Eso permite
 * migrar operación por operación con el patrón Strangler Fig sin tocar el dominio.
 */
const config = require('../config');
const { invocar, ErrorIntegracion } = require('./invocador');
const { seccionDeCiiu } = require('./sunatSoapAdapter');

const SERVICIO = 'SUNAT';
const BACKEND = 'SUNAT-CLOUD-REST';
const base = () => config.integracion.sunatCloudUrl.replace(/\/+$/, '');
const codigo = (texto) => (texto ? String(texto).trim().toUpperCase().replace(/\s+/g, '_') : null);

/** JSON de la API cloud -> contrato interno (mismos campos que normalizarContribuyente del adaptador SOAP) */
function normalizarContribuyente(c) {
  const ciiu = c.actividadEconomica && c.actividadEconomica.ciiu ? String(c.actividadEconomica.ciiu) : null;
  const dom = c.domicilio || {};
  return {
    ruc: String(c.ruc),
    razonSocial: c.razonSocial || null,
    tipoContribuyente: c.tipoContribuyente || null,
    nombreComercial: c.nombreComercial || null,
    estado: codigo(c.estado),
    condicion: codigo(c.condicionDomicilio),
    ciiu,
    actividadEconomica: (c.actividadEconomica && c.actividadEconomica.descripcion) || null,
    seccionCiiu: seccionDeCiiu(ciiu),
    ubigeo: dom.ubigeo ? String(dom.ubigeo) : null,
    departamento: dom.departamento || null,
    provincia: dom.provincia || null,
    distrito: dom.distrito || null,
    direccion: dom.direccion || null,
    fechaInscripcion: /^\d{4}-\d{2}-\d{2}$/.test(c.fechaInscripcion || '') ? c.fechaInscripcion : null,
  };
}

async function llamar(operacion, ruta, parametro) {
  const r = await invocar({
    servicio: SERVICIO,
    operacion,
    protocolo: 'REST',
    url: `${base()}${ruta}`,
    parametro,
    peticion: { method: 'GET', headers: { Accept: 'application/json' } },
    evaluar: (status, texto) => {
      if (status >= 200 && status < 300) return { ok: true };
      let msj = `HTTP ${status}`;
      try { const j = JSON.parse(texto); if (j.error) msj = `${j.error.codigo}: ${j.error.mensaje}`; } catch (e) { /* sin cuerpo JSON */ }
      const transitorio = status === 408 || status === 429 || status >= 500;
      return { ok: false, transitorio, noEncontrado: status === 400 || status === 404, mensaje: msj };
    },
  });
  let json;
  try { json = JSON.parse(r.texto); } catch (e) { throw new ErrorIntegracion(SERVICIO, 'La SUNAT Cloud respondió algo que no es JSON', { transitorio: false }); }
  if (!json || !json.data) throw new ErrorIntegracion(SERVICIO, 'Respuesta de SUNAT Cloud sin "data"', { transitorio: false });
  return { data: json.data, intentos: r.intentos, tiempoMs: r.tiempoMs };
}

/** GET /contribuyentes/{ruc} */
async function consultarRuc(ruc) {
  const r = await llamar('getDatosPrincipales', `/contribuyentes/${encodeURIComponent(ruc)}`, ruc);
  return { datos: normalizarContribuyente(r.data), intentos: r.intentos, tiempoMs: r.tiempoMs, backend: BACKEND };
}

/** GET /zonas/{ubigeo}/resumen?muestra= */
async function resumenPorUbigeo(ubigeo, tamanioMuestra) {
  const r = await llamar('getResumenPorUbigeo', `/zonas/${encodeURIComponent(ubigeo)}/resumen?muestra=${Number(tamanioMuestra) || 0}`, ubigeo);
  const d = r.data;
  return {
    datos: {
      ubigeo: String(d.ubigeo || ubigeo),
      totalEmpresas: Number(d.totales.contribuyentes) || 0,
      empresasActivas: Number(d.totales.activos) || 0,
      empresasHabidas: Number(d.totales.habidos) || 0,
      empresasBaja: Number(d.totales.bajas) || 0,
      sectores: (d.sectores || []).map((s) => ({ seccionCiiu: String(s.seccion), cantidad: Number(s.cantidad) || 0, activas: Number(s.activos) || 0 })),
      muestra: (d.muestra || []).map(normalizarContribuyente),
    },
    intentos: r.intentos,
    tiempoMs: r.tiempoMs,
    backend: BACKEND,
  };
}

async function salud() {
  const url = `${base()}/salud`;
  const inicio = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return { servicio: 'SUNAT_CLOUD', protocolo: 'REST', url: base(), disponible: res.ok, estadoHttp: res.status, tiempoMs: Date.now() - inicio };
  } catch (e) {
    return { servicio: 'SUNAT_CLOUD', protocolo: 'REST', url: base(), disponible: false, estadoHttp: null, tiempoMs: Date.now() - inicio, mensaje: e.cause?.code || e.message };
  }
}

module.exports = { consultarRuc, resumenPorUbigeo, salud, normalizarContribuyente, BACKEND };
