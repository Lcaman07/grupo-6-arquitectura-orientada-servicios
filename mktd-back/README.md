# MarketData API (back)

Plataforma de análisis territorial y empresarial del Perú — **MarketData Perú S.A.C.** (empresa ficticia, proyecto académico).
Backend en **Node.js + Express + Sequelize + MySQL**, con Arquitectura Orientada a Servicios (SOA) y patrón **Controller-Service-Model**.

## Arquitectura (Capítulo 2)

| Capa | Archivos | Función |
|---|---|---|
| Exposición / control | `src/routes/index.js`, `src/controllers/marketdataController.js` | Reciben HTTP y devuelven REST/JSON |
| Orquestación | `src/services/orquestadorService.js` | "Análisis de zona": invoca Territorial y Empresarial **en paralelo**, consolida, calcula el índice y guarda |
| Entidad | `src/services/territorialService.js`, `src/services/empresarialService.js` | Información del INEI y de la SUNAT, con caché en MySQL |
| Utilidad / mediación | `src/integracion/invocador.js`, `ineiRestAdapter.js`, `sunatSoapAdapter.js` | Aíslan protocolos (REST/JSON y SOAP/XML), timeout, reintentos con espera progresiva y bitácora |
| Persistencia | `src/models/*`, `src/repositories/*` | MySQL: caché, histórico de análisis, bitácora y DLQ |
| Bus SOA (Cap. 4) | `src/bus/*`, `src/services/busService.js`, `src/controllers/busController.js` | Entrada VETRO, modelo canónico, Content-Based Router, Dead Letter Queue, KPIs, Wire Tap, trazas W3C |
| Puerto empresarial | `src/integracion/empresarialPort.js`, `sunatCloudAdapter.js`, `src/bus/strangler.js` | Strangler Fig: SUNAT legado (SOAP) o SUNAT Cloud (REST) por operación |

Servicios externos: como el proyecto es académico (Cap. 1, limitaciones), el back trae **servicios simulados** que se consumen por HTTP igual que uno real:

- INEI (REST/JSON): `GET /marketdata-api/mock/inei/api/v1/ubigeo/{ubigeo}/indicadores` — población por departamento = Censo 2017; reparto distrital simulado.
- SUNAT (SOAP/XML): `POST /marketdata-api/mock/sunat/ws/ConsultaRuc` (WSDL en `?wsdl`) — operaciones `getDatosPrincipales` y `getResumenPorUbigeo`; datos simulados y determinísticos.
- SUNAT Cloud (REST/JSON, destino de la migración): `GET /marketdata-api/mock/sunat-cloud/api/v1/contribuyentes/{ruc}` y `/zonas/{ubigeo}/resumen`.

Para usar otra fuente basta con cambiar `INEI_URL` / `SUNAT_URL` / `SUNAT_CLOUD_URL` en el `.env` (el adaptador normaliza el contrato). `MOCKS_HABILITADOS=false` apaga los simulados.

## Cómo levantarlo

1. Base de datos: ejecuta `db/marketdata_db.sql` completo en MySQL 8 (DBeaver: Alt + X). **Borra y vuelve a crear `marketdata_db`.** Si ya tenías la base, en lugar de eso ejecuta la migración `db/migraciones/001_bus_soa.sql` (no borra datos).
2. `npm install`
3. Revisa el `.env` (BD, `JWT_SECRET`, puerto).
4. `npm run dev` → `http://localhost:8081/marketdata-api` (salud: `/actuator/health`).
5. Front: abre `mktd-front/pages/seguridad/login.html` con Live Server. `mktd-front/dist/js/config.json` apunta a `http://localhost:8081/marketdata-api`.

Usuarios: `admin` (se conserva tu usuario y contraseña) y `analista` / `Analista2026` (rol ANALISTA DE MERCADO).

Pruebas unitarias (sin BD): `npm test` (29 pruebas).

Docker (solo back + MySQL): `cp env.docker.example .env.docker`, completa las claves y `docker compose up -d --build` (la BD se crea sola con `db/docker/01_marketdata_db.sql`).

**Despliegue en la nube (VPS):** usa la carpeta `../despliegue` (nginx + back + MySQL) y su guía `GUIA_DESPLIEGUE.md`.

## Documentación de la API (Swagger) y colección de Postman

- **Swagger UI:** con el back levantado abre `http://localhost:8081/marketdata-api/swagger-ui`. Están documentados los **86 servicios** (seguridad, maestros, INEI, SUNAT, orquestador, integración, Bus SOA y los servicios simulados).
  1. Ejecuta *Autenticación › Iniciar sesión* (Try it out) con tu usuario.
  2. Copia `jwtToken`, presiona **Authorize** y pégalo (sin la palabra Bearer).
  3. Ya puedes probar cualquier servicio desde el navegador.
- **JSON OpenAPI 3:** `http://localhost:8081/marketdata-api/api-docs.json` (se puede importar en Postman o Insomnia).
- La especificación está en `src/docs/openapi.js`: si agregas una ruta en `src/routes/index.js`, agrégala también ahí. `SWAGGER_HABILITADO=false` en el `.env` la apaga (por ejemplo, en producción).
- **Postman:** importa `docs/postman/MarketData_Peru.postman_collection.json` (Import › File). En la colección › **Variables** completa `clave` (y `baseUrl` si cambia el puerto). El token se obtiene y renueva solo.
  - *Run collection* ejecuta todo con sus pruebas; desmarca la carpeta **Z · Acciones manuales** (suben archivos o envían correos).
  - Las carpetas 07 a 11 crean un usuario, rol, menú, acceso y país de prueba (con la palabra POSTMAN) y al final los dejan inactivos. La carpeta 06 limpia la caché, simula fallas y deja INEI y SUNAT en NORMAL. Las carpetas 16 a 20 prueban los servicios nuevos y el Bus SOA (casos de la guía S16).
  - Por consola: `npx newman run docs/postman/MarketData_Peru.postman_collection.json --env-var clave=TU_CLAVE` (119 peticiones, 322 aserciones).

## Endpoints de MarketData (todos con token, bajo `/marketdata-api`)

| Método | URL | Servicio |
|---|---|---|
| POST | `/api/v1/analisis/zona` `{ ubigeo, seccionInteres?, forzar? }` | Orquestador "Análisis de zona" |
| GET | `/api/v1/territorial/indicadores/{ubigeo}` | Territorial (INEI) |
| GET | `/api/v1/empresarial/ruc/{ruc}` · `/api/v1/empresarial/zona/{ubigeo}` | Empresarial (SUNAT) |
| GET | `/api/v1/analisis/listados` · `/mostrar/{id}` · `/comparar?ids=1,2` · `/dashboard` | Análisis guardados (sin llamar a INEI/SUNAT) |
| GET | `/api/v1/integracion/bitacora` · `/estado` | Bitácora y estado de las fuentes |
| POST | `/api/v1/integracion/simulacion` `{ servicio, modo }` · `/limpiarCache` | Pruebas de falla (NORMAL, LENTO, INTERMITENTE, CAIDO) |

| POST | `/api/v1/analisis/lote` · GET `/analisis/ranking` · `/analisis/exportar` (CSV) | Lote en paralelo, ranking y exportación |
| GET | `/api/v1/referencia/ubigeo/{ubigeo}` · `/buscar?texto=` · `/sectores` · `/empresarial/ruc/validar/{ruc}` · `/territorial/comparar?ubigeos=` | Referencia y utilidades |

`forzar=true` (no usar caché) requiere el permiso `ANALISIS_FORZAR`.

## Bus SOA (Capítulo 4)

| Método | URL | Qué hace |
|---|---|---|
| POST | `/api/v1/bus/analisis` | Entrada VETRO. Acepta `{ubigeo, seccionInteres}`, `{cod_ubigeo:"15-01-22", cod_rubro}` o `{departamento, provincia, distrito, rubro}`. Mensaje inválido → **HTTP 422** + DLQ. Cabeceras opcionales `traceparent` y `X-Channel: cloud\|legacy` |
| POST | `/api/v1/bus/validar` | V-E-T-R sin procesar |
| GET / POST | `/api/v1/bus/metrics` · `/bus/metrics/reiniciar` | KPIs: incoming, outgoing, deadlettered, latencia |
| GET / POST | `/api/v1/bus/dlq` · `/bus/dlq/{id}` · `/bus/dlq/reprocesar/{id}` · `/bus/dlq/descartar/{id}` | Dead Letter Queue |
| GET | `/api/v1/audit/logs` · `/audit/traza/{traceId}` | Wire Tap (`logs/audit-log.jsonl`) y recorrido de un mensaje |
| GET / POST | `/api/v1/bus/strangler` | Operaciones de la SUNAT atendidas por SUNAT Cloud (parámetro `STRANGLER_OPERACIONES_NUBE`) |
| GET | `/api/v1/health` (público) | UP / DEGRADED / DOWN de MySQL, INEI, SUNAT legado y SUNAT Cloud |

Las acciones de administración del bus requieren el permiso `BUS_ADMINISTRAR`. Pantalla: **Integración SOA › Bus SOA**.

## Índice de atractivo (0-100)

`(PESO_DEMANDA·demanda + PESO_COMPETENCIA·competencia + PESO_PODER_ADQUISITIVO·poder) / suma de pesos` — ver `src/utils/indiceAtractivo.js`.
Pesos, referencia de saturación, vigencia de caché, reintentos y timeout se editan en **Maestros > Multitabla > Parámetro General (031)**.
