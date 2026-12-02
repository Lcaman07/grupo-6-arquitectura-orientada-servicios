/**
 * Documentación OpenAPI 3.0 de la API de MarketData Perú (Swagger)
 *
 * - Swagger UI : {contexto}/swagger-ui      (ej. http://localhost:8081/marketdata-api/swagger-ui)
 * - JSON       : {contexto}/api-docs.json
 *
 * Convención de la API: casi todas las respuestas son HTTP 200 y el resultado va en el cuerpo:
 *   codigoRespuesta "01" = éxito · "99" = error controlado (mensaje en mensajeRespuesta).
 * Si agregas una ruta en src/routes/index.js, agrégala también aquí.
 */
const config = require('../config');

const CTX = config.server.contextPath;

//-- ===================== helpers =====================
const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` });
const str = (description, example, extra = {}) => ({ type: 'string', description, example, ...extra });
const int = (description, example, extra = {}) => ({ type: 'integer', description, example, ...extra });
const num = (description, example) => ({ type: 'number', description, example });
const bool = (description, example) => ({ type: 'boolean', description, example });
const obj = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}) });
const conBase = (properties) => ({ allOf: [ref('Respuesta'), obj(properties)] });

const pPath = (name, description, example, schema = { type: 'string' }) => ({ name, in: 'path', required: true, description, schema: { ...schema, example } });
const pQuery = (name, description, example, schema = { type: 'string' }) => ({ name, in: 'query', required: false, description, schema: { ...schema, example } });
const pForzar = pQuery('forzar', 'true = no usar la caché y consultar la fuente en línea (requiere el permiso ANALISIS_FORZAR)', false, { type: 'boolean' });

const json = (schema, example) => ({ 'application/json': { schema, ...(example !== undefined ? { example } : {}) } });
const ok = (schema, example, description = 'codigoRespuesta "01" = éxito · "99" = error controlado (ver mensajeRespuesta)') => ({
  200: { description, content: json(schema, example) },
});
const body = (schema, example, description) => ({ required: true, ...(description ? { description } : {}), content: json(schema, example) });
const archivo = (extra = {}) => ({
  required: true,
  content: { 'multipart/form-data': { schema: obj({ file: { type: 'string', format: 'binary', description: 'Imagen JPG o PNG' }, ...extra }, ['file']) } },
});
const PUBLICO = { security: [] };

const op = (tag, summary, description, extra = {}) => ({ tags: [tag], summary, ...(description ? { description } : {}), ...extra });

//-- ===================== ejemplos reales (respuestas del sistema) =====================
const EJ = {
  login: { codigoRespuesta: '01', mensajeRespuesta: 'OK', jwtToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...', codigoUsuario: 'admin', nombreUsuario: 'ADMINISTRADOR DEL SISTEMA', rol: 1, nombreRol: 'ADMINISTRADOR', tiempoMinuto: 20, idUsuario: 1, nombreCorto: 'ADMINISTRADOR DEL', tieneFoto: true, fotoVersion: 'a3d5a9c1f3' },
  id: { codigoRespuesta: '01', mensajeRespuesta: 'OK', objErrorResource: null, id: '3' },
  error: { codigoRespuesta: '99', mensajeRespuesta: 'Seleccione un departamento, provincia o distrito válido (UBIGEO de 2, 4 o 6 dígitos)', objErrorResource: { code: '99', message: 'Seleccione un departamento, provincia o distrito válido (UBIGEO de 2, 4 o 6 dígitos)', fieldErrors: null } },
  territorial: {
    codigoRespuesta: '01', mensajeRespuesta: 'OK', objErrorResource: null, origen: 'INEI', aviso: null, intentos: 1, tiempoMs: 83,
    territorial: {
      ubigeo: '150122', nivel: 'DISTRITO', nombreZona: 'MIRAFLORES, LIMA, LIMA', departamento: 'LIMA', provincia: 'LIMA', distrito: 'MIRAFLORES',
      poblacionTotal: 203175, poblacionUrbana: 203168, poblacionRural: 7, poblacionHombres: 95584, poblacionMujeres: 107591, hogares: 50655,
      superficieKm2: 23.43, densidadHabKm2: 8671.57, edadPromedio: 35.9, tasaPobreza: 7, pea: 100104, porcentajeUrbano: 100, anioReferencia: 2017,
      fuente: 'INEI - Censo 2017 (reparto distrital simulado)', fechaConsulta: '2026-11-28T05:36:19.124Z', vigenteHasta: '2026-12-05T05:36:19.124Z',
    },
  },
  ruc: {
    codigoRespuesta: '01', mensajeRespuesta: 'OK', objErrorResource: null, origen: 'SUNAT', aviso: null, intentos: 1, tiempoMs: 28,
    contribuyente: {
      ruc: '20147117761', razonSocial: 'HOTEL LAS LOMAS S.A.C.', tipoContribuyente: 'SOCIEDAD ANONIMA CERRADA', nombreComercial: null, estado: 'ACTIVO', condicion: 'HABIDO',
      ciiu: '5610', actividadEconomica: 'ACTIVIDADES DE RESTAURANTES Y DE SERVICIO MOVIL DE COMIDAS', seccionCiiu: 'I', sector: 'Restaurantes y hoteles', ubigeo: '150131',
      direccion: 'MZA. JOSE GALVEZ NRO. 1532', fechaInscripcion: '2022-07-18', fechaConsulta: '2026-11-28T05:36:19.176Z', vigenteHasta: '2026-12-05T05:36:19.176Z',
    },
  },
  zona: {
    codigoRespuesta: '01', mensajeRespuesta: 'OK', objErrorResource: null, origen: 'SUNAT', aviso: null, intentos: 1, tiempoMs: 163,
    empresarial: {
      ubigeo: '150122', totalEmpresas: 16483, empresasActivas: 14063, empresasHabidas: 15016, empresasBaja: 1815,
      sectores: [{ seccionCiiu: 'G', sector: 'Comercio', color: '#2f81f7', cantidad: 6012, activas: 5129, porcentaje: 36.47 }],
      muestra: [{ ruc: '20100824419', razonSocial: 'AGROINDUSTRIAS MOCHE S.A.', estado: 'ACTIVO', condicion: 'HABIDO', ciiu: '0141', seccionCiiu: 'A', sector: 'Agro y pesca' }],
      fuente: 'SUNAT', fechaConsulta: '2026-11-28T05:36:19.000Z', vigenteHasta: '2026-12-05T05:36:19.000Z',
    },
  },
  analisis: {
    codigoRespuesta: '01', mensajeRespuesta: 'OK', objErrorResource: null,
    analisis: {
      idAnalisisZona: 19, fecha: '2026-11-16T03:38:24.000Z', zona: { ubigeo: '150122', nivel: 'DISTRITO', nombreZona: 'MIRAFLORES, LIMA, LIMA' },
      seccionInteres: 'I', estado: 'COMPLETO', avisos: [],
      indicadores: { empresasRubro: 1167, empresasPorMil: 69.22, habitantesPorEmpresa: 14.45, indiceDemanda: 83.39, indiceCompetencia: 43.82, indicePoderAdquisitivo: 93, indiceAtractivo: 71.94, nivelAtractivo: 'ALTO', sectorPredominante: 'G' },
      territorial: { origen: 'INEI', tiempoMs: 110, intentos: 1, aviso: null, error: null, datos: { poblacionTotal: 203175, densidadHabKm2: 8671.57, tasaPobreza: 7 } },
      empresarial: { origen: 'SUNAT', tiempoMs: 179, intentos: 1, aviso: null, error: null, datos: { totalEmpresas: 16483, empresasActivas: 14063 } },
      tiempoTotalMs: 192,
      trazabilidad: [
        { paso: 'Solicitud validada', detalle: 'DISTRITO MIRAFLORES, LIMA, LIMA (UBIGEO 150122) · rubro I · sin caché', ms: 13 },
        { paso: 'Gateway paralelo', detalle: 'Se invocan Territorial (INEI) y Empresarial (SUNAT) al mismo tiempo', ms: 13 },
        { paso: 'Servicio Territorial', detalle: 'INEI en 110 ms', ms: 192 },
        { paso: 'Servicio Empresarial', detalle: 'SUNAT en 179 ms', ms: 192 },
        { paso: 'Gateway de convergencia', detalle: 'Estado COMPLETO · índice 71.94 (ALTO)', ms: 192 },
        { paso: 'Persistencia MySQL', detalle: 'Análisis N° 19 guardado', ms: 198 },
        { paso: 'Fin', detalle: 'Respuesta JSON consolidada enviada al dashboard', ms: 198 },
      ],
    },
  },
  estado: {
    codigoRespuesta: '01', mensajeRespuesta: 'OK', objErrorResource: null,
    servicios: [
      { servicio: 'INEI', protocolo: 'REST', url: `http://localhost:8081${CTX}/mock/inei/api/v1`, disponible: true, estadoHttp: 200, tiempoMs: 3 },
      { servicio: 'SUNAT', protocolo: 'SOAP', url: `http://localhost:8081${CTX}/mock/sunat/ws/ConsultaRuc`, disponible: true, estadoHttp: 200, tiempoMs: 8 },
    ],
    mocksHabilitados: true, simulacion: { INEI: 'NORMAL', SUNAT: 'NORMAL' }, modos: ['NORMAL', 'LENTO', 'INTERMITENTE', 'CAIDO'],
    configuracion: { reintentosMax: 3, reintentoEsperaMs: 400, timeoutMs: 6000, cacheVigenciaHoras: 168 },
  },
};

//-- ===================== esquemas =====================
const schemas = {
  Respuesta: obj({
    codigoRespuesta: str('"01" = éxito · "99" = error controlado', '01', { enum: ['01', '99'] }),
    mensajeRespuesta: str('Mensaje para el usuario', 'OK'),
    objErrorResource: { nullable: true, allOf: [ref('ErrorResource')] },
  }),
  ErrorResource: obj({
    code: str('Código de error', '99'),
    message: str('Mensaje de error', 'Seleccione un departamento, provincia o distrito válido'),
    fieldErrors: { type: 'array', nullable: true, description: 'Errores por campo cuando falla la validación del request', items: obj({ field: str('Campo', 'ubigeo'), message: str('Regla incumplida', 'no cumple el formato') }) },
  }),
  RespuestaId: conBase({ id: str('Id del registro creado o modificado', '3') }),

  //-- Seguridad
  UsuarioIngresoRequestDTO: obj({ usuario: str('Usuario', 'admin'), clave: str('Contraseña', 'tu-contraseña', { format: 'password' }) }, ['usuario', 'clave']),
  LoginResponse: conBase({
    jwtToken: str('Token JWT: envíalo como "Authorization: Bearer <token>"', 'eyJhbGciOiJIUzI1NiIs...'),
    codigoUsuario: str('Usuario', 'admin'), nombreUsuario: str('Nombre completo', 'ADMINISTRADOR DEL SISTEMA'), nombreCorto: str('Nombre corto', 'ADMINISTRADOR DEL'),
    rol: int('Id del rol', 1), nombreRol: str('Rol', 'ADMINISTRADOR'), tiempoMinuto: int('Minutos de vigencia del token', 20),
    idUsuario: int('Id del usuario', 1), tieneFoto: bool('Tiene foto', true), fotoVersion: str('Versión de la foto (para refrescar la caché del navegador)', 'a3d5a9c1f3'),
  }),
  UsuarioRegistroRequestDTO: obj({
    idUsuario: int('null = crear · id = editar', null, { nullable: true }), idRol: int('Rol', 2), nombres: str('Nombres', 'USUARIO'), apellidos: str('Apellidos', 'PRUEBA'),
    usuario: str('Usuario (único)', 'usuario01'), contrasenia: str('Solo al crear: mínimo 8 caracteres con letras y números', 'Clave2026', { format: 'password' }),
    telefono: str('Solo números, mínimo 9', '987654321'), correo: str('Correo (para recuperar la contraseña)', 'usuario01@marketdata.pe', { format: 'email' }),
    flkactivo: bool('Activo', true), idTipoDocumento: int('Id del tipo de documento (multitabla 004: idMultitabla de DNI, CE o pasaporte)', 2115), dni: str('Número de documento', '76543210'),
  }, ['nombres', 'apellidos', 'usuario', 'telefono', 'correo', 'dni']),
  UsuarioPerfilRequestDTO: obj({
    nombres: str('Nombres', 'ADMINISTRADOR'), apellidos: str('Apellidos', 'DEL SISTEMA'), telefono: str('Teléfono', '999111222'), idTipoDocumento: int('Tipo de documento (multitabla 004)', 2115),
    dni: str('Documento', '12345678'), claveActual: str('Solo para cambiar la contraseña', '', { format: 'password' }), claveNueva: str('Solo para cambiar la contraseña', '', { format: 'password' }),
  }, ['nombres', 'apellidos', 'telefono', 'dni']),
  UsuarioModificarRequestDTO: obj({ idUsuario: int('Id del usuario', 3), flkactivo: bool('false = desactivar · true = activar', false) }),
  RolRegistroRequestDTO: obj({ nombre: str('Nombre del rol', 'ROL DE PRUEBA'), flkactivo: bool('Activo', true) }, ['nombre']),
  RolModificacionRequestDTO: obj({ idrol: int('Id del rol', 3), nombre: str('Nombre', 'ROL DE PRUEBA EDITADO'), flkactivo: bool('Activo', true) }, ['idrol', 'nombre']),
  RolModificarRequestDTO: obj({ idRol: int('Id del rol', 3), flkactivo: bool('false = desactivar · true = activar', false) }),
  MenuRegistroRequestDTO: obj({ idMenu: int('null = crear · id = editar', null, { nullable: true }), nombre: str('Nombre', 'Menú de prueba'), descripcion: str('Descripción', 'Menú creado desde la API'), orden: int('Orden en el menú lateral', 9), flkactivo: bool('Activo', true) }, ['nombre', 'descripcion', 'orden']),
  MenuModificarRequestDTO: obj({ idMenu: int('Id del menú', 6), flkactivo: bool('false = desactivar · true = activar', false) }),
  AccesoRegistroRequestDTO: obj({
    idAcceso: int('null = crear · id = editar', null, { nullable: true }), idMenu: int('Menú al que pertenece', 1), nombre: str('Nombre', 'Acceso de prueba'),
    path: str('Ruta de la página o código de la acción', '/pages/prueba.html'), tipo: str('P = página del menú · A = acción (permiso)', 'P', { enum: ['P', 'A'] }), orden: int('Orden', 9), flkactivo: bool('Activo', true),
  }, ['idMenu', 'nombre', 'path', 'orden']),
  AccesoModificarRequestDTO: obj({ idAcceso: int('Id del acceso', 18), flkactivo: bool('false = desactivar · true = activar', false) }),
  AccesoRolListaRequestDTO: obj({ lista: { type: 'array', description: 'Accesos que tendrá el rol', items: obj({ idrol: int('Id del rol', 3), idacceso: int('Id del acceso', 1) }) } }),
  CorreoRequestDTO: obj({ correo: str('Correo registrado del usuario', 'analista@marketdata.pe', { format: 'email' }) }, ['correo']),
  TokenRequestDTO: obj({ token: str('Token recibido por correo', 'b3f1c0...'), clave: str('Nueva contraseña', 'NuevaClave2026', { format: 'password' }) }, ['token', 'clave']),

  //-- Maestros
  MultitablaGuardarRequestDTO: obj({
    idMultitabla: int('null = agregar (solo en tablas que lo permiten) · id = modificar', 2176, { nullable: true }), codigoTabla: str('Tabla (001-006, 031-038)', '031'),
    codigo: str('Código del valor', 'MUESTRA_EMPRESAS'), valor: str('Valor', '15'), valorAux: str('Valor auxiliar (según la tabla)', null, { nullable: true }),
    valorAux2: str('Valor auxiliar 2', null, { nullable: true }), orden: int('Orden', null, { nullable: true }), codigoPadre: str('Código del padre (ej. provincia → departamento)', null, { nullable: true }),
  }, ['codigoTabla']),
  MultitablaEstadoRequestDTO: obj({ idMultitabla: int('Id del valor', 2191), flkactivo: bool('false = desactivar · true = activar', false) }, ['idMultitabla']),
  AparienciaGuardarRequestDTO: obj({
    valores: {
      type: 'object', description: 'Colores #RRGGBB a cambiar. Códigos: COLOR_PRINCIPAL, COLOR_FONDO, COLOR_TARJETA, COLOR_NAV, COLOR_ASIDE, COLOR_MENU_TEXTO, COLOR_MENU_ACTIVO, COLOR_FOOTER, LOGIN_FONDO_COLOR, LOGIN_TARJETA_COLOR',
      additionalProperties: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }, example: { COLOR_PRINCIPAL: '#2f81f7' },
    },
  }, ['valores']),
  ItemMultitabla: obj({ idMultitabla: int('Id', 2115), codigoTabla: str('Tabla', '004'), codigo: str('Código', '1'), orden: int('Orden', 1), valor: str('Valor', 'DNI'), valorAux: str('Valor auxiliar', 'DOCUMENTO NACIONAL DE IDENTIDAD'), valorAux2: str('Valor auxiliar 2', '1'), codigoPadre: str('Código del padre', null, { nullable: true }) }),

  //-- MarketData
  Territorial: obj({
    ubigeo: str('UBIGEO', '150122'), nivel: str('DEPARTAMENTO · PROVINCIA · DISTRITO', 'DISTRITO'), nombreZona: str('Zona', 'MIRAFLORES, LIMA, LIMA'),
    departamento: str('', 'LIMA'), provincia: str('', 'LIMA'), distrito: str('', 'MIRAFLORES'),
    poblacionTotal: int('Habitantes', 203175), poblacionUrbana: int('', 203168), poblacionRural: int('', 7), poblacionHombres: int('', 95584), poblacionMujeres: int('', 107591),
    hogares: int('Hogares', 50655), superficieKm2: num('Superficie (km²)', 23.43), densidadHabKm2: num('Habitantes por km² (calculado)', 8671.57), edadPromedio: num('Edad promedio', 35.9),
    tasaPobreza: num('% de pobreza', 7), pea: int('Población económicamente activa', 100104), porcentajeUrbano: num('% urbano', 100), anioReferencia: int('Año de referencia', 2017),
    fuente: str('Fuente', 'INEI - Censo 2017'), fechaConsulta: str('Fecha de consulta a la fuente', '2026-11-28T05:36:19.124Z', { format: 'date-time' }), vigenteHasta: str('Vigencia de la caché', '2026-12-05T05:36:19.124Z', { format: 'date-time' }),
  }),
  Contribuyente: obj({
    ruc: str('RUC', '20147117761'), razonSocial: str('Razón social', 'HOTEL LAS LOMAS S.A.C.'), tipoContribuyente: str('', 'SOCIEDAD ANONIMA CERRADA'), nombreComercial: str('', null, { nullable: true }),
    estado: str('ACTIVO, BAJA DE OFICIO...', 'ACTIVO'), condicion: str('HABIDO, NO HABIDO...', 'HABIDO'), ciiu: str('Código CIIU', '5610'), actividadEconomica: str('', 'ACTIVIDADES DE RESTAURANTES Y DE SERVICIO MOVIL DE COMIDAS'),
    seccionCiiu: str('Sección CIIU (rubro)', 'I'), sector: str('Sector', 'Restaurantes y hoteles'), ubigeo: str('', '150131'), direccion: str('', 'MZA. JOSE GALVEZ NRO. 1532'), fechaInscripcion: str('', '2022-07-18', { format: 'date' }),
  }),
  MetaFuente: obj({
    origen: str('INEI / SUNAT = en línea · CACHE = dato vigente en MySQL · CACHE_VENCIDA = la fuente no respondió', 'INEI', { enum: ['INEI', 'SUNAT', 'CACHE', 'CACHE_VENCIDA'] }),
    aviso: str('Aviso cuando se usa la caché vencida', null, { nullable: true }), intentos: int('Llamadas a la fuente (0 = caché)', 1), tiempoMs: int('Tiempo de respuesta (ms)', 83),
  }),
  AnalisisZonaRequestDTO: obj({
    ubigeo: str('UBIGEO de 2 (departamento), 4 (provincia) o 6 (distrito) dígitos', '150122', { pattern: '^(\\d{2}|\\d{4}|\\d{6})$' }),
    seccionInteres: str('Rubro: sección CIIU (A-U) de la multitabla 033. Opcional', 'I'),
    forzar: bool('true = no usar caché (requiere el permiso ANALISIS_FORZAR)', false),
  }, ['ubigeo']),
  SimulacionRequestDTO: obj({ servicio: str('Fuente', 'INEI', { enum: ['INEI', 'SUNAT', 'SUNAT_CLOUD'] }), modo: str('Comportamiento simulado', 'NORMAL', { enum: ['NORMAL', 'LENTO', 'INTERMITENTE', 'CAIDO'] }) }, ['servicio', 'modo']),

  //-- Bus SOA (Cap. 4)
  MensajeBus: {
    description: 'El bus acepta 3 formatos y los transforma al Modelo Canónico (CDM). Basta con uno:',
    oneOf: [
      { title: 'CANONICO', ...obj({ ubigeo: str('UBIGEO de 2, 4 o 6 dígitos', '150122'), seccionInteres: str('Sección CIIU (A-U)', 'I'), forzar: bool('Sin caché', false) }, ['ubigeo']) },
      { title: 'LEGADO_CODIGOS', ...obj({ cod_ubigeo: str('UBIGEO con o sin guiones', '15-01-22'), cod_rubro: str('Sección CIIU o nombre del rubro', 'G') }, ['cod_ubigeo']) },
      { title: 'LEGADO_NOMBRES', ...obj({ departamento: str('', 'Lima'), provincia: str('Opcional', 'Lima'), distrito: str('Opcional', 'Miraflores'), rubro: str('Nombre o sección CIIU', 'Comercio') }, ['departamento']) },
    ],
  },
  PasoVetro: obj({ etapa: str('V · E · T · R · O', 'R', { enum: ['V', 'E', 'T', 'R', 'O'] }), nombre: str('', 'Route'), detalle: str('', 'Canal ESTANDAR (DISTRITO) · SUNAT resumen -> LEGACY'), ms: int('Milisegundos desde que entró el mensaje', 9) }),
  RespuestaBus: conBase({
    traceId: str('Trace ID W3C (también en la cabecera X-Trace-Id)', '4bf92f3577b34da6a3ce929d0e0e4736'),
    canal: str('Canal del Content-Based Router', 'ESTANDAR', { enum: ['ESTANDAR', 'ALTO_VOLUMEN'] }),
    mensajeCanonico: { type: 'object', description: 'Mensaje en el Modelo Canónico (CDM)' },
    vetro: { type: 'array', items: ref('PasoVetro') },
    analisis: { type: 'object', description: 'Resultado del orquestador (igual que POST /analisis/zona)' },
  }),
  Metricas: obj({
    incomingMessages: int('Mensajes que entraron al bus', 12), outgoingMessages: int('Mensajes procesados', 10), deadletteredMessages: int('Mensajes enviados a la DLQ', 2),
    latenciaPromedioMs: int('', 45), latenciaMaximaMs: int('', 190), enProceso: int('', 0), tasaExito: num('% outgoing / incoming', 83.3),
    porCanal: { type: 'object', additionalProperties: { type: 'integer' }, example: { ESTANDAR: 8, ALTO_VOLUMEN: 2 } },
    porBackend: { type: 'object', additionalProperties: { type: 'integer' }, example: { 'SUNAT-LEGADO-SOAP': 5, 'SUNAT-CLOUD-REST': 3 } },
    porOperacion: { type: 'object', additionalProperties: { type: 'integer' }, example: { BUS_ANALISIS: 7, ANALISIS_ZONA: 5 } },
    desde: str('Inicio del conteo', '2026-11-29T21:32:23.348Z', { format: 'date-time' }),
  }),
  MensajeDlq: obj({
    idBusDlq: int('', 3), fecha: str('', '2026-11-29T21:32:53.000Z', { format: 'date-time' }), usuario: str('', 'admin'), traceId: str('', 'd1dfbeba881d633b84ca2ece0e84b2ae'),
    operacion: str('', 'ANALISIS_ZONA'), motivo: str('', 'FALLA_FUENTE', { enum: ['VALIDACION', 'FALLA_FUENTE', 'ERROR'] }), payload: { type: 'object', description: 'Mensaje original', example: { ubigeo: '080101', seccionInteres: 'I', rama: 'TERRITORIAL' } },
    error: str('', 'INEI: Servicio no disponible (simulado: CAIDO)'), intentos: int('', 3), estado: str('', 'PENDIENTE', { enum: ['PENDIENTE', 'REPROCESADO', 'DESCARTADO'] }),
    resultado: str('', null, { nullable: true }), fechaReproceso: str('', null, { nullable: true, format: 'date-time' }),
  }),
  StranglerRequestDTO: obj({ operacionesNube: { type: 'array', description: 'Operaciones de la SUNAT que pasan a SUNAT Cloud (las demás siguen en el legado SOAP)', items: { type: 'string', enum: ['getDatosPrincipales', 'getResumenPorUbigeo'] }, example: ['getDatosPrincipales'] } }, ['operacionesNube']),
  Health: obj({
    status: str('UP = todo bien · DEGRADED = falla una fuente externa · DOWN = sin base de datos (HTTP 503)', 'UP', { enum: ['UP', 'DEGRADED', 'DOWN'] }),
    servicio: str('', 'marketdata-api'), version: str('', '1.0.0'), uptimeSeg: int('Segundos encendido', 3600),
    componentes: { type: 'object', additionalProperties: { type: 'string' }, example: { baseDatos: 'UP', inei: 'UP', sunatLegado: 'UP', sunatCloud: 'UP' } },
    traceId: str('', '0710a35a2c1365079719604f35de290b'),
  }),
};

//-- ===================== rutas =====================
const T = {
  auth: 'Autenticación', usuarios: 'Seguridad · Usuarios', roles: 'Seguridad · Roles', menus: 'Seguridad · Menús', accesos: 'Seguridad · Accesos',
  accesoRol: 'Seguridad · Accesos por rol', recuperar: 'Recuperar contraseña', multitabla: 'Maestros · Multitabla', apariencia: 'Maestros · Apariencia',
  territorial: 'Servicio Territorial (INEI)', empresarial: 'Servicio Empresarial (SUNAT)', orquestador: 'Orquestador · Análisis de zona',
  analisis: 'Análisis guardados', referencia: 'Datos de referencia', integracion: 'Integración SOA',
  bus: 'Bus SOA · Entrada VETRO', busKpi: 'Bus SOA · KPIs', dlq: 'Bus SOA · Dead Letter Queue', audit: 'Bus SOA · Auditoría y trazas', strangler: 'Bus SOA · Strangler Fig',
  externos: 'Servicios externos simulados', salud: 'Salud',
};
const pTrace = { name: 'traceparent', in: 'header', required: false, description: 'Opcional. W3C Trace Context: si lo envías, el bus continúa tu traza (00-<traceId 32 hex>-<spanId 16 hex>-01)', schema: { type: 'string', example: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' } };
const pCanal = { name: 'X-Channel', in: 'header', required: false, description: 'Opcional. cloud = forzar SUNAT Cloud (REST) · legacy = forzar SUNAT legado (SOAP). Sin cabecera decide la regla del Strangler.', schema: { type: 'string', enum: ['cloud', 'legacy'] } };
const RES_BUS = {
  200: { description: 'Mensaje procesado (VETRO completo)', headers: { 'X-Trace-Id': { schema: { type: 'string' } }, traceparent: { schema: { type: 'string' } } }, content: json(ref('RespuestaBus')) },
  422: { description: 'Mensaje inválido: no se reconoce el formato, el UBIGEO o el rubro. El mensaje original queda en la Dead Letter Queue.', content: json(ref('Respuesta'), { codigoRespuesta: '99', mensajeRespuesta: 'El UBIGEO 99 no existe en la multitabla (001)', objErrorResource: { code: '99', message: 'El UBIGEO 99 no existe en la multitabla (001)', fieldErrors: null } }) },
};
const R = ok(ref('Respuesta'));
const RID = ok(ref('RespuestaId'), EJ.id);
const lista = (item = { type: 'object' }, campo = 'listados') => ok(conBase({ [campo]: { type: 'array', items: item } }));

const paths = {
  //-- Autenticación
  '/api/v1/usuarios/ingresos': { post: op(T.auth, 'Iniciar sesión', 'Devuelve el token JWT. Úsalo en el botón **Authorize** de Swagger (sin la palabra Bearer).', { ...PUBLICO, operationId: 'login', requestBody: body(ref('UsuarioIngresoRequestDTO'), { usuario: 'admin', clave: 'tu-contraseña' }), responses: ok(ref('LoginResponse'), EJ.login) }) },
  '/api/v1/usuarios/refreshToken': { get: op(T.auth, 'Renovar el token', 'Devuelve un token nuevo antes de que venza el actual.', { operationId: 'refreshToken', responses: ok(conBase({ jwtToken: str('Token nuevo', 'eyJhbGciOi...') })) }) },

  //-- Usuarios
  '/api/v1/usuarios/registros': { post: op(T.usuarios, 'Crear o editar un usuario', 'idUsuario null = crear (la contraseña es obligatoria) · idUsuario con valor = editar.', { operationId: 'usuarioRegistro', requestBody: body(ref('UsuarioRegistroRequestDTO')), responses: RID }) },
  '/api/v1/usuarios/listados': { get: op(T.usuarios, 'Listar usuarios', null, { operationId: 'usuarioListados', responses: lista() }) },
  '/api/v1/usuarios/mostrar/{idUsuario}': { get: op(T.usuarios, 'Ver un usuario', null, { operationId: 'usuarioMostrar', parameters: [pPath('idUsuario', 'Id del usuario', 1, { type: 'integer' })], responses: R }) },
  '/api/v1/usuarios/modificar': { post: op(T.usuarios, 'Activar o desactivar un usuario', null, { operationId: 'usuarioModificar', requestBody: body(ref('UsuarioModificarRequestDTO')), responses: RID }) },
  '/api/v1/usuarios/miPerfil': {
    get: op(T.usuarios, 'Ver mi perfil', 'Datos del usuario del token.', { operationId: 'miPerfil', responses: R }),
    post: op(T.usuarios, 'Guardar mi perfil', 'Para cambiar la contraseña envía claveActual y claveNueva.', { operationId: 'guardarMiPerfil', requestBody: body(ref('UsuarioPerfilRequestDTO')), responses: R }),
  },
  '/api/v1/usuarios/saveFoto': { post: op(T.usuarios, 'Subir la foto de un usuario', null, { operationId: 'usuarioFoto', requestBody: archivo({ idUsuario: int('Id del usuario', 3) }), responses: R }) },
  '/api/v1/usuarios/miFoto': { post: op(T.usuarios, 'Subir mi foto', null, { operationId: 'miFoto', requestBody: archivo(), responses: R }) },
  '/api/v1/usuarios/foto/{idUsuario}': { get: op(T.usuarios, 'Descargar la foto de un usuario', null, { operationId: 'fotoUsuario', parameters: [pPath('idUsuario', 'Id del usuario', 1, { type: 'integer' })], responses: { 200: { description: 'Imagen', content: { 'image/*': { schema: { type: 'string', format: 'binary' } } } } } }) },

  //-- Roles
  '/api/v1/roles/registros': { post: op(T.roles, 'Crear un rol', null, { operationId: 'rolRegistro', requestBody: body(ref('RolRegistroRequestDTO')), responses: RID }) },
  '/api/v1/roles/listados': { get: op(T.roles, 'Listar roles', null, { operationId: 'rolListados', responses: lista() }) },
  '/api/v1/roles/inicializacion': { get: op(T.roles, 'Roles activos (para combos)', null, { operationId: 'rolInicializacion', responses: lista() }) },
  '/api/v1/roles/modificar': { post: op(T.roles, 'Editar un rol', null, { operationId: 'rolModificar', requestBody: body(ref('RolModificacionRequestDTO')), responses: RID }) },
  '/api/v1/roles/mostrar/{idrol}': { get: op(T.roles, 'Ver un rol', null, { operationId: 'rolMostrar', parameters: [pPath('idrol', 'Id del rol', 2, { type: 'integer' })], responses: R }) },
  '/api/v1/roles/cambiarEstado/{idrol}/{estado}': { get: op(T.roles, 'Cambiar el estado de un rol', null, { operationId: 'rolCambiarEstado', parameters: [pPath('idrol', 'Id del rol', 3, { type: 'integer' }), pPath('estado', 'true = activo · false = inactivo', true, { type: 'boolean' })], responses: RID }) },
  '/api/v1/roles/modificarRol': { post: op(T.roles, 'Activar o desactivar un rol', null, { operationId: 'rolModificarEstado', requestBody: body(ref('RolModificarRequestDTO')), responses: RID }) },

  //-- Menús
  '/api/v1/menu/listados': { get: op(T.menus, 'Listar menús', null, { operationId: 'menuListados', responses: lista() }) },
  '/api/v1/menu/menuactivos': { get: op(T.menus, 'Menús activos', null, { operationId: 'menuActivos', responses: lista() }) },
  '/api/v1/menu/registros': { post: op(T.menus, 'Crear o editar un menú', null, { operationId: 'menuRegistro', requestBody: body(ref('MenuRegistroRequestDTO')), responses: RID }) },
  '/api/v1/menu/mostrar/{idMenu}': { get: op(T.menus, 'Ver un menú', null, { operationId: 'menuMostrar', parameters: [pPath('idMenu', 'Id del menú', 1, { type: 'integer' })], responses: R }) },
  '/api/v1/menu/modificar': { post: op(T.menus, 'Activar o desactivar un menú', null, { operationId: 'menuModificar', requestBody: body(ref('MenuModificarRequestDTO')), responses: RID }) },

  //-- Accesos
  '/api/v1/acceso/accesos': { get: op(T.accesos, 'Accesos activos agrupados por menú', null, { operationId: 'accesoAccesos', responses: lista({ type: 'object' }, 'lista') }) },
  '/api/v1/acceso/registros': { post: op(T.accesos, 'Crear o editar un acceso', null, { operationId: 'accesoRegistro', requestBody: body(ref('AccesoRegistroRequestDTO')), responses: RID }) },
  '/api/v1/acceso/listados': { get: op(T.accesos, 'Listar accesos', null, { operationId: 'accesoListados', responses: lista({ type: 'object' }, 'lista') }) },
  '/api/v1/acceso/mostrar/{idAcceso}': { get: op(T.accesos, 'Ver un acceso', null, { operationId: 'accesoMostrar', parameters: [pPath('idAcceso', 'Id del acceso', 1, { type: 'integer' })], responses: R }) },
  '/api/v1/acceso/modificar': { post: op(T.accesos, 'Activar o desactivar un acceso', null, { operationId: 'accesoModificar', requestBody: body(ref('AccesoModificarRequestDTO')), responses: RID }) },

  //-- Accesos por rol
  '/api/v1/accesoRol/listaAccesoRol/{idRol}': { get: op(T.accesoRol, 'Accesos de un rol', null, { operationId: 'accesoRolLista', parameters: [pPath('idRol', 'Id del rol', 2, { type: 'integer' })], responses: lista({ type: 'object' }, 'lista') }) },
  '/api/v1/accesoRol/registros': { post: op(T.accesoRol, 'Asignar accesos a un rol', null, { operationId: 'accesoRolRegistro', requestBody: body(ref('AccesoRolListaRequestDTO'), { lista: [{ idrol: 3, idacceso: 1 }] }), responses: RID }) },
  '/api/v1/accesoRol/modificar': { post: op(T.accesoRol, 'Reemplazar los accesos de un rol', 'La lista enviada queda como los accesos del rol.', { operationId: 'accesoRolModificar', requestBody: body(ref('AccesoRolListaRequestDTO'), { lista: [{ idrol: 3, idacceso: 1 }, { idrol: 3, idacceso: 2 }] }), responses: RID }) },

  //-- Recuperar contraseña (públicas)
  '/api/v1/login/enviarCorreo': { post: op(T.recuperar, 'Enviar el correo para restablecer la contraseña', 'Responde 1 = correo enviado · 0 = no se pudo.', { ...PUBLICO, operationId: 'enviarCorreo', requestBody: body(ref('CorreoRequestDTO')), responses: ok({ type: 'integer', enum: [0, 1] }, 1) }) },
  '/api/v1/login/restablecer/verificar/{token}': { get: op(T.recuperar, 'Verificar el token del correo', 'Responde 1 = válido · 0 = vencido o inexistente.', { ...PUBLICO, operationId: 'verificarToken', parameters: [pPath('token', 'Token recibido por correo', 'b3f1c0...')], responses: ok({ type: 'integer', enum: [0, 1] }, 1) }) },
  '/api/v1/login/restablecer': { post: op(T.recuperar, 'Guardar la nueva contraseña', 'Responde 1 = guardada · 0 = no se pudo.', { ...PUBLICO, operationId: 'restablecer', requestBody: body(ref('TokenRequestDTO')), responses: ok({ type: 'integer', enum: [0, 1] }, 1) }) },

  //-- Multitabla
  '/api/v1/multitabla/listados/{codigoTabla}': { get: op(T.multitabla, 'Valores activos de una tabla', '001 departamentos · 002 provincias (codigoPadre = departamento) · 003 distritos (codigoPadre = provincia) · 004 tipos de documento · 033 sectores CIIU...', { operationId: 'multitablaListados', parameters: [pPath('codigoTabla', 'Código de la tabla', '002'), pQuery('codigoPadre', 'Filtra por el código del padre', '15')], responses: lista(ref('ItemMultitabla')) }) },
  '/api/v1/multitabla/tablas': { get: op(T.multitabla, 'Lista de tablas y qué se puede editar en cada una', null, { operationId: 'multitablaTablas', responses: lista() }) },
  '/api/v1/multitabla/admin/{codigoTabla}': { get: op(T.multitabla, 'Valores de una tabla para administrar (incluye inactivos)', null, { operationId: 'multitablaAdmin', parameters: [pPath('codigoTabla', 'Código de la tabla', '031'), pQuery('codigoPadre', 'Filtra por el código del padre', null)], responses: lista() }) },
  '/api/v1/multitabla/catalogos': { get: op(T.multitabla, 'Varios catálogos en una llamada', null, { operationId: 'multitablaCatalogos', parameters: [pQuery('tablas', 'Códigos separados por coma', '033,036')], responses: ok(conBase({ catalogos: { type: 'object', additionalProperties: { type: 'array', items: { type: 'object' } } } })) }) },
  '/api/v1/multitabla/guardar': { post: op(T.multitabla, 'Agregar o modificar un valor', 'Cada tabla define qué se puede cambiar (ver /multitabla/tablas). Requiere el permiso MULTITABLA_EDITAR.', { operationId: 'multitablaGuardar', requestBody: body(ref('MultitablaGuardarRequestDTO'), { idMultitabla: 2176, codigoTabla: '031', codigo: 'MUESTRA_EMPRESAS', valor: '15' }), responses: RID }) },
  '/api/v1/multitabla/estado': { post: op(T.multitabla, 'Activar o desactivar un valor', 'Solo en tablas que lo permiten (por ejemplo 006 País).', { operationId: 'multitablaEstado', requestBody: body(ref('MultitablaEstadoRequestDTO')), responses: R }) },

  //-- Apariencia
  '/api/v1/apariencia/publica': { get: op(T.apariencia, 'Colores y fondo del login', 'Pública: el login la usa antes de iniciar sesión.', { ...PUBLICO, operationId: 'aparienciaPublica', responses: ok(conBase({ valores: { type: 'object', additionalProperties: { type: 'string' } } })) }) },
  '/api/v1/apariencia/guardar': { post: op(T.apariencia, 'Guardar colores', 'Requiere el permiso APARIENCIA_EDITAR.', { operationId: 'aparienciaGuardar', requestBody: body(ref('AparienciaGuardarRequestDTO')), responses: R }) },
  '/api/v1/apariencia/fondoLogin': { post: op(T.apariencia, 'Cambiar la imagen de fondo del login', null, { operationId: 'aparienciaFondo', requestBody: archivo(), responses: R }) },
  '/api/v1/apariencia/quitarFondo': { post: op(T.apariencia, 'Volver a la imagen original del login', null, { operationId: 'aparienciaQuitarFondo', responses: R }) },

  //-- MarketData
  '/api/v1/territorial/comparar': { get: op(T.territorial, 'Comparar indicadores de 2 a 5 zonas', 'Consulta las zonas en paralelo (caché o INEI) y marca la de mayor población, densidad y menor pobreza.', { operationId: 'territorialComparar', parameters: [{ ...pQuery('ubigeos', 'UBIGEOs separados por coma (2 a 5)', '150122,150131,040101'), required: true }], responses: lista() }) },
  '/api/v1/territorial/indicadores/{ubigeo}': { get: op(T.territorial, 'Indicadores territoriales de una zona', 'Servicio de entidad. Usa la caché vigente o consulta al INEI (REST/JSON) con timeout y reintentos. Si el INEI falla y hay dato guardado, responde origen CACHE_VENCIDA.', { operationId: 'territorialIndicadores', parameters: [pPath('ubigeo', 'UBIGEO de 2, 4 o 6 dígitos', '150122'), pForzar], responses: { 200: { description: 'codigoRespuesta "01" = éxito · "99" = error controlado', content: json({ allOf: [ref('Respuesta'), ref('MetaFuente'), obj({ territorial: ref('Territorial') })] }, EJ.territorial) } } }) },
  '/api/v1/empresarial/ruc/validar/{ruc}': { get: op(T.empresarial, 'Validar un RUC sin consultar a la SUNAT', 'Revisa longitud, prefijo (10, 15, 16, 17, 20) y dígito verificador módulo 11.', { operationId: 'empresarialValidarRuc', parameters: [pPath('ruc', 'RUC', '20100047218')], responses: ok(conBase({ ruc: str('', '20100047218'), valido: bool('', true), motivo: str('Por qué no es válido', null, { nullable: true }), tipo: str('', 'Persona jurídica'), digitoVerificadorEsperado: int('', 8) })) }) },
  '/api/v1/empresarial/ruc/{ruc}': { get: op(T.empresarial, 'Datos de un contribuyente por RUC', 'Valida el dígito verificador (módulo 11) y consulta a la SUNAT por SOAP (getDatosPrincipales).', { operationId: 'empresarialRuc', parameters: [pPath('ruc', 'RUC de 11 dígitos', '20147117761'), pForzar], responses: { 200: { description: 'codigoRespuesta "01" = éxito · "99" = error controlado', content: json({ allOf: [ref('Respuesta'), ref('MetaFuente'), obj({ contribuyente: ref('Contribuyente') })] }, EJ.ruc) } } }) },
  '/api/v1/empresarial/zona/{ubigeo}': { get: op(T.empresarial, 'Resumen empresarial de una zona', 'Empresas por sección CIIU, activas, habidas, de baja y una muestra (SOAP getResumenPorUbigeo).', { operationId: 'empresarialZona', parameters: [pPath('ubigeo', 'UBIGEO de 2, 4 o 6 dígitos', '150122'), pForzar], responses: ok({ allOf: [ref('Respuesta'), ref('MetaFuente'), obj({ empresarial: { type: 'object' } })] }, EJ.zona) }) },
  '/api/v1/analisis/zona': { post: op(T.orquestador, 'Analizar una zona (orquestación)', 'Servicio compuesto. Valida la solicitud, invoca **en paralelo** al Servicio Territorial (INEI) y al Empresarial (SUNAT), consolida, calcula el índice de atractivo (0-100) y guarda el análisis. Estado: COMPLETO (ambas fuentes), PARCIAL (una) o FALLIDO (ninguna). La lista `trazabilidad` muestra cada paso del BPMN con su tiempo.', { operationId: 'analizarZona', requestBody: body(ref('AnalisisZonaRequestDTO'), { ubigeo: '150122', seccionInteres: 'I' }), responses: ok(conBase({ analisis: { type: 'object' } }), EJ.analisis) }) },
  '/api/v1/analisis/listados': { get: op(T.analisis, 'Historial de análisis', 'No vuelve a llamar a INEI ni SUNAT.', { operationId: 'analisisListados', parameters: [pQuery('texto', 'Zona o UBIGEO', 'LIMA'), pQuery('nivel', 'DEPARTAMENTO · PROVINCIA · DISTRITO', null), pQuery('estado', 'COMPLETO · PARCIAL · FALLIDO', null), pQuery('nivelAtractivo', 'ALTO · MEDIO · BAJO', null), pQuery('desde', 'Fecha inicial (AAAA-MM-DD)', null, { type: 'string', format: 'date' }), pQuery('hasta', 'Fecha final (AAAA-MM-DD)', null, { type: 'string', format: 'date' })], responses: lista() }) },
  '/api/v1/analisis/mostrar/{id}': { get: op(T.analisis, 'Ver un análisis guardado', null, { operationId: 'analisisMostrar', parameters: [pPath('id', 'Id del análisis', 1, { type: 'integer' })], responses: ok(conBase({ analisis: { type: 'object' } })) }) },
  '/api/v1/analisis/comparar': { get: op(T.analisis, 'Comparar de 2 a 4 análisis', null, { operationId: 'analisisComparar', parameters: [{ ...pQuery('ids', 'Ids separados por coma (2 a 4)', '1,2'), required: true }], responses: ok(conBase({ listados: { type: 'array', items: { type: 'object' } }, recomendado: int('Id del análisis con mejor índice', 1) })) }) },
  '/api/v1/analisis/lote': { post: op(T.orquestador, 'Analizar de 2 a 5 zonas en paralelo (scatter-gather)', 'Pasa por el Service Agent del bus (cuenta en los KPIs). Devuelve el resultado de cada zona y la recomendada.', { operationId: 'analisisLote', requestBody: body(obj({ ubigeos: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 5, example: ['150122', '150131'] }, seccionInteres: str('Rubro', 'I'), forzar: bool('', false) }, ['ubigeos'])), responses: ok(conBase({ listados: { type: 'array', items: { type: 'object' } }, recomendado: { type: 'object' }, tiempoTotalMs: int('', 72) })) }) },
  '/api/v1/analisis/ranking': { get: op(T.analisis, 'Ranking de zonas por índice de atractivo', 'Último análisis COMPLETO de cada zona y rubro, de mayor a menor índice.', { operationId: 'analisisRanking', parameters: [pQuery('seccionInteres', 'Rubro', null), pQuery('nivel', 'DEPARTAMENTO · PROVINCIA · DISTRITO', null), pQuery('limite', 'Máximo de filas', 10, { type: 'integer' })], responses: lista() }) },
  '/api/v1/analisis/exportar': { get: op(T.analisis, 'Exportar el historial a CSV (Excel)', 'Mismos filtros que /analisis/listados. Separador ; y UTF-8 con BOM.', { operationId: 'analisisExportar', parameters: [pQuery('texto', 'Zona o UBIGEO', null), pQuery('estado', 'COMPLETO · PARCIAL · FALLIDO', null), pQuery('desde', 'AAAA-MM-DD', null, { type: 'string', format: 'date' }), pQuery('hasta', 'AAAA-MM-DD', null, { type: 'string', format: 'date' })], responses: { 200: { description: 'Archivo CSV', headers: { 'Content-Disposition': { schema: { type: 'string', example: 'attachment; filename="analisis_zona_2026-11-29.csv"' } } }, content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } } } } }) },
  '/api/v1/analisis/dashboard': { get: op(T.analisis, 'Datos del panel principal', 'KPIs, ranking, análisis por día, por nivel, integración y últimos análisis.', { operationId: 'dashboard', responses: R }) },
  '/api/v1/referencia/ubigeo/{ubigeo}': { get: op(T.referencia, 'Resolver un UBIGEO', 'Nivel y nombres de departamento, provincia y distrito (multitabla 001-003).', { operationId: 'referenciaUbigeo', parameters: [pPath('ubigeo', 'UBIGEO de 2, 4 o 6 dígitos', '150122')], responses: ok(conBase({ zona: obj({ ubigeo: str('', '150122'), nivel: str('', 'DISTRITO'), departamento: str('', 'LIMA'), provincia: str('', 'LIMA'), distrito: str('', 'MIRAFLORES'), nombreZona: str('', 'MIRAFLORES, LIMA, LIMA') }) })) }) },
  '/api/v1/referencia/buscar': { get: op(T.referencia, 'Buscar zonas por nombre', 'Mínimo 3 letras, sin importar tildes.', { operationId: 'referenciaBuscar', parameters: [{ ...pQuery('texto', 'Parte del nombre', 'mira'), required: true }, pQuery('limite', 'Máximo de resultados', 20, { type: 'integer' })], responses: lista() }) },
  '/api/v1/referencia/sectores': { get: op(T.referencia, 'Sectores económicos (secciones CIIU)', 'Multitabla 033 con nombre corto, oficial y color.', { operationId: 'referenciaSectores', responses: lista() }) },
  '/api/v1/integracion/bitacora': { get: op(T.integracion, 'Bitácora de llamadas a INEI y SUNAT', null, { operationId: 'bitacora', parameters: [pQuery('servicio', 'INEI · SUNAT', null), pQuery('exito', 'true · false', null), pQuery('desde', 'AAAA-MM-DD', null, { type: 'string', format: 'date' }), pQuery('hasta', 'AAAA-MM-DD', null, { type: 'string', format: 'date' })], responses: R }) },
  '/api/v1/integracion/estado': { get: op(T.integracion, 'Disponibilidad de las fuentes y parámetros de mediación', null, { operationId: 'estadoIntegracion', responses: ok(ref('Respuesta'), EJ.estado) }) },
  '/api/v1/integracion/simulacion': { post: op(T.integracion, 'Simular fallas de INEI o SUNAT', 'Solo con los servicios simulados. Requiere el permiso INTEGRACION_SIMULAR. **Vuelve a NORMAL al terminar.**', { operationId: 'simulacion', requestBody: body(ref('SimulacionRequestDTO'), { servicio: 'INEI', modo: 'NORMAL' }), responses: R }) },
  '/api/v1/integracion/limpiarCache': { post: op(T.integracion, 'Limpiar la caché de INEI y SUNAT', 'La próxima consulta irá a la fuente. El historial de análisis se conserva. Requiere el permiso CACHE_LIMPIAR.', { operationId: 'limpiarCache', responses: R }) },

  //-- Bus SOA
  '/api/v1/bus/analisis': { post: op(T.bus, 'Enviar un mensaje al bus (VETRO)', '**Validate** el formato · **Enrich** con UBIGEO, rubro y traceId · **Transform** al Modelo Canónico · **Route** (Content-Based Router + Strangler Fig) · **Operate** (orquestador). Si el mensaje no es válido responde **HTTP 422** y lo guarda en la Dead Letter Queue.', { operationId: 'busAnalisis', parameters: [pTrace, pCanal], requestBody: body(ref('MensajeBus'), { cod_ubigeo: '15-01-22', cod_rubro: 'I' }), responses: RES_BUS }) },
  '/api/v1/bus/validar': { post: op(T.bus, 'Validar un mensaje sin procesarlo', 'Ejecuta V-E-T-R y devuelve el mensaje canónico y la ruta que tomaría. No llama a INEI/SUNAT ni guarda en la DLQ.', { operationId: 'busValidar', parameters: [pCanal], requestBody: body(ref('MensajeBus'), { departamento: 'Lima', provincia: 'Lima', distrito: 'Miraflores', rubro: 'Comercio' }), responses: { 200: RES_BUS[200], 422: { description: 'Mensaje inválido (no se guarda en la DLQ)', content: json(ref('Respuesta')) } } }) },
  '/api/v1/bus/rutas': { get: op(T.bus, 'Entradas y tubería del bus', 'Describe las entradas, las etapas VETRO, los canales y las reglas del Strangler.', { operationId: 'busRutas', responses: R }) },
  '/api/v1/bus/metrics': { get: op(T.busKpi, 'KPIs del bus', 'incomingMessages, outgoingMessages, deadletteredMessages y latencia, más mensajes por canal, por backend y por operación. Incluye el conteo de la DLQ en MySQL.', { operationId: 'busMetricas', responses: ok(conBase({ metricas: ref('Metricas'), dlq: { type: 'object', example: { PENDIENTE: 1, REPROCESADO: 1, DESCARTADO: 1 } }, strangler: { type: 'object' } })) }) },
  '/api/v1/bus/metrics/reiniciar': { post: op(T.busKpi, 'Reiniciar los KPIs', 'Pone los contadores en cero. Requiere el permiso BUS_ADMINISTRAR.', { operationId: 'busMetricasReiniciar', responses: ok(conBase({ metricas: ref('Metricas') })) }) },
  '/api/v1/bus/dlq': { get: op(T.dlq, 'Listar la Dead Letter Queue', null, { operationId: 'dlqListar', parameters: [pQuery('estado', 'PENDIENTE · REPROCESADO · DESCARTADO', 'PENDIENTE'), pQuery('motivo', 'VALIDACION · FALLA_FUENTE · ERROR', null), pQuery('operacion', 'ANALISIS_ZONA · BUS_ANALISIS · ANALISIS_LOTE', null), pQuery('traceId', 'Trace ID', null), pQuery('limite', 'Máximo de filas', 200, { type: 'integer' })], responses: lista(ref('MensajeDlq')) }) },
  '/api/v1/bus/dlq/{id}': { get: op(T.dlq, 'Ver un mensaje de la DLQ', null, { operationId: 'dlqMostrar', parameters: [pPath('id', 'Id del mensaje', 1, { type: 'integer' })], responses: ok(conBase({ mensaje: ref('MensajeDlq') })) }) },
  '/api/v1/bus/dlq/reprocesar/{id}': { post: op(T.dlq, 'Reprocesar un mensaje de la DLQ', 'Vuelve a enviar el mensaje original (o el `payload` corregido). Si sale COMPLETO queda REPROCESADO; si no, sigue PENDIENTE y suma un intento. Requiere BUS_ADMINISTRAR.', { operationId: 'dlqReprocesar', parameters: [pPath('id', 'Id del mensaje', 1, { type: 'integer' })], requestBody: { required: false, content: json(obj({ payload: { type: 'object', description: 'Opcional: mensaje corregido', example: { ubigeo: '150122', seccionInteres: 'I' } } })) }, responses: ok(conBase({ mensaje: ref('MensajeDlq'), analisis: { type: 'object' } })) }) },
  '/api/v1/bus/dlq/descartar/{id}': { post: op(T.dlq, 'Descartar un mensaje de la DLQ', 'Requiere BUS_ADMINISTRAR.', { operationId: 'dlqDescartar', parameters: [pPath('id', 'Id del mensaje', 2, { type: 'integer' })], requestBody: { required: false, content: json(obj({ motivo: str('Motivo', 'Mensaje de prueba') })) }, responses: ok(conBase({ mensaje: ref('MensajeDlq') })) }) },
  '/api/v1/audit/logs': { get: op(T.audit, 'Eventos del Wire Tap (audit-log.jsonl)', 'Cada mensaje deja BUS_ENTRADA, BUS_CANONICO, BUS_SALIDA o BUS_RECHAZO, DLQ, STRANGLER_CAMBIO...', { operationId: 'auditLogs', parameters: [pQuery('traceId', 'Trace ID', null), pQuery('evento', 'Tipo de evento', null), pQuery('operacion', 'Operación', null), pQuery('limite', 'Máximo de eventos', 100, { type: 'integer' })], responses: lista() }) },
  '/api/v1/audit/traza/{traceId}': { get: op(T.audit, 'Recorrido completo de un mensaje', 'Junta por traceId los eventos del bus, las llamadas a INEI/SUNAT (log_integracion), los análisis generados y los mensajes de la DLQ.', { operationId: 'auditTraza', parameters: [pPath('traceId', 'Trace ID de 32 caracteres hexadecimales', '4bf92f3577b34da6a3ce929d0e0e4736')], responses: ok(conBase({ traceId: str('', '4bf92f3577b34da6a3ce929d0e0e4736'), eventos: { type: 'array', items: { type: 'object' } }, llamadasExternas: { type: 'array', items: { type: 'object' } }, analisis: { type: 'array', items: { type: 'object' } }, dlq: { type: 'array', items: ref('MensajeDlq') } })) }) },
  '/api/v1/bus/strangler': {
    get: op(T.strangler, 'Ver la regla de migración SUNAT legado → SUNAT Cloud', null, { operationId: 'stranglerObtener', responses: ok(conBase({ operaciones: { type: 'array', items: obj({ operacion: str('', 'getDatosPrincipales'), migradaANube: bool('', true), backendActual: str('', 'CLOUD', { enum: ['CLOUD', 'LEGACY'] }) }) }, operacionesNube: { type: 'array', items: { type: 'string' } }, reglas: { type: 'array', items: { type: 'string' } } })) }),
    post: op(T.strangler, 'Cambiar qué operaciones atiende SUNAT Cloud', 'Guarda el parámetro STRANGLER_OPERACIONES_NUBE (multitabla 031). Rollback = quitar la operación de la lista. Requiere BUS_ADMINISTRAR.', { operationId: 'stranglerGuardar', requestBody: body(ref('StranglerRequestDTO'), { operacionesNube: ['getDatosPrincipales'] }), responses: R }),
  },
  '/api/v1/health': { get: op(T.salud, 'Salud del bus y sus dependencias', 'Pública. Revisa MySQL, INEI, SUNAT legado y SUNAT Cloud. HTTP 503 si la base de datos no responde (para Docker / monitoreo).', { ...PUBLICO, operationId: 'busHealth', responses: { 200: { description: 'UP o DEGRADED', content: json(ref('Health')) }, 503: { description: 'DOWN', content: json(ref('Health')) } } }) },

  //-- Servicios externos simulados (otro "sistema": sin token)
  '/mock/inei/api/v1/salud': { get: op(T.externos, 'INEI · verificación del servicio', null, { ...PUBLICO, operationId: 'ineiSalud', responses: { 200: { description: 'Servicio disponible', content: json(obj({ status: str('', 'UP'), servicio: str('', 'INEI - Indicadores territoriales (simulado)'), modo: str('', 'NORMAL') })) } } }) },
  '/mock/inei/api/v1/ubigeo/{ubigeo}/indicadores': { get: op(T.externos, 'INEI · indicadores en su formato original (REST/JSON)', 'Respuesta antes de que el adaptador la transforme.', { ...PUBLICO, operationId: 'ineiIndicadores', parameters: [pPath('ubigeo', 'UBIGEO', '150122')], responses: { 200: { description: 'Indicadores INEI', content: json({ type: 'object' }) } } }) },
  '/mock/sunat/ws/ConsultaRuc': {
    get: op(T.externos, 'SUNAT · contrato WSDL', 'Agrega ?wsdl en el navegador.', { ...PUBLICO, operationId: 'sunatWsdl', parameters: [{ name: 'wsdl', in: 'query', required: false, allowEmptyValue: true, schema: { type: 'string' } }], responses: { 200: { description: 'WSDL', content: { 'text/xml': { schema: { type: 'string' } } } } } }),
    post: op(T.externos, 'SUNAT · operación SOAP (XML)', 'Header SOAPAction: getDatosPrincipales o getResumenPorUbigeo.', {
      ...PUBLICO, operationId: 'sunatSoap',
      parameters: [{ name: 'SOAPAction', in: 'header', required: true, schema: { type: 'string', enum: ['getDatosPrincipales', 'getResumenPorUbigeo'], example: 'getDatosPrincipales' } }],
      requestBody: { required: true, content: { 'text/xml': { schema: { type: 'string' }, example: '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://ws.consultaruc.sunat.mock.marketdata.pe/"><soapenv:Header/><soapenv:Body><ser:getDatosPrincipales><numruc>20147117761</numruc></ser:getDatosPrincipales></soapenv:Body></soapenv:Envelope>' } } },
      responses: { 200: { description: 'Sobre SOAP de respuesta', content: { 'text/xml': { schema: { type: 'string' } } } } },
    }),
  },
  '/mock/sunat-cloud/api/v1/salud': { get: op(T.externos, 'SUNAT Cloud · verificación del servicio', null, { ...PUBLICO, operationId: 'sunatCloudSalud', responses: { 200: { description: 'Servicio disponible', content: json({ type: 'object' }) } } }) },
  '/mock/sunat-cloud/api/v1/contribuyentes/{ruc}': { get: op(T.externos, 'SUNAT Cloud · contribuyente (REST/JSON)', 'Nuevo backend de la migración Strangler Fig. 400 = formato de RUC · 404 = RUC inexistente.', { ...PUBLICO, operationId: 'sunatCloudRuc', parameters: [pPath('ruc', 'RUC', '20100047218')], responses: { 200: { description: 'Contribuyente', content: json({ type: 'object' }) }, 404: { description: 'RUC inexistente' } } }) },
  '/mock/sunat-cloud/api/v1/zonas/{ubigeo}/resumen': { get: op(T.externos, 'SUNAT Cloud · resumen empresarial de una zona (REST/JSON)', null, { ...PUBLICO, operationId: 'sunatCloudZona', parameters: [pPath('ubigeo', 'UBIGEO', '150122'), pQuery('muestra', 'Empresas de ejemplo', 5, { type: 'integer' })], responses: { 200: { description: 'Resumen', content: json({ type: 'object' }) } } }) },
  '/actuator/health': { get: op(T.salud, 'Verificar que el back está arriba', null, { ...PUBLICO, operationId: 'health', responses: { 200: { description: 'OK', content: json(obj({ status: str('', 'UP') }), { status: 'UP' }) } } }) },
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'MarketData Perú – API REST (SOA)',
    version: '1.0.0',
    description: [
      'API de MarketData Perú: integra el **INEI** (REST/JSON) y la **SUNAT** (SOAP/XML y SUNAT Cloud REST/JSON) mediante servicios de entidad, utilidad y orquestación, con un **Bus SOA** (VETRO, Content-Based Router, Dead Letter Queue, Wire Tap, trazas W3C y Strangler Fig).',
      '',
      '**Cómo probar:** 1) ejecuta *Autenticación › Iniciar sesión* con tu usuario; 2) copia `jwtToken`; 3) presiona **Authorize** y pégalo (sin la palabra Bearer).',
      '',
      '**Respuestas:** casi siempre HTTP 200 (excepto `POST /bus/analisis`: 422 si el mensaje es inválido). El resultado está en `codigoRespuesta`: "01" = éxito, "99" = error controlado (mensaje en `mensajeRespuesta`).',
    ].join('\n'),
  },
  servers: [{ url: CTX, description: 'Este servidor' }],
  tags: Object.values(T).map((name) => ({ name })),
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } }, schemas },
  security: [{ bearerAuth: [] }],
  paths,
};
