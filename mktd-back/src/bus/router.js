/**
 * Content-Based Router (patrón EIP) del Bus SOA
 * ----------------------------------------------------------------------------
 * Decide el CANAL de un mensaje según su CONTENIDO (como el monto >= 10 000 PEN de la guía BancaPay):
 *   - Zona agregada (DEPARTAMENTO o PROVINCIA): reúne muchos distritos y miles de contribuyentes
 *        -> canal ALTO_VOLUMEN: se pide a la SUNAT una muestra reducida de empresas (MUESTRA_ALTO_VOLUMEN)
 *           para no cargar la fuente y responder rápido.
 *   - DISTRITO -> canal ESTANDAR: muestra normal (MUESTRA_EMPRESAS).
 */
const parametros = require('../utils/parametros');
const metricas = require('./metricas');

const CANALES = {
  ALTO_VOLUMEN: 'ALTO_VOLUMEN',
  ESTANDAR: 'ESTANDAR',
};

/**
 * @param {{nivel:string, ubigeo:string}} zona
 * @param {{registrar?:boolean}} opciones registrar=false: solo calcula la ruta (la etapa Route del bus), sin sumar al KPI;
 *        el conteo lo hace el orquestador cuando el mensaje realmente se procesa
 * @returns {{canal:string, motivo:string, tamMuestra:number}}
 */
function rutear(zona, { registrar = true } = {}) {
  const agregada = zona.nivel === 'DEPARTAMENTO' || zona.nivel === 'PROVINCIA';
  const r = agregada
    ? { canal: CANALES.ALTO_VOLUMEN, motivo: `${zona.nivel}: zona agregada de alto volumen`, tamMuestra: parametros.entero('MUESTRA_ALTO_VOLUMEN') }
    : { canal: CANALES.ESTANDAR, motivo: 'DISTRITO: volumen estándar', tamMuestra: parametros.entero('MUESTRA_EMPRESAS') };
  if (registrar) metricas.registrarCanal(r.canal);
  return r;
}

module.exports = { CANALES, rutear };
