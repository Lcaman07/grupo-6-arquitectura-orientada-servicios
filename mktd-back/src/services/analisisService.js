/**
 * Consultas sobre los análisis guardados (no llaman a INEI ni SUNAT):
 * historial, detalle, comparación de zonas y dashboard de la página principal.
 */
const analisisRepository = require('../repositories/analisisRepository');
const logIntegracionRepository = require('../repositories/logIntegracionRepository');
const territorialRepository = require('../repositories/territorialRepository');
const empresarialRepository = require('../repositories/empresarialRepository');
const referenciaService = require('./referenciaService');
const parametros = require('../utils/parametros');
const { MktdTXException } = require('../exceptions');
const { exito, itemBase } = require('../utils/respuesta');

const num = (v) => (v === null || v === undefined ? null : Number(v));

async function filaDto(a) {
  const mapa = await referenciaService.mapaSectores();
  const nombre = (c) => (c && mapa[c] ? mapa[c].nombre : c);
  return itemBase({
    idAnalisisZona: a.idAnalisisZona,
    fecha: a.fechaCrea,
    usuario: a.usuarioCrea,
    ubigeo: a.ubigeo,
    nivel: a.nivel,
    nombreZona: a.nombreZona,
    seccionInteres: a.seccionInteres,
    seccionInteresNombre: nombre(a.seccionInteres),
    poblacionTotal: num(a.poblacionTotal),
    densidadHabKm2: num(a.densidadHabKm2),
    tasaPobreza: num(a.tasaPobreza),
    totalEmpresas: num(a.totalEmpresas),
    empresasActivas: num(a.empresasActivas),
    empresasRubro: num(a.empresasRubro),
    empresasPorMil: num(a.empresasPorMil),
    habitantesPorEmpresa: num(a.habitantesPorEmpresa),
    sectorPredominante: a.sectorPredominante,
    sectorPredominanteNombre: nombre(a.sectorPredominante),
    indiceDemanda: num(a.indiceDemanda),
    indiceCompetencia: num(a.indiceCompetencia),
    indicePoderAdquisitivo: num(a.indicePoderAdquisitivo),
    indiceAtractivo: num(a.indiceAtractivo),
    nivelAtractivo: a.nivelAtractivo,
    estado: a.estado,
    origenTerritorial: a.origenTerritorial,
    origenEmpresarial: a.origenEmpresarial,
    tiempoTerritorialMs: a.tiempoTerritorialMs,
    tiempoEmpresarialMs: a.tiempoEmpresarialMs,
    tiempoTotalMs: a.tiempoTotalMs,
    observacion: a.observacion,
    canal: a.canal || null,
    traceId: a.traceId || null,
    sectores: a.sectores
      ? a.sectores
        .map((s) => ({
          seccionCiiu: s.seccionCiiu,
          sector: nombre(s.seccionCiiu),
          color: mapa[s.seccionCiiu] ? mapa[s.seccionCiiu].color : null,
          activas: num(s.cantidad),
          porcentaje: num(s.porcentaje),
          porMilHabitantes: num(s.porMilHabitantes),
        }))
        .sort((x, y) => y.activas - x.activas)
      : undefined,
  });
}

const texto = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());
const fecha = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);

/** GET /api/v1/analisis/listados?texto=&nivel=&estado=&nivelAtractivo=&desde=&hasta= */
async function listar(q) {
  const lista = await analisisRepository.listar({
    texto: texto(q.texto), nivel: texto(q.nivel), estado: texto(q.estado), nivelAtractivo: texto(q.nivelAtractivo),
    desde: fecha(q.desde), hasta: fecha(q.hasta),
  });
  return exito({ listados: await Promise.all(lista.map(filaDto)) });
}

/** GET /api/v1/analisis/mostrar/:id — el análisis guardado + los datos que hoy tiene la caché de esa zona */
async function mostrar(id) {
  const a = await analisisRepository.porId(id);
  if (!a) throw new MktdTXException(`No existe el análisis N° ${id}`);
  const zona = await referenciaService.resolverUbigeo(a.ubigeo);
  const [terr, resumen] = await Promise.all([
    territorialRepository.porUbigeo(a.ubigeo),
    empresarialRepository.contribuyentesDeZona(a.ubigeo, parametros.entero('MUESTRA_EMPRESAS')),
  ]);
  return exito({
    analisis: await filaDto(a),
    zona,
    territorial: terr
      ? {
        poblacionTotal: num(terr.poblacionTotal), poblacionUrbana: num(terr.poblacionUrbana), poblacionRural: num(terr.poblacionRural),
        poblacionHombres: num(terr.poblacionHombres), poblacionMujeres: num(terr.poblacionMujeres), hogares: num(terr.hogares),
        superficieKm2: num(terr.superficieKm2), densidadHabKm2: num(terr.densidadHabKm2), edadPromedio: num(terr.edadPromedio),
        tasaPobreza: num(terr.tasaPobreza), pea: num(terr.pea), anioReferencia: terr.anioReferencia, fuente: terr.fuente,
        fechaConsulta: terr.fechaConsulta,
      }
      : null,
    muestra: await Promise.all(resumen.map(async (c) => ({
      ruc: c.ruc, razonSocial: c.razonSocial, estado: c.estado, condicion: c.condicion, ciiu: c.ciiu,
      actividadEconomica: c.actividadEconomica, seccionCiiu: c.seccionCiiu, sector: await referenciaService.nombreSector(c.seccionCiiu),
      ubigeo: c.ubigeo, direccion: c.direccion,
    }))),
  });
}

/** GET /api/v1/analisis/comparar?ids=1,2,3 (2 a 4 análisis) */
async function comparar(idsTexto) {
  const ids = [...new Set(String(idsTexto || '').split(',').map((x) => parseInt(x, 10)).filter((x) => x > 0))];
  if (ids.length < 2 || ids.length > 4) throw new MktdTXException('Seleccione de 2 a 4 análisis para comparar');
  const filas = await analisisRepository.porIds(ids);
  const orden = new Map(ids.map((id, i) => [id, i]));
  filas.sort((x, y) => orden.get(x.idAnalisisZona) - orden.get(y.idAnalisisZona));
  const lista = await Promise.all(filas.map(filaDto));
  const conIndice = lista.filter((x) => x.indiceAtractivo !== null);
  const mejor = conIndice.length ? conIndice.reduce((m, x) => (x.indiceAtractivo > m.indiceAtractivo ? x : m)) : null;
  return exito({ listados: lista, recomendado: mejor ? mejor.idAnalisisZona : null });
}

/** GET /api/v1/analisis/dashboard */
async function dashboard() {
  const hace30 = new Date(Date.now() - 30 * 86400000);
  const [tot, ranking, porDia, porNivel, integracion, ultimos] = await Promise.all([
    analisisRepository.totales(),
    analisisRepository.ultimosPorUbigeo(8),
    analisisRepository.porDia(14),
    analisisRepository.porNivelAtractivo(),
    logIntegracionRepository.resumen(hace30),
    analisisRepository.listar({ limite: 8 }),
  ]);
  const analisis = Number(tot?.analisis || 0);
  return exito({
    kpi: {
      analisis,
      zonas: Number(tot?.zonas || 0),
      indicePromedio: tot?.indicePromedio !== null && tot?.indicePromedio !== undefined ? Math.round(Number(tot.indicePromedio) * 10) / 10 : null,
      tiempoPromedioMs: tot?.tiempoPromedio ? Math.round(Number(tot.tiempoPromedio)) : null,
      porcentajeCompletos: analisis ? Math.round((Number(tot.completos) / analisis) * 1000) / 10 : null,
      desdeCache: Number(tot?.desdeCache || 0),
    },
    ranking: await Promise.all(ranking.map(filaDto)),
    porDia: porDia.map((d) => ({ dia: d.dia, cantidad: Number(d.cantidad) })),
    porNivel: porNivel.map((d) => ({ nivel: d.nivelAtractivo, cantidad: Number(d.cantidad) })),
    integracion: integracion.map((s) => ({
      servicio: s.servicio,
      llamadas: Number(s.llamadas),
      exitosas: Number(s.exitosas),
      porcentajeExito: Number(s.llamadas) ? Math.round((Number(s.exitosas) / Number(s.llamadas)) * 1000) / 10 : null,
      tiempoPromedioMs: s.tiempoPromedio ? Math.round(Number(s.tiempoPromedio)) : null,
      tiempoMaximoMs: s.tiempoMaximo ? Number(s.tiempoMaximo) : null,
      recuperadas: Number(s.recuperadas || 0),
    })),
    ultimos: await Promise.all(ultimos.map(filaDto)),
  });
}

/**
 * GET /api/v1/analisis/ranking?nivel=&seccionInteres=&limite=
 * Mejores zonas según su último análisis COMPLETO (una fila por zona y rubro)
 */
async function ranking(q) {
  const limite = Math.max(1, Math.min(50, Number(q.limite) || 10));
  const seccion = texto(q.seccionInteres) ? String(q.seccionInteres).trim().toUpperCase() : null;
  const lista = await analisisRepository.listar({ nivel: texto(q.nivel), estado: 'COMPLETO' });
  const vistos = new Set();
  const unicos = lista.filter((a) => {
    if (seccion && a.seccionInteres !== seccion) return false;
    const clave = `${a.ubigeo}|${a.seccionInteres || ''}`;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return a.indiceAtractivo !== null;
  });
  unicos.sort((x, y) => Number(y.indiceAtractivo) - Number(x.indiceAtractivo));
  const filas = await Promise.all(unicos.slice(0, limite).map(filaDto));
  return exito({ listados: filas.map((f, i) => {
    const { codigoRespuesta, mensajeRespuesta, objErrorResource, ...resto } = f; //-- la fila usa itemBase: aquí no hacen falta
    return { puesto: i + 1, ...resto };
  }) });
}

const csv = (v) => {
  if (v === null || v === undefined) return '';
  const t = String(v);
  return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** GET /api/v1/analisis/exportar?(mismos filtros del historial) — CSV para Excel (separador ;) */
async function exportar(q) {
  const lista = await analisisRepository.listar({
    texto: texto(q.texto), nivel: texto(q.nivel), estado: texto(q.estado), nivelAtractivo: texto(q.nivelAtractivo),
    desde: fecha(q.desde), hasta: fecha(q.hasta),
  });
  const columnas = [
    ['idAnalisisZona', 'N°'], ['fecha', 'Fecha'], ['ubigeo', 'UBIGEO'], ['nivel', 'Nivel'], ['nombreZona', 'Zona'], ['seccionInteres', 'Rubro'],
    ['poblacionTotal', 'Población'], ['densidadHabKm2', 'Hab/km2'], ['tasaPobreza', 'Pobreza %'], ['empresasActivas', 'Empresas activas'],
    ['empresasPorMil', 'Empresas por mil hab.'], ['indiceDemanda', 'Índice demanda'], ['indiceCompetencia', 'Índice competencia'],
    ['indicePoderAdquisitivo', 'Índice poder adq.'], ['indiceAtractivo', 'Índice atractivo'], ['nivelAtractivo', 'Nivel'], ['estado', 'Estado'],
    ['origenTerritorial', 'Origen INEI'], ['origenEmpresarial', 'Origen SUNAT'], ['tiempoTotalMs', 'Tiempo (ms)'], ['usuario', 'Usuario'],
  ];
  const filas = await Promise.all(lista.map(filaDto));
  const lineas = [columnas.map((c) => c[1]).join(';')];
  filas.forEach((f) => lineas.push(columnas.map(([k]) => csv(k === 'fecha' && f.fecha ? new Date(f.fecha).toISOString().replace('T', ' ').slice(0, 19) : f[k])).join(';')));
  return { nombre: `analisis_zona_${new Date().toISOString().slice(0, 10)}.csv`, contenido: `\uFEFF${lineas.join('\r\n')}\r\n`, filas: filas.length };
}

/**
 * POST /api/v1/analisis/lote { ubigeos: [..2 a 5..], seccionInteres?, forzar? }
 * Orquesta varias zonas en paralelo (scatter-gather) y devuelve la más atractiva
 */
async function lote(request) {
  const orquestadorService = require('./orquestadorService');
  const ubigeos = Array.isArray(request.ubigeos) ? [...new Set(request.ubigeos.map((u) => String(u).trim()).filter(Boolean))] : [];
  if (ubigeos.length < 2 || ubigeos.length > 5) throw new MktdTXException('Envíe de 2 a 5 UBIGEO en "ubigeos"');
  const inicio = Date.now();
  const resultados = await Promise.all(ubigeos.map(async (u) => {
    try {
      const r = await orquestadorService.analizarZona({ ubigeo: u, seccionInteres: request.seccionInteres, forzar: request.forzar === true });
      const a = r.analisis;
      return { ubigeo: u, ok: true, idAnalisisZona: a.idAnalisisZona, nombreZona: a.zona.nombreZona, estado: a.estado, canal: a.canal, indiceAtractivo: a.indicadores.indiceAtractivo, nivelAtractivo: a.indicadores.nivelAtractivo, tiempoTotalMs: a.tiempoTotalMs };
    } catch (e) {
      return { ubigeo: u, ok: false, error: e.msjError || e.message };
    }
  }));
  const completos = resultados.filter((r) => r.ok && r.indiceAtractivo !== null).sort((x, y) => y.indiceAtractivo - x.indiceAtractivo);
  return exito({
    tiempoTotalMs: Date.now() - inicio,
    listados: resultados,
    recomendado: completos.length ? completos[0] : null,
  });
}

module.exports = { listar, mostrar, comparar, dashboard, ranking, exportar, lote };
