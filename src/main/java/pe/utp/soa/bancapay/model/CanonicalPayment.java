package pe.utp.soa.bancapay.model;

/**
 * Modelo Canonico de Datos (CDM) interno del Servicio Bus BancaPay.
 * Reduce las traducciones de N(N-1) a escala lineal 2N.
 */
public class CanonicalPayment {
    private String paymentId;
    private String sourceAccount;
    private String targetAccount;
    private double originalAmount;
    private String currency;
    private double exchangeRate;
    private double amountPen;
    private String channelType;   // LOCAL | INTERBANCARIO
    private String riskLevel;     // STANDARD | HIGH
    private String traceId;
    private String spanId;
    private String backendTarget; // LEGACY-ONPREM-CORE | CLOUD-IPAAS-SERVICEBUS
    private String processedAt;
    private String status;

    public String getPaymentId() { return paymentId; }
    public void setPaymentId(String paymentId) { this.paymentId = paymentId; }

    public String getSourceAccount() { return sourceAccount; }
    public void setSourceAccount(String sourceAccount) { this.sourceAccount = sourceAccount; }

    public String getTargetAccount() { return targetAccount; }
    public void setTargetAccount(String targetAccount) { this.targetAccount = targetAccount; }

    public double getOriginalAmount() { return originalAmount; }
    public void setOriginalAmount(double originalAmount) { this.originalAmount = originalAmount; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public double getExchangeRate() { return exchangeRate; }
    public void setExchangeRate(double exchangeRate) { this.exchangeRate = exchangeRate; }

    public double getAmountPen() { return amountPen; }
    public void setAmountPen(double amountPen) { this.amountPen = amountPen; }

    public String getChannelType() { return channelType; }
    public void setChannelType(String channelType) { this.channelType = channelType; }

    public String getRiskLevel() { return riskLevel; }
    public void setRiskLevel(String riskLevel) { this.riskLevel = riskLevel; }

    public String getTraceId() { return traceId; }
    public void setTraceId(String traceId) { this.traceId = traceId; }

    public String getSpanId() { return spanId; }
    public void setSpanId(String spanId) { this.spanId = spanId; }

    public String getBackendTarget() { return backendTarget; }
    public void setBackendTarget(String backendTarget) { this.backendTarget = backendTarget; }

    public String getProcessedAt() { return processedAt; }
    public void setProcessedAt(String processedAt) { this.processedAt = processedAt; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
