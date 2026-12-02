-- =====================================================================
-- MIGRACIÓN 001 - BUS SOA (Cap. 4)
-- Para una base que YA existe (instalada antes del Bus). Una base nueva no la necesita:
-- marketdata_db.sql ya trae todo esto. Se puede ejecutar más de una vez.
--   mysql -u root -p marketdata_db < db/migraciones/001_bus_soa.sql
-- =====================================================================
SET NAMES utf8mb4;

-- 1. Trazabilidad distribuida (W3C traceparent) y canal del Content-Based Router
--    MySQL 8 no tiene "ADD COLUMN IF NOT EXISTS": cada cambio se arma solo si falta (sirve también en MariaDB)
SET @s = (SELECT IF(COUNT(*)=0, 'ALTER TABLE log_integracion ADD COLUMN trace_id varchar(32) DEFAULT NULL COMMENT ''W3C traceparent'' AFTER mensaje', 'SELECT 1')
            FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'log_integracion' AND column_name = 'trace_id');
PREPARE p FROM @s; EXECUTE p; DEALLOCATE PREPARE p;
SET @s = (SELECT IF(COUNT(*)=0, 'ALTER TABLE analisis_zona ADD COLUMN trace_id varchar(32) DEFAULT NULL COMMENT ''W3C traceparent'' AFTER observacion', 'SELECT 1')
            FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'analisis_zona' AND column_name = 'trace_id');
PREPARE p FROM @s; EXECUTE p; DEALLOCATE PREPARE p;
SET @s = (SELECT IF(COUNT(*)=0, 'ALTER TABLE analisis_zona ADD COLUMN canal varchar(20) DEFAULT NULL COMMENT ''ESTANDAR | ALTO_VOLUMEN'' AFTER trace_id', 'SELECT 1')
            FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'analisis_zona' AND column_name = 'canal');
PREPARE p FROM @s; EXECUTE p; DEALLOCATE PREPARE p;

SET @s = (SELECT IF(COUNT(*)=0, 'CREATE INDEX idx_log_trace ON log_integracion (trace_id)', 'SELECT 1')
            FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'log_integracion' AND index_name = 'idx_log_trace');
PREPARE p FROM @s; EXECUTE p; DEALLOCATE PREPARE p;
SET @s = (SELECT IF(COUNT(*)=0, 'CREATE INDEX idx_analisis_trace ON analisis_zona (trace_id)', 'SELECT 1')
            FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'analisis_zona' AND index_name = 'idx_analisis_trace');
PREPARE p FROM @s; EXECUTE p; DEALLOCATE PREPARE p;

-- 2. Dead Letter Queue
CREATE TABLE IF NOT EXISTS `bus_dlq` (
  `idBusDlq` bigint NOT NULL AUTO_INCREMENT,
  `trace_id` varchar(32) DEFAULT NULL,
  `operacion` varchar(40) NOT NULL COMMENT 'ANALISIS_ZONA | BUS_ANALISIS | ANALISIS_LOTE',
  `motivo` varchar(20) NOT NULL COMMENT 'VALIDACION | FALLA_FUENTE | ERROR',
  `payload` text NOT NULL COMMENT 'mensaje original (JSON)',
  `error` varchar(500) NOT NULL,
  `intentos` int NOT NULL DEFAULT 1,
  `estado` varchar(12) NOT NULL DEFAULT 'PENDIENTE' COMMENT 'PENDIENTE | REPROCESADO | DESCARTADO',
  `resultado` varchar(500) DEFAULT NULL,
  `fecha_reproceso` timestamp NULL DEFAULT NULL,
  `usuario_crea` varchar(50) NOT NULL,
  `fecha_crea` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `usuario_modif` varchar(50) DEFAULT NULL,
  `fecha_modif` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`idBusDlq`),
  KEY `idx_dlq_estado` (`estado`, `fecha_crea`),
  KEY `idx_dlq_trace` (`trace_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- 3. Parámetros (multitabla 031)
INSERT INTO multitabla (codigo_tabla,nombre_tabla,codigo,orden,valor,valor_aux,valor_aux2,codigo_padre,estado_tabla,flkactivo,usuario_crea)
SELECT '031','Parametro General','MUESTRA_ALTO_VOLUMEN',14,'5',NULL,'Bus SOA: empresas de ejemplo que se piden a la SUNAT en el canal ALTO_VOLUMEN (departamento / provincia)',NULL,'4',1,'admin' FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM multitabla WHERE codigo_tabla='031' AND codigo='MUESTRA_ALTO_VOLUMEN');
INSERT INTO multitabla (codigo_tabla,nombre_tabla,codigo,orden,valor,valor_aux,valor_aux2,codigo_padre,estado_tabla,flkactivo,usuario_crea)
SELECT '031','Parametro General','STRANGLER_OPERACIONES_NUBE',15,'getDatosPrincipales',NULL,'Strangler Fig: operaciones de la SUNAT ya migradas a la nube (separadas por coma: getDatosPrincipales, getResumenPorUbigeo)',NULL,'4',1,'admin' FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM multitabla WHERE codigo_tabla='031' AND codigo='STRANGLER_OPERACIONES_NUBE');

-- 4. Accesos: pantalla "Bus SOA" (menú Integración SOA) y acción BUS_ADMINISTRAR
INSERT INTO acceso (idMenu, nombre, path, tipo, orden, flkactivo, usuario_crea)
SELECT 3, 'Bus SOA', '/pages/marketdata/bus-soa.html', 'P', 2, 1, 'admin' FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM acceso WHERE path = '/pages/marketdata/bus-soa.html');
INSERT INTO acceso (idMenu, nombre, path, tipo, orden, flkactivo, usuario_crea)
SELECT 3, 'Administrar el Bus SOA (reprocesar DLQ, Strangler)', 'BUS_ADMINISTRAR', 'A', 52, 1, 'admin' FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM acceso WHERE path = 'BUS_ADMINISTRAR');

-- ADMINISTRADOR (rol 1): pantalla + acción.  ANALISTA (rol 2): solo ver la pantalla
INSERT INTO acceso_rol (idAcceso, idRol, usuario_crea)
SELECT a.idAcceso, 1, 'admin' FROM acceso a
 WHERE a.path IN ('/pages/marketdata/bus-soa.html', 'BUS_ADMINISTRAR')
   AND NOT EXISTS (SELECT 1 FROM acceso_rol ar WHERE ar.idAcceso = a.idAcceso AND ar.idRol = 1);
INSERT INTO acceso_rol (idAcceso, idRol, usuario_crea)
SELECT a.idAcceso, 2, 'admin' FROM acceso a
 WHERE a.path = '/pages/marketdata/bus-soa.html'
   AND NOT EXISTS (SELECT 1 FROM acceso_rol ar WHERE ar.idAcceso = a.idAcceso AND ar.idRol = 2);
