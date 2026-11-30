package pe.utp.soa.bancapay.route;

import org.apache.camel.Exchange;
import org.apache.camel.builder.RouteBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import pe.utp.soa.bancapay.audit.AuditStoreService;
import pe.utp.soa.bancapay.audit.TraceContextUtil;
import pe.utp.soa.bancapay.metrics.BusMetricsService;
import pe.utp.soa.bancapay.model.CanonicalPayment;
import pe.utp.soa.bancapay.model.LegacyPaymentRequest;
import pe.utp.soa.bancapay.port.PaymentBackendPort;

import java.util.UUID;

/**
 * PROYECTO BASE (STARTER) - LABORATORIO SEMANA 16 UTP
 * Complete los bloques marcados con TODO siguiendo la Guia de Laboratorio (80 minutos).
 */
@Component
public class BancaPayBusRoute extends RouteBuilder {

    private static final Logger log = LoggerFactory.getLogger(BancaPayBusRoute.class);

    private final PaymentBackendPort legacyAdapter;
    private final PaymentBackendPort cloudAdapter;
    private final AuditStoreService auditStore;
    private final BusMetricsService metrics;

    public BancaPayBusRoute(
            @Qualifier("legacyCoreAdapter") PaymentBackendPort legacyAdapter,
            @Qualifier("cloudIpaasAdapter") PaymentBackendPort cloudAdapter,
            AuditStoreService auditStore,
            BusMetricsService metrics) {
        this.legacyAdapter = legacyAdapter;
        this.cloudAdapter = cloudAdapter;
        this.auditStore = auditStore;
        this.metrics = metrics;
    }

   @Override
    public void configure() {

        // TODO [BLOQUE 2 - DLQ]: Configurar errorHandler con deadLetterChannel("direct:dlq"),
        // 2 reintentos (maximumRedeliveries(2)), retardo 50 ms y useOriginalMessage().
        errorHandler(deadLetterChannel("direct:dlq")
            .maximumRedeliveries(2)
            .redeliveryDelay(50)
            .useOriginalMessage());

        from("direct:vetro-payment-bus")
            .routeId("vetro-payment-bus")
            // TODO [BLOQUE 3 - AUDITORIA W3C]:
            // 1) Llamar a metrics.incrementIncoming() y guardar startTimeMs en una propiedad del exchange.
            // 2) Leer cabecera "traceparent", invocar TraceContextUtil.parseOrGenerate(...)
            //    y guardar traceId, spanId y la nueva cabecera "traceparent".
            .process(exchange -> {
                metrics.incrementIncoming();
                exchange.setProperty("startTimeMs", System.currentTimeMillis());

                String incomingTp = exchange.getIn().getHeader("traceparent", String.class);
                String[] ctx = TraceContextUtil.parseOrGenerate(incomingTp);

                exchange.setProperty("traceId", ctx[0]);
                exchange.setProperty("spanId", ctx[1]);
                exchange.getIn().setHeader("traceparent", ctx[2]);
            })
            // TODO [BLOQUE 2 - V (VALIDATE)]:
            // Validar que cuentaOrigen no sea nula/vacia y que monto > 0.
            // Si no cumple, lanzar IllegalArgumentException para activar la DLQ.
            .process(exchange -> {
                LegacyPaymentRequest req = exchange.getIn().getBody(LegacyPaymentRequest.class);
                if (req == null || req.getCuentaOrigen() == null || req.getCuentaOrigen().isBlank()
                     || req.getMonto() <= 0) {   
                    throw new IllegalArgumentException("Validacion fallida: cuentaOrigen obligatoria y monto debe ser mayor a 0");
                }
            })
            // TODO [BLOQUE 2 - E (ENRICH) y T (TRANSFORM -> CDM)]:
            // 1) Determinar moneda (PEN por defecto) y exchangeRate (3.75 si USD, 1.00 si PEN).
            // 2) Construir y asignar el objeto CanonicalPayment en exchange.getIn().setBody(cdm).
           .process(exchange -> {
                LegacyPaymentRequest req = exchange.getIn().getBody(LegacyPaymentRequest.class);
                String moneda = (req.getMoneda() == null || req.getMoneda().isBlank())
                        ? "PEN" : req.getMoneda().trim().toUpperCase();
                double exchangeRate = "USD".equals(moneda) ? 3.75 : 1.00;
                double amountPen = req.getMonto() * exchangeRate;

                CanonicalPayment cdm = new CanonicalPayment();
                cdm.setPaymentId("PAY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
                cdm.setSourceAccount(req.getCuentaOrigen());
                cdm.setTargetAccount(req.getCuentaDestino());
                cdm.setOriginalAmount(req.getMonto());
                cdm.setCurrency(moneda);
                cdm.setExchangeRate(exchangeRate);
                cdm.setAmountPen(amountPen);
                cdm.setChannelType(req.getTipo() != null ? req.getTipo().trim().toUpperCase() : "LOCAL");
                cdm.setRiskLevel("STANDARD");
                cdm.setTraceId(exchange.getProperty("traceId", String.class));
                cdm.setSpanId(exchange.getProperty("spanId", String.class));

                exchange.getIn().setBody(cdm);
            })
            // TODO [BLOQUE 2 - R (CONTENT-BASED ROUTER)]:
            // Agregar .choice().when(simple("${body.amountPen} >= 10000")) -> direct:canal-auditoria-reforzada
            // .otherwise() -> direct:canal-estandar .end()
            // TODO [BLOQUE 4 - O (OPERATE / STRANGLER FIG)]:
            // Redirigir a direct:strangler-gateway
           .choice()
                .when(simple("${body.amountPen} >= 10000"))
                    .to("direct:canal-auditoria-reforzada")
                .otherwise()
                    .to("direct:canal-estandar")
            .end()
            .to("direct:strangler-gateway")
            .wireTap("direct:audit-wiretap")
            .process(exchange -> {
                long start = exchange.getProperty("startTimeMs", Long.class);
                metrics.recordOutgoing(System.currentTimeMillis() - start);
            });
            // TODO [BLOQUE 3 - WIRE TAP + KPI OUTGOING]:
            // 1) Invocar .wireTap("direct:audit-wiretap")
            // 2) Calcular duracion y llamar a metrics.recordOutgoing(elapsed)

        // Canales CBR listos para invocar desde el Content-Based Router
        from("direct:canal-auditoria-reforzada")
            .routeId("canal-auditoria-reforzada")
            .process(exchange -> {
                CanonicalPayment cdm = exchange.getIn().getBody(CanonicalPayment.class);
                cdm.setRiskLevel("HIGH");
                exchange.setProperty("destinationQueue", "payments.high-value.priority.queue");
            });

        from("direct:canal-estandar")
            .routeId("canal-estandar")
            .process(exchange -> {
                CanonicalPayment cdm = exchange.getIn().getBody(CanonicalPayment.class);
                cdm.setRiskLevel("STANDARD");
                exchange.setProperty("destinationQueue", "payments.standard.queue");
            });

        // TODO [BLOQUE 4 - PATRON STRANGLER FIG + HEXAGONAL]:
        // Seleccionar cloudAdapter si cabecera X-Channel == "cloud" o channelType == "INTERBANCARIO";
        // en caso contrario usar legacyAdapter.
        from("direct:strangler-gateway")
            .routeId("strangler-gateway")
            .process(exchange -> {
                CanonicalPayment cdm = exchange.getIn().getBody(CanonicalPayment.class);
                String xChannel = exchange.getIn().getHeader("X-Channel", String.class);
                CanonicalPayment result;
                if ("cloud".equalsIgnoreCase(xChannel) || "INTERBANCARIO".equalsIgnoreCase(cdm.getChannelType())) {
                    result = cloudAdapter.execute(cdm);
                } else {
                    result = legacyAdapter.execute(cdm);
                }
                exchange.getIn().setBody(result);
            });

        // TODO [BLOQUE 3 - WIRE TAP AUDITORIA]:
        from("direct:audit-wiretap")
            .routeId("audit-wiretap")
            .process(exchange -> {
                CanonicalPayment cdm = exchange.getIn().getBody(CanonicalPayment.class);
                String dest = exchange.getProperty("destinationQueue", "payments.queue", String.class);
                auditStore.recordEvent("PAYMENT_PROCESSED", cdm.getTraceId(), cdm.getSpanId(),
                        dest, cdm.getRiskLevel(), cdm.getBackendTarget(), cdm);
            });

        // TODO [BLOQUE 2 - DEAD LETTER QUEUE]:
        from("direct:dlq")
            .routeId("dead-letter-queue")
            .process(exchange -> {
                Exception cause = exchange.getProperty(Exchange.EXCEPTION_CAUGHT, Exception.class);
                String reason = cause != null ? cause.getMessage() : "Error desconocido";
                String traceId = exchange.getProperty("traceId", "unknown", String.class);
                String spanId = exchange.getProperty("spanId", "unknown", String.class);
                metrics.recordDeadLetter(traceId, reason, exchange.getIn().getBody());
                auditStore.recordEvent("DLQ_ISOLATED", traceId, spanId,
                        "payments.dead-letter.queue", "ERROR", "DLQ", reason);
                exchange.setProperty("dlqRouted", Boolean.TRUE);
                exchange.setProperty("dlqReason", reason);
            });
    }
}
