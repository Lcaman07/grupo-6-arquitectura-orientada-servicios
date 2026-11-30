package pe.utp.soa.bancapay.model;

/**
 * Contrato de entrada heterogeneo (formato del cliente / canal legacy).
 */
public class LegacyPaymentRequest {
    private String cuentaOrigen;
    private String cuentaDestino;
    private double monto;
    private String moneda; // PEN o USD
    private String tipo;   // LOCAL o INTERBANCARIO

    public LegacyPaymentRequest() {}

    public LegacyPaymentRequest(String cuentaOrigen, String cuentaDestino, double monto, String moneda, String tipo) {
        this.cuentaOrigen = cuentaOrigen;
        this.cuentaDestino = cuentaDestino;
        this.monto = monto;
        this.moneda = moneda;
        this.tipo = tipo;
    }

    public String getCuentaOrigen() { return cuentaOrigen; }
    public void setCuentaOrigen(String cuentaOrigen) { this.cuentaOrigen = cuentaOrigen; }

    public String getCuentaDestino() { return cuentaDestino; }
    public void setCuentaDestino(String cuentaDestino) { this.cuentaDestino = cuentaDestino; }

    public double getMonto() { return monto; }
    public void setMonto(double monto) { this.monto = monto; }

    public String getMoneda() { return moneda; }
    public void setMoneda(String moneda) { this.moneda = moneda; }

    public String getTipo() { return tipo; }
    public void setTipo(String tipo) { this.tipo = tipo; }
}
