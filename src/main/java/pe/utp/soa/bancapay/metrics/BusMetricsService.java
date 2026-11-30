package pe.utp.soa.bancapay.metrics;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Control Operacional y KPIs Diagnosticos del Servicio Bus (Slide 19):
 * 1. Incoming Messages
 * 2. Outgoing Messages
 * 3. Deadlettered Messages (DLQ)
 * 4. Operation Duration (Latencia promedio en ms)
 */
@Service
public class BusMetricsService {

    private final AtomicLong incomingMessages = new AtomicLong(0);
    private final AtomicLong outgoingMessages = new AtomicLong(0);
    private final AtomicLong deadletteredMessages = new AtomicLong(0);
    private final AtomicLong totalDurationMs = new AtomicLong(0);
    private final List<Map<String, Object>> dlqStore = Collections.synchronizedList(new ArrayList<>());

    public void incrementIncoming() {
        incomingMessages.incrementAndGet();
    }

    public void recordOutgoing(long durationMs) {
        outgoingMessages.incrementAndGet();
        totalDurationMs.addAndGet(Math.max(0, durationMs));
    }

    public void recordDeadLetter(String traceId, String reason, Object originalPayload) {
        deadletteredMessages.incrementAndGet();
        Map<String, Object> dlqItem = new LinkedHashMap<>();
        dlqItem.put("timestamp", Instant.now().toString());
        dlqItem.put("trace_id", traceId);
        dlqItem.put("reason", reason);
        dlqItem.put("originalPayload", originalPayload);
        dlqStore.add(dlqItem);
    }

    public Map<String, Object> snapshot() {
        long out = outgoingMessages.get();
        double avgMs = out == 0 ? 0.0 : (double) totalDurationMs.get() / out;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("incomingMessages", incomingMessages.get());
        m.put("outgoingMessages", out);
        m.put("deadletteredMessages", deadletteredMessages.get());
        m.put("avgDurationMs", Math.round(avgMs * 100.0) / 100.0);
        return m;
    }

    public List<Map<String, Object>> getDlqMessages() {
        synchronized (dlqStore) {
            return new ArrayList<>(dlqStore);
        }
    }

    public void resetForTest() {
        incomingMessages.set(0);
        outgoingMessages.set(0);
        deadletteredMessages.set(0);
        totalDurationMs.set(0);
        dlqStore.clear();
    }
}
