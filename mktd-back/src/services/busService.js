/**
 * BUS SOA de MarketData (Cap. 4 — basado en la guía de laboratorio "BancaPay Bus", semana 16)
 * ----------------------------------------------------------------------------
 * Entrada única para sistemas externos que piden un análisis de zona con FORMATOS DISTINTOS
 * (integración punto a punto evitada: cada sistema habla con el bus, no con cada servicio).
 *
 * Tubería VETRO + Modelo Canónico de Datos (CDM):
 *   V  Validate  : el mensaje trae un formato conocido y datos mínimos      (si no: HTTP 422 + Dead Letter Queue)
 *   E  Enrich    : resuelve nombres -> UBIGEO, rubro por nombre -> sección CIIU, agrega la traza W3C
 *   T  Transform : construye el MENSAJE CANÓNICO (un solo formato interno, sin importar el de origen)
 *   R  Route     : Content-Based Router (canal ESTANDAR | ALTO_VOLUMEN); la SUNAT pasa por el Strangler Fig
 *   O  Operate   : el orquestador "Análisis de zona" (INEI ∥ SUNAT -> índice -> MySQL)
 *
 * Formatos de entrada aceptados:
 *   CANONICO        { "ubigeo": "150122", "seccionInteres": "I" }
 *   LEGADO_CODIGOS  { "cod_ubigeo": "15-01-22", "cod_rubro": "I" }                         (sistema antiguo)
 *   LEGADO_NOMBRES  { "departamento": "Lima", "provincia": "Lima", "distrito": "Miraflores",
 *                     "rubro": "Restaurantes y hoteles" }                                   (hoja de cálculo / formulario)
 */
const { sequelize, Multitabla } = require('../models');
const config = require('../config');
const orquestadorService = require('./orquestadorService');
const referenciaService = require('./referenciaService');
const { validarPermiso } = require('./seguridadService');
const ineiAdapter = require('../integracion/ineiRestAdapter');
const empresarialPort = require('../integracion/empresarialPort');
const busDlqRepository = require('../repositories/busDlqRepository');
const metricas = require('../bus/metricas');
const auditoria = require('../bus/auditoria');
const strangler = require('../bus/strangler');
const router = require('../bus/router');
const contexto = require('../utils/contexto');
const parametros = require('../utils/parametros');
const { MktdTXException } = require('../exceptions');
const { exito } = require('../utils/respuesta');

const FORMATOS = { CANONICO: 'CANONICO', LEGADO_CODIGOS: 'LEGADO_CODIGOS', LEGADO_NOMBRES: 'LEGADO_NOMBRES' };
const inicioServidor = Date.now();
const vacio = (v) => v === undefined || v === null || String(v).trim() === '';

/** V — qué formato es (o error) */
function detectarFormato(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Object.keys(m).length) {
    throw new MktdTXException('Mensaje vacío o no es un objeto JSON');
  }
  if (!vacio(m.ubigeo)) return FORMATOS.CANONICO;
  if (!vacio(m.cod_ubigeo)) return FORMATOS.LEGADO_CODIGOS;
  if (!vacio(m.departamento)) return FORMATOS.LEGADO_NOMBRES;
  throw new MktdTXException('Formato no reconocido: envíe "ubigeo", "cod_ubigeo" o "departamento"');
}

/**
 * V + E + T + R: convierte cualquier formato al MENSAJE CANÓNICO y decide el canal.
 * @returns {Promise<{canonico:object, vetro:object[]}>}
 */
async function aCanonico(mensaje) {
  const inicio = Date.now();
  const vetro = [];
  const etapa = (letra, nombre, detalle) => vetro.push({ etapa: letra, nombre, detalle, ms: Date.now() - inicio });

  //-- V: Validate
  const formato = detectarFormato(mensaje);
  if (formato === FORMATOS.LEGADO_CODIGOS && !/^[\d\s.-]+$/.test(String(mensaje.cod_ubigeo))) {
    throw new MktdTXException(`cod_ubigeo inválido: "${mensaje.cod_ubigeo}" (solo números, guiones o puntos)`);
  }
  if (mensaje.forzar !== undefined && typeof mensaje.forzar !== 'boolean') throw new MktdTXException('"forzar" debe ser true o false');
  etapa('V', 'Validate', `Formato ${formato} reconocido`);

  //-- E: Enrich
  let ubigeo;
  if (formato === FORMATOS.CANONICO) ubigeo = String(mensaje.ubigeo).trim();
  else if (formato === FORMATOS.LEGADO_CODIGOS) ubigeo = String(mensaje.cod_ubigeo).replace(/\D/g, '');
  else ubigeo = await referenciaService.ubigeoPorNombres(mensaje);
  const zona = await referenciaService.resolverUbigeo(ubigeo);
  const rubroEntrada = formato === FORMATOS.CANONICO ? mensaje.seccionInteres : formato === FORMATOS.LEGADO_CODIGOS ? mensaje.cod_rubro : mensaje.rubro;
  const seccionInteres = await referenciaService.sectorPorCodigoONombre(rubroEntrada);
  const traza = contexto.trazaActual();
  etapa('E', 'Enrich', `UBIGEO ${zona.ubigeo} (${zona.nivel} ${zona.nombreZona})${seccionInteres ? ` · rubro ${seccionInteres}` : ''} · traceId ${traza ? traza.traceId : '-'}`);

  //-- T: Transform -> Modelo Canónico de Datos
  const canonico = {
    traceId: traza ? traza.traceId : null,
    spanId: traza ? traza.spanId : null,
    formatoOrigen: formato,
    ubigeo: zona.ubigeo,
    nivel: zona.nivel,
    nombreZona: zona.nombreZona,
    seccionInteres,
    forzar: mensaje.forzar === true,
    canalCliente: contexto.canalActual(),
    recibidoEn: new Date().toISOString(),
  };
  etapa('T', 'Transform', 'Mensaje canónico (CDM) construido');

  //-- R: Route (Content-Based Router). El backend SUNAT lo decide el Strangler Fig dentro del puerto empresarial
  const ruta = router.rutear(zona, { registrar: false });
  canonico.canal = ruta.canal;
  canonico.backendSunat = {
    getResumenPorUbigeo: strangler.decidir('getResumenPorUbigeo'),
    getDatosPrincipales: strangler.decidir('getDatosPrincipales'),
  };
  etapa('R', 'Route', `Canal ${ruta.canal} (${ruta.motivo}) · SUNAT resumen -> ${canonico.backendSunat.getResumenPorUbigeo.backend}`);
  return { canonico, vetro, inicio };
}

/** POST /api/v1/bus/analisis — entrada VETRO completa (V-E-T-R-O) */
async function procesarAnalisis(mensaje) {
  const { canonico, vetro, inicio } = await aCanonico(mensaje);
  auditoria.wireTap({ evento: 'BUS_CANONICO', operacion: 'BUS_ANALISIS', canal: canonico.canal, detalle: canonico });

  //-- O: Operate (orquestador)
  const r = await orquestadorService.analizarZona({ ubigeo: canonico.ubigeo, seccionInteres: canonico.seccionInteres, forzar: canonico.forzar });
  const a = r.analisis;
  vetro.push({ etapa: 'O', nombre: 'Operate', detalle: `Orquestador: análisis N° ${a.idAnalisisZona} ${a.estado}${a.indicadores.indiceAtractivo !== null ? ` · índice ${a.indicadores.indiceAtractivo}` : ''}`, ms: Date.now() - inicio });
  return exito({ traceId: canonico.traceId, canal: canonico.canal, mensajeCanonico: canonico, vetro, analisis: a });
}

/** POST /api/v1/bus/validar — solo V-E-T-R (no ejecuta: sirve para probar el formato de un sistema) */
async function validarMensaje(mensaje) {
  const { canonico, vetro } = await aCanonico(mensaje);
  return exito({ traceId: canonico.traceId, canal: canonico.canal, mensajeCanonico: canonico, vetro });
}

//-- ===================== KPIs =====================
async function obtenerMetricas() {
  const dlq = await busDlqRepository.resumen();
  const porEstado = { PENDIENTE: 0, REPROCESADO: 0, DESCARTADO: 0 };
  dlq.forEach((d) => { porEstado[d.estado] = Number(d.cantidad); });
  return exito({ metricas: metricas.obtener(), dlq: porEstado, strangler: { operacionesNube: strangler.operacionesNube() } });
}

async function reiniciarMetricas() {
  await validarPermiso('BUS_ADMINISTRAR', 'administrar el Bus SOA');
  metricas.reiniciar();
  return exito({ metricas: metricas.obtener(), mensajeRespuesta: 'KPIs del bus reiniciados' });
}

//-- ===================== Dead Letter Queue =====================
const dlqDto = (f) => {
  let payload = f.payload;
  try { payload = JSON.parse(f.payload); } catch (e) { /* se deja como texto */ }
  return {
    idBusDlq: Number(f.idBusDlq), fecha: f.fechaCrea, usuario: f.usuarioCrea, traceId: f.traceId, operacion: f.operacion, motivo: f.motivo,
    payload, error: f.error, intentos: f.intentos, estado: f.estado, resultado: f.resultado, fechaReproceso: f.fechaReproceso,
  };
};

async function dlqListar(q) {
  const filas = await busDlqRepository.listar({
    estado: vacio(q.estado) ? null : String(q.estado).toUpperCase(),
    operacion: vacio(q.operacion) ? null : String(q.operacion).toUpperCase(),
    motivo: vacio(q.motivo) ? null : String(q.motivo).toUpperCase(),
    traceId: vacio(q.traceId) ? null : String(q.traceId).toLowerCase(),
  });
  return exito({ listados: filas.map(dlqDto) });
}

async function dlqFila(id) {
  const fila = await busDlqRepository.porId(Number(id));
  if (!fila) throw new MktdTXException(`No existe el mensaje N° ${id} en la DLQ`);
  return fila;
}

async function dlqMostrar(id) {
  return exito({ mensaje: dlqDto(await dlqFila(id)) });
}

/**
 * POST /api/v1/bus/dlq/reprocesar/:id  { payload? }  — vuelve a procesar el mensaje (opcionalmente corregido)
 * Si termina COMPLETO queda REPROCESADO; si no, sigue PENDIENTE con el nuevo error.
 */
async function dlqReprocesar(id, cuerpo = {}) {
  await validarPermiso('BUS_ADMINISTRAR', 'reprocesar mensajes de la DLQ');
  const fila = await dlqFila(id);
  if (fila.estado !== 'PENDIENTE') throw new MktdTXException(`El mensaje N° ${id} ya está ${fila.estado}`);
  let payload = cuerpo && cuerpo.payload !== undefined ? cuerpo.payload : JSON.parse(fila.payload);
  if (payload && payload.rama) { const { rama, ...resto } = payload; payload = resto; } //-- se reprocesa el análisis completo

  let resultado;
  let ok = false;
  try {
    const r = fila.operacion === 'BUS_ANALISIS'
      ? await procesarAnalisis(payload)
      : await orquestadorService.analizarZona(payload, { sinDlq: true });
    const a = r.analisis;
    ok = a.estado === 'COMPLETO';
    resultado = `Análisis N° ${a.idAnalisisZona} ${a.estado}${ok ? '' : `: ${a.avisos.join(' | ')}`}`;
  } catch (e) {
    resultado = e.msjError || e.message;
  }
  await busDlqRepository.actualizar(fila, {
    estado: ok ? 'REPROCESADO' : 'PENDIENTE',
    intentos: fila.intentos + 1,
    resultado: String(resultado).slice(0, 500),
    fechaReproceso: new Date(),
    payload: JSON.stringify(payload),
  });
  auditoria.wireTap({ evento: ok ? 'DLQ_REPROCESADO' : 'DLQ_REPROCESO_FALLIDO', operacion: fila.operacion, detalle: { idBusDlq: Number(fila.idBusDlq), resultado } });
  return exito({ mensaje: dlqDto(await dlqFila(id)), mensajeRespuesta: ok ? `Mensaje N° ${id} reprocesado: ${resultado}` : `El mensaje N° ${id} sigue pendiente: ${resultado}` });
}

async function dlqDescartar(id, cuerpo = {}) {
  await validarPermiso('BUS_ADMINISTRAR', 'descartar mensajes de la DLQ');
  const fila = await dlqFila(id);
  if (fila.estado !== 'PENDIENTE') throw new MktdTXException(`El mensaje N° ${id} ya está ${fila.estado}`);
  const motivo = vacio(cuerpo.motivo) ? 'Descartado por el administrador' : String(cuerpo.motivo).slice(0, 400);
  await busDlqRepository.actualizar(fila, { estado: 'DESCARTADO', resultado: motivo, fechaReproceso: new Date() });
  auditoria.wireTap({ evento: 'DLQ_DESCARTADO', operacion: fila.operacion, detalle: { idBusDlq: Number(fila.idBusDlq), motivo } });
  return exito({ mensaje: dlqDto(await dlqFila(id)) });
}

//-- ===================== Auditoría (Wire Tap) =====================
async function auditLogs(q) {
  const lista = await auditoria.leer({
    traceId: vacio(q.traceId) ? null : String(q.traceId).toLowerCase(),
    evento: vacio(q.evento) ? null : String(q.evento).toUpperCase(),
    operacion: vacio(q.operacion) ? null : String(q.operacion).toUpperCase(),
    limite: Number(q.limite) || 100,
  });
  return exito({ archivo: 'logs/audit-log.jsonl', listados: lista });
}

/** Toda la historia de una transacción: auditoría + llamadas a INEI/SUNAT + análisis + DLQ con ese traceId */
async function auditTraza(traceId) {
  const t = String(traceId || '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(t)) throw new MktdTXException('traceId inválido (32 caracteres hexadecimales)');
  const { LogIntegracion, AnalisisZona } = require('../models');
  const [eventos, llamadas, analisis, dlq] = await Promise.all([
    auditoria.leer({ traceId: t, limite: 500 }),
    LogIntegracion.findAll({ where: { traceId: t }, order: [['idLogIntegracion', 'ASC']] }),
    AnalisisZona.findAll({ where: { traceId: t }, order: [['idAnalisisZona', 'ASC']] }),
    busDlqRepository.listar({ traceId: t }),
  ]);
  return exito({
    traceId: t,
    eventos: eventos.reverse(),
    llamadasExternas: llamadas.map((l) => ({ fecha: l.fechaCrea, servicio: l.servicio, operacion: l.operacion, protocolo: l.protocolo, parametro: l.parametro, estadoHttp: l.estadoHttp, intentos: l.intentos, exito: Boolean(l.exito), tiempoMs: l.tiempoMs, mensaje: l.mensaje })),
    analisis: analisis.map((a) => ({ idAnalisisZona: a.idAnalisisZona, ubigeo: a.ubigeo, nombreZona: a.nombreZona, estado: a.estado, canal: a.canal, indiceAtractivo: a.indiceAtractivo === null ? null : Number(a.indiceAtractivo) })),
    dlq: dlq.map(dlqDto),
  });
}

//-- ===================== Strangler Fig =====================
async function stranglerObtener() {
  const salud = await empresarialPort.salud();
  return exito({
    operaciones: strangler.OPERACIONES.map((op) => ({ operacion: op, migradaANube: strangler.operacionesNube().includes(op), backendActual: strangler.decidir(op).backend })),
    operacionesNube: strangler.operacionesNube(),
    reglas: [
      'Cabecera X-Channel: cloud -> SUNAT Cloud (REST/JSON)',
      'Cabecera X-Channel: legacy -> SUNAT legado (SOAP/XML)',
      `Operación migrada (parámetro ${strangler.PARAMETRO}) -> SUNAT Cloud`,
      'Cualquier otro caso -> SUNAT legado',
    ],
    backends: salud,
  });
}

/** POST /api/v1/bus/strangler { operacionesNube: ['getDatosPrincipales', ...] } */
async function stranglerGuardar(cuerpo) {
  await validarPermiso('BUS_ADMINISTRAR', 'cambiar la regla del Strangler Fig');
  const lista = Array.isArray(cuerpo.operacionesNube) ? cuerpo.operacionesNube.map(String) : null;
  if (!lista) throw new MktdTXException('Envíe "operacionesNube" como lista (puede ir vacía)');
  const invalidas = lista.filter((o) => !strangler.OPERACIONES.includes(o));
  if (invalidas.length) throw new MktdTXException(`Operaciones desconocidas: ${invalidas.join(', ')} (válidas: ${strangler.OPERACIONES.join(', ')})`);
  const valor = [...new Set(lista)].join(',');
  const fila = await Multitabla.findOne({ where: { codigoTabla: parametros.TABLA_PARAMETROS, codigo: strangler.PARAMETRO } });
  if (fila) await fila.update({ valor, flkactivo: true });
  else {
    await Multitabla.create({
      codigoTabla: parametros.TABLA_PARAMETROS, nombreTabla: 'Parametro General', codigo: strangler.PARAMETRO, orden: 15, valor,
      valorAux2: 'Operaciones de la SUNAT ya migradas a la nube (Strangler Fig), separadas por coma', estadoTabla: '4', flkactivo: true,
    });
  }
  await parametros.cargar();
  auditoria.wireTap({ evento: 'STRANGLER_CAMBIO', operacion: 'STRANGLER', detalle: { operacionesNube: strangler.operacionesNube() } });
  return stranglerObtener();
}

//-- ===================== Salud y catálogo de rutas =====================
async function health() {
  let db = 'UP';
  try { await Promise.race([sequelize.authenticate(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))]); } catch (e) { db = 'DOWN'; }
  const [inei, sunat] = await Promise.all([ineiAdapter.salud(), empresarialPort.salud()]);
  const fuentes = { inei: inei.disponible ? 'UP' : 'DOWN', sunatLegado: sunat.legado.disponible ? 'UP' : 'DOWN', sunatCloud: sunat.nube.disponible ? 'UP' : 'DOWN' };
  const status = db === 'DOWN' ? 'DOWN' : Object.values(fuentes).every((v) => v === 'UP') ? 'UP' : 'DEGRADED';
  return {
    status,
    servicio: 'marketdata-api',
    version: require('../../package.json').version,
    perfil: config.app ? config.app.perfil : undefined,
    uptimeSeg: Math.round((Date.now() - inicioServidor) / 1000),
    componentes: { baseDatos: db, ...fuentes },
    traceId: contexto.trazaActual() ? contexto.trazaActual().traceId : null,
  };
}

function rutas() {
  return exito({
    entradas: [
      { ruta: 'POST /api/v1/bus/analisis', descripcion: 'Entrada VETRO: acepta formatos CANONICO, LEGADO_CODIGOS y LEGADO_NOMBRES' },
      { ruta: 'POST /api/v1/analisis/zona', descripcion: 'Entrada del dashboard (formato canónico)' },
      { ruta: 'POST /api/v1/analisis/lote', descripcion: 'Varias zonas en paralelo (scatter-gather)' },
    ],
    tuberia: ['V Validate', 'E Enrich', 'T Transform (CDM)', 'R Route (Content-Based Router + Strangler Fig)', 'O Operate (orquestador)'],
    canales: Object.values(router.CANALES),
    reglaCanal: 'DEPARTAMENTO o PROVINCIA -> ALTO_VOLUMEN (muestra reducida); DISTRITO -> ESTANDAR',
    backendsSunat: [empresarialPort.LEGADO, empresarialPort.CLOUD],
    operacionesNube: strangler.operacionesNube(),
    deadLetter: 'Validación fallida o fuente caída sin caché -> bus_dlq (reprocesable)',
    auditoria: 'Wire Tap -> logs/audit-log.jsonl (traceId W3C en cada línea)',
    kpis: ['incomingMessages', 'outgoingMessages', 'deadletteredMessages', 'latenciaPromedioMs'],
  });
}

module.exports = {
  FORMATOS, procesarAnalisis, validarMensaje, obtenerMetricas, reiniciarMetricas,
  dlqListar, dlqMostrar, dlqReprocesar, dlqDescartar, auditLogs, auditTraza, stranglerObtener, stranglerGuardar, health, rutas,
};
