package pe.utp.soa.bancapay.controller;

import org.apache.camel.Exchange;
import org.apache.camel.ProducerTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import pe.utp.soa.bancapay.audit.AuditStoreService;
import pe.utp.soa.bancapay.metrics.BusMetricsService;
import pe.utp.soa.bancapay.model.LegacyPaymentRequest;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * API Gateway Perimetral versionado (/api/v1/) y sin estado (Stateless).
 */
@RestController
@RequestMapping("/api/v1")
public class PaymentGatewayController {

    private final ProducerTemplate producerTemplate;
    private final BusMetricsService metricsService;
    private final AuditStoreService auditStoreService;

    public PaymentGatewayController(
            ProducerTemplate producerTemplate,
            BusMetricsService metricsService,
            AuditStoreService auditStoreService) {
        this.producerTemplate = producerTemplate;
        this.metricsService = metricsService;
        this.auditStoreService = auditStoreService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("service", "bancapay-bus");
        res.put("status", "UP");
        res.put("timestamp", Instant.now().toString());
        return res;
    }

    @PostMapping("/payments")
    public ResponseEntity<Object> submitPayment(
            @RequestBody LegacyPaymentRequest request,
            @RequestHeader(value = "traceparent", required = false) String traceparent,
            @RequestHeader(value = "X-Channel", required = false) String xChannel) {

        Exchange result = producerTemplate.request("direct:vetro-payment-bus", exchange -> {
            exchange.getIn().setBody(request);
            if (traceparent != null) {
                exchange.getIn().setHeader("traceparent", traceparent);
            }
            if (xChannel != null) {
                exchange.getIn().setHeader("X-Channel", xChannel);
            }
        });

        HttpHeaders headers = new HttpHeaders();
        String propagatedTp = result.getIn().getHeader("traceparent", String.class);
        if (propagatedTp != null) {
            headers.add("traceparent", propagatedTp);
        }

        Boolean dlqRouted = result.getProperty("dlqRouted", Boolean.FALSE, Boolean.class);
        if (Boolean.TRUE.equals(dlqRouted)) {
            Map<String, Object> errorBody = new LinkedHashMap<>();
            errorBody.put("status", "ROUTED_TO_DLQ");
            errorBody.put("reason", result.getProperty("dlqReason", String.class));
            errorBody.put("traceId", result.getProperty("traceId", String.class));
            return new ResponseEntity<>(errorBody, headers, HttpStatus.UNPROCESSABLE_ENTITY);
        }

        return new ResponseEntity<>(result.getIn().getBody(), headers, HttpStatus.OK);
    }

    @GetMapping("/bus/metrics")
    public Map<String, Object> busMetrics() {
        return metricsService.snapshot();
    }

    @GetMapping("/bus/dlq")
    public List<Map<String, Object>> inspectDlq() {
        return metricsService.getDlqMessages();
    }

    @GetMapping("/audit/logs")
    public List<Map<String, Object>> inspectAuditLogs() {
        return auditStoreService.getRecentEvents();
    }
}
