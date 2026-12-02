/**
 * KPIs del Bus SOA (Service Agent)
 * ----------------------------------------------------------------------------
 * Los 4 indicadores de la guía de laboratorio (BancaPay Bus, semana 16):
 *   1. incomingMessages     mensajes que entraron al bus
 *   2. outgoingMessages     mensajes que salieron procesados
 *   3. deadletteredMessages mensajes aislados en la Dead Letter Queue
 *   4. latencia             promedio y máximo (ms) de los mensajes procesados
 * Además: mensajes por canal del Content-Based Router y por backend del Strangler Fig.
 * Si incoming crece y outgoing se estanca, el bus se está atorando (alerta temprana).
 * Viven en memoria: se reinician al reiniciar el servidor (el histórico está en MySQL y en audit-log.jsonl).
 */
let estado;

function reiniciar() {
  estado = {
    desde: new Date(),
    incoming: 0,
    enCurso: 0,
    outgoing: 0,
    deadlettered: 0,
    latenciaTotalMs: 0,
    latenciaMaxMs: 0,
    porCanal: {},
    porBackend: {},
    porOperacion: {},
  };
  return estado;
}
reiniciar();

const sumar = (mapa, clave) => { if (clave) mapa[clave] = (mapa[clave] || 0) + 1; };

/** Entra un mensaje al bus */
function incrementIncoming(operacion) {
  estado.incoming += 1;
  estado.enCurso += 1;
  sumar(estado.porOperacion, operacion);
}

/** Sale un mensaje procesado */
function recordOutgoing(elapsedMs) {
  estado.outgoing += 1;
  estado.enCurso = Math.max(0, estado.enCurso - 1);
  const ms = Math.max(0, Number(elapsedMs) || 0);
  estado.latenciaTotalMs += ms;
  if (ms > estado.latenciaMaxMs) estado.latenciaMaxMs = ms;
}

/** El mensaje terminó sin salir (rechazado: queda en la DLQ) */
function recordRechazado() {
  estado.enCurso = Math.max(0, estado.enCurso - 1);
}

/** Un mensaje fue aislado en la DLQ */
function incrementDeadLettered() {
  estado.deadlettered += 1;
}

const registrarCanal = (canal) => sumar(estado.porCanal, canal);
const registrarBackend = (backend) => sumar(estado.porBackend, backend);

function obtener() {
  return {
    incomingMessages: estado.incoming,
    outgoingMessages: estado.outgoing,
    deadletteredMessages: estado.deadlettered,
    latenciaPromedioMs: estado.outgoing ? Math.round(estado.latenciaTotalMs / estado.outgoing) : 0,
    latenciaMaximaMs: estado.latenciaMaxMs,
    enProceso: estado.enCurso,
    tasaExito: estado.incoming ? Math.round((estado.outgoing / estado.incoming) * 1000) / 10 : null,
    porCanal: { ...estado.porCanal },
    porBackend: { ...estado.porBackend },
    porOperacion: { ...estado.porOperacion },
    desde: estado.desde,
  };
}

module.exports = { incrementIncoming, recordOutgoing, recordRechazado, incrementDeadLettered, registrarCanal, registrarBackend, obtener, reiniciar };
