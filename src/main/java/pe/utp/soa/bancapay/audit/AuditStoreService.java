package pe.utp.soa.bancapay.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Almacen inmutable de auditoria (Wire Tap + SWIFT CSP 6.4 / OpenTelemetry Log Bridge).
 */
@Service
public class AuditStoreService {

    private final ObjectMapper mapper = new ObjectMapper();
    private final List<Map<String, Object>> recentEvents = Collections.synchronizedList(new ArrayList<>());

    @Value("${bancapay.audit.log-file:logs/audit-log.jsonl}")
    private String logFilePath;

    public void recordEvent(String eventType, String traceId, String spanId, String destination,
                            String riskLevel, String backendTarget, Object details) {
        Map<String, Object> record = new LinkedHashMap<>();
        record.put("timestamp", Instant.now().toString());
        record.put("eventType", eventType);
        record.put("trace_id", traceId);
        record.put("span_id", spanId);
        record.put("messaging.system", "bancapay-servicebus");
        record.put("messaging.destination", destination);
        record.put("riskLevel", riskLevel);
        record.put("backendTarget", backendTarget);
        record.put("details", details);

        recentEvents.add(record);
        if (recentEvents.size() > 100) {
            recentEvents.remove(0);
        }

        try {
            Path p = Path.of(logFilePath);
            if (p.getParent() != null) {
                Files.createDirectories(p.getParent());
            }
            String line = mapper.writeValueAsString(record) + System.lineSeparator();
            Files.writeString(p, line, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException e) {
            throw new RuntimeException("Error escribiendo registro de auditoria inmutable", e);
        }
    }

    public List<Map<String, Object>> getRecentEvents() {
        synchronized (recentEvents) {
            return new ArrayList<>(recentEvents);
        }
    }

    public void clearForTest() {
        recentEvents.clear();
    }
}
