package pe.utp.soa.bancapay.adapter;

import org.springframework.stereotype.Component;
import pe.utp.soa.bancapay.model.CanonicalPayment;
import pe.utp.soa.bancapay.port.PaymentBackendPort;

import java.time.Instant;

/**
 * Adaptador de salida hacia el Servicio Administrado en la Nube (iPaaS / Cloud Service Bus).
 */
@Component("cloudIpaasAdapter")
public class CloudIpaasAdapter implements PaymentBackendPort {

    @Override
    public String backendName() {
        return "CLOUD-IPAAS-SERVICEBUS";
    }

    @Override
    public CanonicalPayment execute(CanonicalPayment payment) {
        payment.setBackendTarget(backendName());
        payment.setProcessedAt(Instant.now().toString());
        payment.setStatus("PROCESSED_CLOUD");
        return payment;
    }
}
