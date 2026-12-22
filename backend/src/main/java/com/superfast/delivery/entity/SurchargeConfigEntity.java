package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "surcharge_configs")
public class SurchargeConfigEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "config_key", nullable = false, unique = true, length = 48)
    private String configKey;
    @Column(nullable = false, length = 160)
    private String label;
    @Column(nullable = false, length = 32)
    private String category;
    @Column(name = "config_value", nullable = false)
    private double configValue;
    @Column(name = "min_fee", precision = 15, scale = 2)
    private BigDecimal minFee;
    @Column(nullable = false, length = 24)
    private String unit;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getConfigKey() { return configKey; }
    public void setConfigKey(String configKey) { this.configKey = configKey; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public double getConfigValue() { return configValue; }
    public void setConfigValue(double configValue) { this.configValue = configValue; }
    public BigDecimal getMinFee() { return minFee; }
    public void setMinFee(BigDecimal minFee) { this.minFee = minFee; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
}
