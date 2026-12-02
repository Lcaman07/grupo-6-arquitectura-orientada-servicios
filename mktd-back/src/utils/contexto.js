/**
 * Contexto por petición (equivalente a SecurityContextHolder de Spring)
 * ----------------------------------------------------------------------------
 * Guarda durante toda la petición, sin pasarlo de service en service:
 *   - el usuario del token: los hooks de auditoría (models/hooksAuditoria.js) llenan usuario_crea / usuario_modif
 *   - la traza W3C (traceId / spanId del traceparent) y el canal pedido (cabecera X-Channel):
 *     el invocador los propaga a INEI / SUNAT y el Bus SOA los usa en la auditoría y el Strangler Fig
 */
const { AsyncLocalStorage } = require('async_hooks');
const C = require('../config/constantes');
const traceContext = require('../bus/traceContext');

const storage = new AsyncLocalStorage();

/**
 * Middleware de traza: va ANTES del filtro JWT (también se trazan las peticiones rechazadas).
 * Lee traceparent (o genera uno) y lo devuelve en la respuesta con la misma cabecera.
 */
function trazaMiddleware(req, res, next) {
  const traza = traceContext.parseOrGenerate(req.get('traceparent'));
  const canal = req.get('X-Channel') ? String(req.get('X-Channel')).trim() : null;
  req.traza = traza;
  res.setHeader('traceparent', traza.traceparent);
  res.setHeader('X-Trace-Id', traza.traceId);
  storage.run({ usuario: null, traza, canal }, () => next());
}

/** Middleware: se ejecuta después de jwtFilter (req.usuario = claims.sub). Conserva la traza ya creada */
function middleware(req, res, next) {
  const previo = storage.getStore() || {};
  storage.run({ ...previo, usuario: req.usuario || null }, () => next());
}

/** Usuario en sesión o "sistema" si la petición no tiene token (login, recuperar clave) */
function usuarioActual() {
  const store = storage.getStore();
  return (store && store.usuario) || C.USUARIO_SISTEMA;
}

/** Traza W3C de la petición en curso (null fuera de una petición) */
function trazaActual() {
  const store = storage.getStore();
  return (store && store.traza) || null;
}

/** Canal pedido por el cliente con la cabecera X-Channel (ej. "cloud") */
function canalActual() {
  const store = storage.getStore();
  return (store && store.canal) || null;
}

/** Ejecuta una función como un usuario (útil en pruebas o procesos internos) */
function ejecutarComo(usuario, fn) {
  const previo = storage.getStore() || {};
  return storage.run({ ...previo, usuario }, fn);
}

module.exports = { middleware, trazaMiddleware, usuarioActual, trazaActual, canalActual, ejecutarComo };
