//-- BUS SOA: KPIs (incoming / outgoing / deadlettered / latencia), mensaje de prueba VETRO, Strangler Fig,
//-- Dead Letter Queue (reprocesar / descartar) y trazabilidad por traceId (W3C traceparent).

$(document).ready(function () {
  var usuarioSesion = fnMD.iniciarPagina();
  if (usuarioSesion == null) return;
  fnBus.iniciar();
});

var fnBus = function () {
  var tabla = null, temporizador = null, filasDlq = {};
  var num = fnMD.num, esc = fnMD.esc;
  var puedeAdministrar = false;

  var PLANTILLAS = {
    CANONICO: { ubigeo: "150122", seccionInteres: "I", forzar: false },
    LEGADO_CODIGOS: { cod_ubigeo: "15-01", cod_rubro: "G" },
    LEGADO_NOMBRES: { departamento: "Lima", provincia: "Lima", distrito: "San Isidro", rubro: "Comercio" },
    INVALIDO: { ubigeo: "99", seccionInteres: "Z" }
  };
  var ETAPAS = [["V", "Validate"], ["E", "Enrich"], ["T", "Transform"], ["R", "Route"], ["O", "Operate"]];
  var COLOR_ESTADO = { PENDIENTE: "warning", REPROCESADO: "success", DESCARTADO: "secondary" };
  var NOMBRE_MOTIVO = { VALIDACION: "Validación", FALLA_FUENTE: "Falla de fuente", ERROR: "Error" };

  function iniciar() {
    puedeAdministrar = fnCommon.tienePermiso("BUS_ADMINISTRAR");
    if (puedeAdministrar) { $("#btnReiniciar").removeClass("d-none"); $("#btnStrangler").removeClass("d-none"); }

    tabla = fnCommon.crearTabla("#tablaDlq", [
      { data: "idBusDlq" }, { data: "fecha" }, { data: "operacion" }, { data: "motivo" }, { data: "error" },
      { data: "intentos" }, { data: "estado" }, { data: "traceId" }, { data: null }
    ], [
      { targets: 1, className: "text-nowrap", render: function (d) { return fnCommon.formatoFecha(d, true); } },
      { targets: 2, render: function (d) { return "<span class='md-chip'>" + esc(d) + "</span>"; } },
      { targets: 3, render: function (d) { return esc(NOMBRE_MOTIVO[d] || d); } },
      { targets: 4, render: function (d, t, row) { return esc(d) + (row.resultado ? "<div class='md-ayuda'>" + esc(row.resultado) + "</div>" : ""); } },
      { targets: 5, className: "text-center" },
      { targets: 6, className: "text-center", render: function (d) { return "<span class='badge badge-" + (COLOR_ESTADO[d] || "light") + "'>" + esc(d) + "</span>"; } },
      { targets: 7, render: function (d) { return d ? "<a href='#' class='md-trace lnk-trace' data-trace='" + esc(d) + "' title='Ver la traza'>" + esc(d.substring(0, 8)) + "…</a>" : "-"; } },
      { targets: 8, className: "text-center text-nowrap", render: function (d, t, row) {
        var b = "<button type='button' class='btn btn-default btn-xs btn-ver' data-id='" + row.idBusDlq + "' title='Ver el mensaje original'><i class='fas fa-eye'></i></button>";
        if (puedeAdministrar && row.estado == "PENDIENTE") {
          b += " <button type='button' class='btn btn-primary btn-xs btn-reprocesar' data-id='" + row.idBusDlq + "' title='Reprocesar'><i class='fas fa-redo'></i></button>" +
            " <button type='button' class='btn btn-default btn-xs btn-descartar' data-id='" + row.idBusDlq + "' title='Descartar'><i class='fas fa-trash-alt'></i></button>";
        }
        return b;
      } }
    ], { searching: true, pageLength: 10 });

    $("#cboFormato").on("change", plantilla);
    $("#btnValidar").on("click", function () { enviar("/api/v1/bus/validar"); });
    $("#btnEnviar").on("click", function () { enviar("/api/v1/bus/analisis"); });
    $("#btnActualizar").on("click", refrescar);
    $("#btnReiniciar").on("click", reiniciar);
    $("#btnStrangler").on("click", guardarStrangler);
    $("#btnBuscarDlq").on("click", dlq);
    $("#btnTrace").on("click", function () { traza($("#txtTrace").val()); });
    $("#txtTrace").on("keyup", function (e) { if (e.key == "Enter") traza(this.value); });
    $("#chkAuto").on("change", programar);
    $(document).on("click", ".lnk-trace", function (e) { e.preventDefault(); traza($(this).data("trace")); });
    $("#tablaDlq").on("click", ".btn-ver", function () { verMensaje($(this).data("id")); });
    $("#tablaDlq").on("click", ".btn-reprocesar", function () { reprocesar($(this).data("id")); });
    $("#tablaDlq").on("click", ".btn-descartar", function () { descartar($(this).data("id")); });

    plantilla();
    refrescar();
    strangler();
    salud();
    dlq();
    programar();
  }

  function programar() {
    if (temporizador) clearInterval(temporizador);
    temporizador = $("#chkAuto").is(":checked") ? setInterval(function () { if (!document.hidden) metricas(); }, 10000) : null;
  }

  function refrescar() { metricas(); salud(); }

  //-- ============ KPIs ============
  function metricas() {
    fnMD.llamar("GET", "/api/v1/bus/metrics", null, function (r) {
      if (r.codigoRespuesta != "01") return;
      var m = r.metricas;
      $("#kpiIn").text(num(m.incomingMessages));
      $("#kpiOut").text(num(m.outgoingMessages));
      $("#kpiDlq").text(num(m.deadletteredMessages));
      $("#kpiProc").text(num(m.enProceso));
      $("#kpiTasa").text(m.tasaExito === null ? "-" : fnMD.pct(m.tasaExito));
      $("#kpiLat").html(num(m.latenciaPromedioMs) + " <small>ms</small>");
      $("#kpiLatMax").text(fnMD.ms(m.latenciaMaximaMs));
      $("#kpiPend").text(num((r.dlq || {}).PENDIENTE || 0));
      $("#lblDesde").text("desde " + fnCommon.formatoFecha(m.desde, true));
      grafico("grafCanal", m.porCanal, "Mensajes");
      grafico("grafBackend", m.porBackend, "Llamadas");
      grafico("grafOperacion", m.porOperacion, "Mensajes");
    });
  }

  function grafico(id, mapa, serie) {
    var claves = Object.keys(mapa || {});
    if (!claves.length) {
      $("#" + id).parent().html("<canvas id='" + id + "'></canvas><div class='md-vacio' style='position:absolute;inset:0;padding-top:55px'>Sin datos todavía</div>");
      return;
    }
    $("#" + id).siblings(".md-vacio").remove();
    fnMD.barras(id, claves, claves.map(function (k) { return mapa[k]; }), serie, { grosor: 16 });
  }

  function reiniciar() {
    Swal.fire({ title: "¿Reiniciar los KPIs?", text: "Los contadores vuelven a cero. La DLQ, la bitácora y el audit-log no se borran.", icon: "question", showCancelButton: true, confirmButtonText: "Sí, reiniciar", cancelButtonText: "Cancelar" })
      .then(function (res) {
        if (!res.value && !res.isConfirmed) return;
        fnMD.llamar("POST", "/api/v1/bus/metrics/reiniciar", {}, function (r) {
          if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); return; }
          aviso("success", r.mensajeRespuesta);
          metricas();
        });
      });
  }

  //-- ============ Mensaje de prueba ============
  function plantilla() {
    $("#txtMensaje").val(JSON.stringify(PLANTILLAS[$("#cboFormato").val()], null, 2));
  }

  /** Se llama con $.ajax directo para poder enviar la cabecera X-Channel y leer el HTTP 422 */
  function enviar(ruta) {
    var cuerpo;
    try { cuerpo = JSON.parse($("#txtMensaje").val()); } catch (e) { Swal.fire("El cuerpo no es un JSON válido", e.message, "warning"); return; }
    var cabeceras = { Authorization: "Bearer " + JSON.parse(localStorage.getItem("usuarioSesion")).jwtToken };
    if ($("#cboCanal").val()) cabeceras["X-Channel"] = $("#cboCanal").val();
    $(".preloader").fadeIn();
    $.ajax({
      type: "POST", url: fnCommon.URL_BACK + ruta, data: JSON.stringify(cuerpo), contentType: "application/json", headers: cabeceras,
      complete: function (xhr) {
        $(".preloader").fadeOut();
        var r = xhr.responseJSON || {};
        resultado(xhr.status, xhr.getResponseHeader("X-Trace-Id") || r.traceId, r, ruta.indexOf("validar") > 0);
        metricas();
        if (xhr.status == 422) setTimeout(dlq, 400);
      }
    });
  }

  function resultado(http, traceId, r, soloValidar) {
    var ok = r.codigoRespuesta == "01";
    var hechas = {};
    (r.vetro || []).forEach(function (p) { hechas[p.etapa] = p; });
    var html = "<div class='md-servicio-cab'><b>" + (ok ? "<i class='fas fa-check-circle text-success mr-1'></i> " + (soloValidar ? "Mensaje válido" : "Procesado") : "<i class='fas fa-times-circle text-danger mr-1'></i> Rechazado") + "</b>" +
      "<span><span class='badge badge-" + (http < 300 ? "success" : http < 500 ? "warning" : "danger") + "'>HTTP " + http + "</span>" +
      (r.canal ? " <span class='md-chip'>" + esc(r.canal) + "</span>" : "") + "</span></div>";
    html += "<div class='md-vetro'>" + ETAPAS.map(function (e) {
      var p = hechas[e[0]];
      var cls = p ? "ok" : (!ok && !Object.keys(hechas).length && e[0] == "V") ? "mal" : "";
      return "<span class='" + cls + "' title='" + esc(p ? p.detalle : "") + "'><b>" + e[0] + "</b>" + e[1] + "</span>";
    }).join("") + "</div>";
    if (r.vetro && r.vetro.length) {
      html += "<ul class='md-traza'>" + r.vetro.map(function (p) {
        return "<li><span class='md-ms'>" + fnMD.ms(p.ms) + "</span><div class='md-paso'>" + esc(p.etapa + " · " + p.nombre) + "</div><div class='md-detalle'>" + esc(p.detalle) + "</div></li>";
      }).join("") + "</ul>";
    }
    if (!ok) html += "<div class='alert alert-danger py-2 mb-2'>" + esc(r.mensajeRespuesta || "Error") + (soloValidar ? "" : "<div class='md-ayuda text-white-50'>El mensaje original quedó en la Dead Letter Queue.</div>") + "</div>";
    var a = r.analisis;
    if (a) {
      html += "<table class='table table-sm md-tabla-dl mb-2'><tbody>" +
        "<tr><td>Zona</td><td>" + esc(a.zona.nombreZona) + "</td></tr>" +
        "<tr><td>Índice de atractivo</td><td>" + fnMD.badgeIndice(a.indicadores.indiceAtractivo, a.indicadores.nivelAtractivo) + "</td></tr>" +
        "<tr><td>Estado</td><td>" + fnMD.badge(a.estado, fnCommon.MT_ESTADO_ANALISIS) + "</td></tr>" +
        "<tr><td>Backend SUNAT</td><td>" + esc((a.empresarial && a.empresarial.backend) || "-") + "</td></tr>" +
        "<tr><td>Tiempo total</td><td>" + fnMD.ms(a.tiempoTotalMs) + "</td></tr></tbody></table>" +
        "<a href='analisis-zona.html?id=" + a.idAnalisisZona + "' class='btn btn-default btn-sm'><i class='fas fa-external-link-alt mr-1'></i> Ver análisis N° " + a.idAnalisisZona + "</a> ";
    }
    if (traceId) html += "<a href='#' class='btn btn-default btn-sm lnk-trace' data-trace='" + esc(traceId) + "'><i class='fas fa-project-diagram mr-1'></i> Traza <span class='md-trace'>" + esc(traceId.substring(0, 8)) + "…</span></a>";
    $("#cajaResultado").html(html);
  }

  //-- ============ Strangler Fig y salud ============
  function strangler() {
    fnMD.llamar("GET", "/api/v1/bus/strangler", null, pintarStrangler);
  }

  function pintarStrangler(r) {
    if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); return; }
    var nombres = { getDatosPrincipales: "Consulta de RUC (getDatosPrincipales)", getResumenPorUbigeo: "Resumen por zona (getResumenPorUbigeo)" };
    $("#cajaStrangler").html(r.operaciones.map(function (o) {
      return "<div class='custom-control custom-switch mb-1'><input type='checkbox' class='custom-control-input chk-op' id='op" + o.operacion + "' value='" + o.operacion + "'" +
        (o.migradaANube ? " checked" : "") + (puedeAdministrar ? "" : " disabled") + "><label class='custom-control-label' for='op" + o.operacion + "'>" + esc(nombres[o.operacion] || o.operacion) +
        " <span class='badge badge-" + (o.backendActual == "CLOUD" ? "info" : "secondary") + " ml-1'>" + (o.backendActual == "CLOUD" ? "Cloud REST" : "Legado SOAP") + "</span></label></div>";
    }).join(""));
  }

  function guardarStrangler() {
    var ops = $(".chk-op:checked").map(function () { return this.value; }).get();
    fnMD.llamar("POST", "/api/v1/bus/strangler", { operacionesNube: ops }, function (r) {
      if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); return; }
      aviso("success", "Regla del Strangler guardada");
      pintarStrangler(r);
    });
  }

  function salud() {
    $.ajax({
      type: "GET", url: fnCommon.URL_BACK + "/api/v1/health",
      complete: function (xhr) {
        var h = xhr.responseJSON;
        if (!h) { $("#lblSalud").html("<span class='badge badge-danger'>DOWN</span>"); return; }
        var color = { UP: "success", DEGRADED: "warning", DOWN: "danger" };
        $("#lblSalud").html("<span class='badge badge-" + color[h.status] + "'>" + h.status + "</span>");
        var nombres = { baseDatos: "Base de datos MySQL", inei: "INEI (REST)", sunatLegado: "SUNAT legado (SOAP)", sunatCloud: "SUNAT Cloud (REST)" };
        $("#tablaSalud").html(Object.keys(h.componentes).map(function (k) {
          var v = h.componentes[k];
          return "<tr><td>" + esc(nombres[k] || k) + "</td><td><span class='badge badge-" + (color[v] || "secondary") + "'>" + esc(v) + "</span></td></tr>";
        }).join("") + "<tr><td>Versión · activo hace</td><td>" + esc(h.version) + " · " + duracion(h.uptimeSeg) + "</td></tr>");
      }
    });
  }

  function duracion(s) {
    if (s < 60) return s + " s";
    if (s < 3600) return Math.floor(s / 60) + " min";
    return Math.floor(s / 3600) + " h " + Math.floor((s % 3600) / 60) + " min";
  }

  //-- ============ Dead Letter Queue ============
  function dlq() {
    var q = $.param({ estado: $("#cboEstadoDlq").val(), motivo: $("#cboMotivoDlq").val() });
    fnMD.llamar("GET", "/api/v1/bus/dlq?" + q, null, function (r) {
      if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); return; }
      filasDlq = {};
      r.listados.forEach(function (f) { filasDlq[f.idBusDlq] = f; });
      tabla.clear().rows.add(r.listados).draw();
    });
  }

  function verMensaje(id) {
    var f = filasDlq[id];
    if (!f) return;
    Swal.fire({
      title: "Mensaje N° " + id,
      html: "<div class='text-left'><div class='md-ayuda mb-1'>" + esc(f.operacion + " · " + (NOMBRE_MOTIVO[f.motivo] || f.motivo)) + "</div>" +
        "<pre class='md-json text-left p-2' style='white-space:pre-wrap;background:rgba(0,0,0,.25);border-radius:6px'>" + esc(JSON.stringify(f.payload, null, 2)) + "</pre>" +
        "<div class='md-ayuda'>" + esc(f.error) + "</div></div>",
      width: 560
    });
  }

  function reprocesar(id) {
    var f = filasDlq[id];
    if (!f) return;
    Swal.fire({
      title: "Reprocesar mensaje N° " + id,
      html: "<div class='text-left md-ayuda mb-1'>Puedes corregir el mensaje antes de reenviarlo:</div><textarea id='swalPayload' class='form-control md-json' rows='7' spellcheck='false'>" + esc(JSON.stringify(f.payload, null, 2)) + "</textarea>",
      showCancelButton: true, confirmButtonText: "Reprocesar", cancelButtonText: "Cancelar", width: 560,
      preConfirm: function () {
        try { return JSON.parse(document.getElementById("swalPayload").value); } catch (e) { Swal.showValidationMessage("JSON inválido: " + e.message); return false; }
      }
    }).then(function (res) {
      var payload = res.value;
      if (!payload) return;
      $(".preloader").fadeIn();
      fnMD.llamar("POST", "/api/v1/bus/dlq/reprocesar/" + id, { payload: payload }, function (r) {
        $(".preloader").fadeOut();
        if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); dlq(); return; }
        Swal.fire(r.mensajeRespuesta, "", r.mensaje && r.mensaje.estado == "REPROCESADO" ? "success" : "warning");
        dlq(); metricas();
      });
    });
  }

  function descartar(id) {
    Swal.fire({ title: "Descartar mensaje N° " + id, input: "text", inputPlaceholder: "Motivo (opcional)", showCancelButton: true, confirmButtonText: "Descartar", cancelButtonText: "Cancelar" })
      .then(function (res) {
        if (!res.isConfirmed && res.value === undefined) return;
        fnMD.llamar("POST", "/api/v1/bus/dlq/descartar/" + id, { motivo: res.value || "" }, function (r) {
          if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); return; }
          aviso("success", "Mensaje N° " + id + " descartado");
          dlq(); metricas();
        });
      });
  }

  //-- ============ Trazabilidad ============
  function traza(traceId) {
    traceId = String(traceId || "").trim();
    if (!traceId) return;
    $("#txtTrace").val(traceId);
    fnMD.llamar("GET", "/api/v1/audit/traza/" + encodeURIComponent(traceId), null, function (r) {
      if (r.codigoRespuesta != "01") { fnCommon.mostrarError(r); return; }
      var items = [];
      (r.eventos || []).forEach(function (e) {
        items.push({ fecha: e.fecha, titulo: e.evento + (e.operacion ? " · " + e.operacion : ""), detalle: resumenEvento(e), error: e.evento == "BUS_RECHAZO" || e.evento == "DLQ", ms: e.tiempoMs });
      });
      (r.llamadasExternas || []).forEach(function (l) {
        items.push({ fecha: l.fecha, titulo: l.servicio + " · " + l.operacion + " (" + l.protocolo + ")", detalle: "Parámetro " + (l.parametro || "-") + " · HTTP " + (l.estadoHttp || "-") + " · " + l.intentos + " intento(s) · " + (l.mensaje || ""), error: !l.exito, ms: l.tiempoMs });
      });
      items.sort(function (x, y) { return new Date(x.fecha) - new Date(y.fecha); });
      var html = "<div class='row'><div class='col-lg-7'>";
      html += items.length ? "<ul class='md-traza'>" + items.map(function (it) {
        return "<li" + (it.error ? " class='md-error'" : "") + ">" + (it.ms != null ? "<span class='md-ms'>" + fnMD.ms(it.ms) + "</span>" : "") +
          "<div class='md-paso'>" + esc(it.titulo) + "</div><div class='md-detalle'>" + fnCommon.formatoFecha(it.fecha, true) + (it.detalle ? " · " + esc(it.detalle) : "") + "</div></li>";
      }).join("") + "</ul>" : "<div class='md-vacio'><i class='fas fa-search'></i>No hay eventos con ese Trace ID</div>";
      html += "</div><div class='col-lg-5'>";
      html += "<div class='md-ayuda mb-1'>Análisis generados</div>" + ((r.analisis || []).length ? "<table class='table table-sm md-tabla-dl mb-3'><tbody>" + r.analisis.map(function (a) {
        return "<tr><td><a href='analisis-zona.html?id=" + a.idAnalisisZona + "'>N° " + a.idAnalisisZona + "</a> " + esc(a.nombreZona) + "</td><td>" + (a.indiceAtractivo != null ? num(a.indiceAtractivo, 1) : "-") + "</td></tr>";
      }).join("") + "</tbody></table>" : "<p class='md-ayuda'>Ninguno</p>");
      html += "<div class='md-ayuda mb-1'>Mensajes en la DLQ</div>" + ((r.dlq || []).length ? "<table class='table table-sm md-tabla-dl mb-0'><tbody>" + r.dlq.map(function (d) {
        return "<tr><td>N° " + d.idBusDlq + " · " + esc(NOMBRE_MOTIVO[d.motivo] || d.motivo) + "</td><td><span class='badge badge-" + (COLOR_ESTADO[d.estado] || "light") + "'>" + esc(d.estado) + "</span></td></tr>";
      }).join("") + "</tbody></table>" : "<p class='md-ayuda mb-0'>Ninguno</p>");
      html += "</div></div>";
      $("#cajaTraza").html(html);
      $("html, body").animate({ scrollTop: $("#cajaTraza").offset().top - 120 }, 300);
    });
  }

  function resumenEvento(e) {
    var d = e.detalle || {};
    switch (e.evento) {
      case "BUS_ENTRADA": return (d.metodo || "") + " " + (d.ruta || "") + (d.canalCliente ? " · X-Channel " + d.canalCliente : "");
      case "BUS_CANONICO": return "Formato " + (d.formatoOrigen || "-") + " → CDM · UBIGEO " + (d.ubigeo || "-") + " · canal " + (d.canal || "-");
      case "BUS_SALIDA": return (e.estado || "") + (e.canal ? " · " + e.canal : "") + (e.backend ? " · " + e.backend : "") + (d.idAnalisisZona ? " · análisis N° " + d.idAnalisisZona : "");
      case "BUS_RECHAZO": return d.mensaje || "";
      default: return typeof d == "object" ? JSON.stringify(d).substring(0, 140) : String(d);
    }
  }

  function aviso(icono, texto) {
    Swal.fire({ toast: true, position: "top-end", icon: icono, title: texto, showConfirmButton: false, timer: 2500 });
  }

  return { iniciar: iniciar, traza: traza };
}();
