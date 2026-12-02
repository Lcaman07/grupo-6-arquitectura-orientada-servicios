const { DataTypes } = require('sequelize');
const { camposAuditoria } = require('./auditoria');

//-- Dead Letter Queue del Bus SOA: mensajes que no se pudieron procesar (se guardan tal como llegaron)
module.exports = (sequelize) =>
  sequelize.define(
    'BusDlq',
    {
      idBusDlq: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true, field: 'idBusDlq' },
      traceId: { type: DataTypes.STRING(32), field: 'trace_id' },
      operacion: { type: DataTypes.STRING(40), allowNull: false }, //-- ANALISIS_ZONA, BUS_ANALISIS...
      motivo: { type: DataTypes.STRING(20), allowNull: false }, //-- VALIDACION | FALLA_FUENTE | ERROR
      payload: { type: DataTypes.TEXT, allowNull: false }, //-- mensaje ORIGINAL (JSON)
      error: { type: DataTypes.STRING(500), allowNull: false },
      intentos: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      estado: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'PENDIENTE' }, //-- PENDIENTE | REPROCESADO | DESCARTADO
      resultado: { type: DataTypes.STRING(500) },
      fechaReproceso: { type: DataTypes.DATE, field: 'fecha_reproceso' },
      ...camposAuditoria(),
    },
    { tableName: 'bus_dlq' }
  );
