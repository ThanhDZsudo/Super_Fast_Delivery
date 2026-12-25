package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "orders")
public class OrderEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "waybill_code", nullable = false, unique = true, length = 40)
    private String waybillCode;
    @Column(name = "customer_id", nullable = false, length = 64)
    private String customerId;
    @Column(name = "origin_province_id", nullable = false, length = 64)
    private String originProvinceId;
    @Column(name = "dest_province_id", nullable = false, length = 64)
    private String destProvinceId;
    @Column(name = "sender_name", nullable = false, length = 120)
    private String senderName;
    @Column(name = "sender_phone", nullable = false, length = 20)
    private String senderPhone;
    @Column(name = "sender_address", nullable = false, length = 255)
    private String senderAddress;
    @Column(name = "receiver_name", nullable = false, length = 120)
    private String receiverName;
    @Column(name = "receiver_phone", nullable = false, length = 20)
    private String receiverPhone;
    @Column(name = "receiver_address", nullable = false, length = 255)
    private String receiverAddress;
    @Column(name = "receiver_lat", nullable = false)
    private double receiverLat;
    @Column(name = "receiver_lng", nullable = false)
    private double receiverLng;
    @Column(name = "length_cm", nullable = false)
    private double lengthCm;
    @Column(name = "width_cm", nullable = false)
    private double widthCm;
    @Column(name = "height_cm", nullable = false)
    private double heightCm;
    @Column(name = "actual_weight_kg", nullable = false)
    private double actualWeightKg;
    @Column(name = "chargeable_weight_kg", nullable = false)
    private double chargeableWeightKg;
    @Column(name = "cargo_type", nullable = false, length = 32)
    private String cargoType;
    @Column(name = "service_speed", nullable = false, length = 32)
    private String serviceSpeed;
    @Column(name = "delivery_model", nullable = false, length = 32)
    private String deliveryModel;
    @Column(name = "fee_payer", nullable = false, length = 32)
    private String feePayer;
    @Column(name = "vehicle_type", nullable = false, length = 32)
    private String vehicleType;
    @Column(name = "pricing_model", nullable = false, length = 32)
    private String pricingModel;
    @Column(name = "zone_type", nullable = false, length = 32)
    private String zoneType;
    @Column(name = "standard_distance_km", nullable = false)
    private double standardDistanceKm;
    @Column(name = "declared_value", nullable = false, precision = 15, scale = 2)
    private BigDecimal declaredValue = BigDecimal.ZERO;
    @Column(name = "cod_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal codAmount = BigDecimal.ZERO;
    @Column(name = "total_shipping_fee", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalShippingFee = BigDecimal.ZERO;
    @Column(nullable = false, length = 32)
    private String status;
    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts;
    @Column(name = "cod_settlement_id", length = 64)
    private String codSettlementId;
    @Column(name = "eta_label", length = 80)
    private String etaLabel;
    @Column(name = "estimated_delivery_at", length = 48)
    private String estimatedDeliveryAt;
    @Column(name = "created_at", nullable = false, length = 48)
    private String createdAt;
    @Column(name = "updated_at", nullable = false, length = 48)
    private String updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getWaybillCode() { return waybillCode; }
    public void setWaybillCode(String waybillCode) { this.waybillCode = waybillCode; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getOriginProvinceId() { return originProvinceId; }
    public void setOriginProvinceId(String originProvinceId) { this.originProvinceId = originProvinceId; }
    public String getDestProvinceId() { return destProvinceId; }
    public void setDestProvinceId(String destProvinceId) { this.destProvinceId = destProvinceId; }
    public String getSenderName() { return senderName; }
    public void setSenderName(String senderName) { this.senderName = senderName; }
    public String getSenderPhone() { return senderPhone; }
    public void setSenderPhone(String senderPhone) { this.senderPhone = senderPhone; }
    public String getSenderAddress() { return senderAddress; }
    public void setSenderAddress(String senderAddress) { this.senderAddress = senderAddress; }
    public String getReceiverName() { return receiverName; }
    public void setReceiverName(String receiverName) { this.receiverName = receiverName; }
    public String getReceiverPhone() { return receiverPhone; }
    public void setReceiverPhone(String receiverPhone) { this.receiverPhone = receiverPhone; }
    public String getReceiverAddress() { return receiverAddress; }
    public void setReceiverAddress(String receiverAddress) { this.receiverAddress = receiverAddress; }
    public double getReceiverLat() { return receiverLat; }
    public void setReceiverLat(double receiverLat) { this.receiverLat = receiverLat; }
    public double getReceiverLng() { return receiverLng; }
    public void setReceiverLng(double receiverLng) { this.receiverLng = receiverLng; }
    public double getLengthCm() { return lengthCm; }
    public void setLengthCm(double lengthCm) { this.lengthCm = lengthCm; }
    public double getWidthCm() { return widthCm; }
    public void setWidthCm(double widthCm) { this.widthCm = widthCm; }
    public double getHeightCm() { return heightCm; }
    public void setHeightCm(double heightCm) { this.heightCm = heightCm; }
    public double getActualWeightKg() { return actualWeightKg; }
    public void setActualWeightKg(double actualWeightKg) { this.actualWeightKg = actualWeightKg; }
    public double getChargeableWeightKg() { return chargeableWeightKg; }
    public void setChargeableWeightKg(double chargeableWeightKg) { this.chargeableWeightKg = chargeableWeightKg; }
    public String getCargoType() { return cargoType; }
    public void setCargoType(String cargoType) { this.cargoType = cargoType; }
    public String getServiceSpeed() { return serviceSpeed; }
    public void setServiceSpeed(String serviceSpeed) { this.serviceSpeed = serviceSpeed; }
    public String getDeliveryModel() { return deliveryModel; }
    public void setDeliveryModel(String deliveryModel) { this.deliveryModel = deliveryModel; }
    public String getFeePayer() { return feePayer; }
    public void setFeePayer(String feePayer) { this.feePayer = feePayer; }
    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public String getPricingModel() { return pricingModel; }
    public void setPricingModel(String pricingModel) { this.pricingModel = pricingModel; }
    public String getZoneType() { return zoneType; }
    public void setZoneType(String zoneType) { this.zoneType = zoneType; }
    public double getStandardDistanceKm() { return standardDistanceKm; }
    public void setStandardDistanceKm(double standardDistanceKm) { this.standardDistanceKm = standardDistanceKm; }
    public BigDecimal getDeclaredValue() { return declaredValue; }
    public void setDeclaredValue(BigDecimal declaredValue) { this.declaredValue = declaredValue; }
    public BigDecimal getCodAmount() { return codAmount; }
    public void setCodAmount(BigDecimal codAmount) { this.codAmount = codAmount; }
    public BigDecimal getTotalShippingFee() { return totalShippingFee; }
    public void setTotalShippingFee(BigDecimal totalShippingFee) { this.totalShippingFee = totalShippingFee; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int failedAttempts) { this.failedAttempts = failedAttempts; }
    public String getCodSettlementId() { return codSettlementId; }
    public void setCodSettlementId(String codSettlementId) { this.codSettlementId = codSettlementId; }
    public String getEtaLabel() { return etaLabel; }
    public void setEtaLabel(String etaLabel) { this.etaLabel = etaLabel; }
    public String getEstimatedDeliveryAt() { return estimatedDeliveryAt; }
    public void setEstimatedDeliveryAt(String estimatedDeliveryAt) { this.estimatedDeliveryAt = estimatedDeliveryAt; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
