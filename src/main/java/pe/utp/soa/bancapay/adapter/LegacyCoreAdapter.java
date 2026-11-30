package pe.utp.soa.bancapay.adapter;

import org.springframework.stereotype.Component;
import pe.utp.soa.bancapay.model.CanonicalPayment;
import pe.utp.soa.bancapay.port.PaymentBackendPort;

import java.time.Instant;

/**
 * Adaptador de salida hacia el Core Bancario On-Premises (Legacy).
 */
@Component("legacyCoreAdapter")
public class LegacyCoreAdapter implements PaymentBackendPort {

    @Override
    public String backendName() {
        return "LEGACY-ONPREM-CORE";
    }

    @Override
    public CanonicalPayment execute(CanonicalPayment payment) {
        payment.setBackendTarget(backendName());
        payment.setProcessedAt(Instant.now().toString());
        payment.setStatus("PROCESSED_ONPREM");
        return payment;
    }
}
