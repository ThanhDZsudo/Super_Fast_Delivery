package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "cod_settlements")
public class CodSettlementEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "settlement_code", nullable = false, unique = true, length = 40)
    private String settlementCode;
    @Column(name = "customer_id", nullable = false, length = 64)
    private String customerId;
    @Column(name = "customer_name", nullable = false, length = 120)
    private String customerName;
    @Column(name = "cutoff_date", nullable = false, length = 32)
    private String cutoffDate;
    @Column(name = "gross_cod_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal grossCodAmount;
    @Column(name = "total_fee_deducted", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalFeeDeducted;
    @Column(name = "net_payout_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal netPayoutAmount;
    @Column(name = "bank_account", nullable = false, length = 120)
    private String bankAccount;
    @Column(name = "bank_ref", nullable = false, length = 64)
    private String bankRef;
    @Column(nullable = false, length = 24)
    private String status;
    @Column(name = "settled_by", nullable = false, length = 120)
    private String settledBy;
    @Column(name = "settled_at", nullable = false, length = 48)
    private String settledAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSettlementCode() { return settlementCode; }
    public void setSettlementCode(String settlementCode) { this.settlementCode = settlementCode; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCutoffDate() { return cutoffDate; }
    public void setCutoffDate(String cutoffDate) { this.cutoffDate = cutoffDate; }
    public BigDecimal getGrossCodAmount() { return grossCodAmount; }
    public void setGrossCodAmount(BigDecimal grossCodAmount) { this.grossCodAmount = grossCodAmount; }
    public BigDecimal getTotalFeeDeducted() { return totalFeeDeducted; }
    public void setTotalFeeDeducted(BigDecimal totalFeeDeducted) { this.totalFeeDeducted = totalFeeDeducted; }
    public BigDecimal getNetPayoutAmount() { return netPayoutAmount; }
    public void setNetPayoutAmount(BigDecimal netPayoutAmount) { this.netPayoutAmount = netPayoutAmount; }
    public String getBankAccount() { return bankAccount; }
    public void setBankAccount(String bankAccount) { this.bankAccount = bankAccount; }
    public String getBankRef() { return bankRef; }
    public void setBankRef(String bankRef) { this.bankRef = bankRef; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSettledBy() { return settledBy; }
    public void setSettledBy(String settledBy) { this.settledBy = settledBy; }
    public String getSettledAt() { return settledAt; }
    public void setSettledAt(String settledAt) { this.settledAt = settledAt; }
}
