package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "invoices")
public class InvoiceEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "invoice_code", nullable = false, unique = true, length = 40)
    private String invoiceCode;
    @Column(name = "customer_id", nullable = false, length = 64)
    private String customerId;
    @Column(name = "period_label", nullable = false, length = 120)
    private String periodLabel;
    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;
    @Column(nullable = false, length = 24)
    private String status;
    @Column(name = "payment_gateway", length = 24)
    private String paymentGateway;
    @Column(name = "paid_at", length = 48)
    private String paidAt;
    @Column(name = "hmac_verified", nullable = false)
    private boolean hmacVerified;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getInvoiceCode() { return invoiceCode; }
    public void setInvoiceCode(String invoiceCode) { this.invoiceCode = invoiceCode; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getPeriodLabel() { return periodLabel; }
    public void setPeriodLabel(String periodLabel) { this.periodLabel = periodLabel; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getPaymentGateway() { return paymentGateway; }
    public void setPaymentGateway(String paymentGateway) { this.paymentGateway = paymentGateway; }
    public String getPaidAt() { return paidAt; }
    public void setPaidAt(String paidAt) { this.paidAt = paidAt; }
    public boolean isHmacVerified() { return hmacVerified; }
    public void setHmacVerified(boolean hmacVerified) { this.hmacVerified = hmacVerified; }
}
