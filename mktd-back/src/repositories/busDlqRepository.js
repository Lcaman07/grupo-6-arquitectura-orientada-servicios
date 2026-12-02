/**
 * Dead Letter Queue del Bus SOA (tabla bus_dlq)
 */
const { Op, fn, col } = require('sequelize');
const { BusDlq } = require('../models');

module.exports = {
  crear: (fila) => BusDlq.create(fila),

  porId: (id) => BusDlq.findByPk(id),

  listar: ({ estado, operacion, motivo, traceId, limite = 200 }) =>
    BusDlq.findAll({
      where: {
        ...(estado ? { estado } : {}),
        ...(operacion ? { operacion } : {}),
        ...(motivo ? { motivo } : {}),
        ...(traceId ? { traceId } : {}),
      },
      order: [['idBusDlq', 'DESC']],
      limit: Math.max(1, Math.min(1000, limite)),
    }),

  /** Cantidad de mensajes por estado (PENDIENTE / REPROCESADO / DESCARTADO) */
  resumen: () =>
    BusDlq.findAll({ attributes: ['estado', [fn('COUNT', col('idBusDlq')), 'cantidad']], group: ['estado'], raw: true }),

  actualizar: (fila, cambios) => fila.update(cambios),

  /** Mensajes pendientes con más de N días (limpieza) */
  antiguos: (dias) => BusDlq.count({ where: { estado: 'PENDIENTE', fechaCrea: { [Op.lt]: new Date(Date.now() - dias * 86400000) } } }),
};
