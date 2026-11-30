package pe.utp.soa.bancapay.audit;

import java.security.SecureRandom;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Utilidad para el estandar W3C Trace Context (OpenTelemetry):
 * traceparent = version(2hex)-trace_id(32hex)-parent_id(16hex)-trace_flags(2hex)
 */
public final class TraceContextUtil {

    private static final Pattern W3C_PATTERN =
            Pattern.compile("^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$", Pattern.CASE_INSENSITIVE);
    private static final SecureRandom RANDOM = new SecureRandom();

    private TraceContextUtil() {}

    public static String[] parseOrGenerate(String incomingTraceparent) {
        String traceId;
        if (incomingTraceparent != null) {
            Matcher m = W3C_PATTERN.matcher(incomingTraceparent.trim());
            if (m.matches()) {
                traceId = m.group(2).toLowerCase();
            } else {
                traceId = randomHex(32);
            }
        } else {
            traceId = randomHex(32);
        }
        String newSpanId = randomHex(16);
        String nextTraceparent = "00-" + traceId + "-" + newSpanId + "-01";
        return new String[]{traceId, newSpanId, nextTraceparent};
    }

    private static String randomHex(int length) {
        byte[] bytes = new byte[length / 2];
        RANDOM.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(length);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}
