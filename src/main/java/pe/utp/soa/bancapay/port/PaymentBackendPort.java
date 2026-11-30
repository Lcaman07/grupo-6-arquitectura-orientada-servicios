package pe.utp.soa.bancapay.port;

import pe.utp.soa.bancapay.model.CanonicalPayment;

/**
 * Puerto de Salida (Arquitectura Hexagonal).
 * Permite sustituir el backend Legacy por Cloud/iPaaS sin alterar la logica de dominio.
 */
public interface PaymentBackendPort {
    String backendName();
    CanonicalPayment execute(CanonicalPayment payment);
}
