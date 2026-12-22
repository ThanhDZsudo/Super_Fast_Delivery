package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "pricing_rules")
public class PricingRuleEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(nullable = false, unique = true, length = 32)
    private String code;
    @Column(name = "pricing_model", nullable = false, length = 32)
    private String pricingModel;
    @Column(name = "zone_type", nullable = false, length = 32)
    private String zoneType;
    @Column(name = "vehicle_type", nullable = false, length = 32)
    private String vehicleType;
    @Column(name = "min_unit", nullable = false)
    private double minUnit;
    @Column(name = "max_unit", nullable = false)
    private double maxUnit;
    @Column(name = "base_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal basePrice;
    @Column(name = "step_unit", nullable = false)
    private double stepUnit;
    @Column(name = "step_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal stepPrice;
    @Column(name = "volumetric_divisor", nullable = false)
    private int volumetricDivisor = 4000;
    @Column(nullable = false)
    private boolean active = true;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getPricingModel() { return pricingModel; }
    public void setPricingModel(String pricingModel) { this.pricingModel = pricingModel; }
    public String getZoneType() { return zoneType; }
    public void setZoneType(String zoneType) { this.zoneType = zoneType; }
    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public double getMinUnit() { return minUnit; }
    public void setMinUnit(double minUnit) { this.minUnit = minUnit; }
    public double getMaxUnit() { return maxUnit; }
    public void setMaxUnit(double maxUnit) { this.maxUnit = maxUnit; }
    public BigDecimal getBasePrice() { return basePrice; }
    public void setBasePrice(BigDecimal basePrice) { this.basePrice = basePrice; }
    public double getStepUnit() { return stepUnit; }
    public void setStepUnit(double stepUnit) { this.stepUnit = stepUnit; }
    public BigDecimal getStepPrice() { return stepPrice; }
    public void setStepPrice(BigDecimal stepPrice) { this.stepPrice = stepPrice; }
    public int getVolumetricDivisor() { return volumetricDivisor; }
    public void setVolumetricDivisor(int volumetricDivisor) { this.volumetricDivisor = volumetricDivisor; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
