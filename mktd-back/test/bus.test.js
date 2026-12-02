/**
 * Pruebas unitarias del Bus SOA (no necesitan base de datos):  npm test
 * Trazabilidad W3C, KPIs, Content-Based Router, Strangler Fig y validación de RUC.
 */
process.env.LOG_LEVEL = 'error';
const test = require('node:test');
const assert = require('node:assert');
const traceContext = require('../src/bus/traceContext');
const metricas = require('../src/bus/metricas');
const router = require('../src/bus/router');
const strangler = require('../src/bus/strangler');
const contexto = require('../src/utils/contexto');

const correr = (cabeceras, fn) => new Promise((resolve, reject) => {
  const req = { get: (h) => cabeceras[h.toLowerCase()] };
  const res = { setHeader() {} };
  contexto.trazaMiddleware(req, res, () => { try { resolve(fn()); } catch (e) { reject(e); } });
});

test('traceparent W3C: hereda el traceId válido y genera un span nuevo', () => {
  const t = traceContext.parseOrGenerate('00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01');
  assert.strictEqual(t.traceId, '4bf92f3577b34da6a3ce929d0e0e4736');
  assert.strictEqual(t.heredado, true);
  assert.notStrictEqual(t.spanId, '00f067aa0ba902b7');
  assert.match(t.traceparent, /^00-4bf92f3577b34da6a3ce929d0e0e4736-[0-9a-f]{16}-01$/);
});

test('traceparent W3C: si llega inválido o de puros ceros, genera uno nuevo', () => {
  for (const malo of [undefined, 'abc', '00-00000000000000000000000000000000-00f067aa0ba902b7-01']) {
    const t = traceContext.parseOrGenerate(malo);
    assert.strictEqual(t.heredado, false);
    assert.match(t.traceId, /^[0-9a-f]{32}$/);
  }
});

test('traceparent W3C: el span hijo (llamada a INEI/SUNAT) conserva el traceId', () => {
  const padre = traceContext.parseOrGenerate();
  const h = traceContext.hijo(padre);
  assert.strictEqual(h.traceId, padre.traceId);
  assert.notStrictEqual(h.spanId, padre.spanId);
});

test('KPIs: incoming, outgoing, deadlettered y latencia', () => {
  metricas.reiniciar();
  metricas.incrementIncoming('BUS_ANALISIS');
  metricas.incrementIncoming('BUS_ANALISIS');
  metricas.incrementIncoming('ANALISIS_ZONA');
  metricas.recordOutgoing(100);
  metricas.recordOutgoing(300);
  metricas.recordRechazado();
  metricas.incrementDeadLettered();
  const m = metricas.obtener();
  assert.strictEqual(m.incomingMessages, 3);
  assert.strictEqual(m.outgoingMessages, 2);
  assert.strictEqual(m.deadletteredMessages, 1);
  assert.strictEqual(m.latenciaPromedioMs, 200);
  assert.strictEqual(m.latenciaMaximaMs, 300);
  assert.strictEqual(m.enProceso, 0);
  assert.strictEqual(m.porOperacion.BUS_ANALISIS, 2);
  assert.strictEqual(m.tasaExito, 66.7);
});

test('Content-Based Router: departamento/provincia -> ALTO_VOLUMEN, distrito -> ESTANDAR', () => {
  metricas.reiniciar();
  const dep = router.rutear({ nivel: 'DEPARTAMENTO', ubigeo: '15' });
  const prov = router.rutear({ nivel: 'PROVINCIA', ubigeo: '1501' });
  const dist = router.rutear({ nivel: 'DISTRITO', ubigeo: '150122' });
  assert.strictEqual(dep.canal, 'ALTO_VOLUMEN');
  assert.strictEqual(prov.canal, 'ALTO_VOLUMEN');
  assert.strictEqual(dist.canal, 'ESTANDAR');
  assert.strictEqual(dep.tamMuestra, 5); //-- MUESTRA_ALTO_VOLUMEN por defecto
  assert.strictEqual(metricas.obtener().porCanal.ALTO_VOLUMEN, 2);
});

test('Strangler Fig: la cabecera X-Channel manda sobre el parámetro', async () => {
  assert.strictEqual((await correr({ 'x-channel': 'cloud' }, () => strangler.decidir('getResumenPorUbigeo'))).backend, 'CLOUD');
  assert.strictEqual((await correr({ 'x-channel': 'legacy' }, () => strangler.decidir('getDatosPrincipales'))).backend, 'LEGACY');
});

test('Strangler Fig: sin cabecera usa las operaciones migradas (por defecto getDatosPrincipales)', async () => {
  assert.deepStrictEqual(strangler.operacionesNube(), ['getDatosPrincipales']);
  assert.strictEqual((await correr({}, () => strangler.decidir('getDatosPrincipales'))).backend, 'CLOUD');
  assert.strictEqual((await correr({}, () => strangler.decidir('getResumenPorUbigeo'))).backend, 'LEGACY');
});

test('Contexto: el traceId de la petición está disponible en toda la cadena asíncrona', async () => {
  const id = await correr({ traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' },
    () => new Promise((r) => setTimeout(() => r(contexto.trazaActual().traceId), 5)));
  assert.strictEqual(id, '4bf92f3577b34da6a3ce929d0e0e4736');
});

test('Validación de RUC (módulo 11)', () => {
  const { validarRuc } = require('../src/services/empresarialService');
  assert.strictEqual(validarRuc('20100047218').valido, true);
  assert.strictEqual(validarRuc('20100047219').valido, false);
  assert.strictEqual(validarRuc('123').valido, false);
});
