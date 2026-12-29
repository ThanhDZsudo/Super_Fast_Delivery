package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "shipment_legs")
public class ShipmentLegEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "order_id", nullable = false, length = 64)
    private String orderId;
    @Column(name = "waybill_code", nullable = false, length = 40)
    private String waybillCode;
    @Column(name = "leg_sequence", nullable = false)
    private int legSequence;
    @Column(name = "leg_type", nullable = false, length = 32)
    private String legType;
    @Column(name = "from_province_id", nullable = false, length = 64)
    private String fromProvinceId;
    @Column(name = "to_province_id", nullable = false, length = 64)
    private String toProvinceId;
    @Column(name = "from_label", nullable = false, length = 200)
    private String fromLabel;
    @Column(name = "to_label", nullable = false, length = 200)
    private String toLabel;
    @Column(length = 120)
    private String district;
    @Column(name = "hub_id", length = 64)
    private String hubId;
    @Column(name = "driver_id", length = 64)
    private String driverId;
    @Column(name = "manifest_id", length = 64)
    private String manifestId;
    @Column(nullable = false, length = 32)
    private String status;
    @Column(name = "selected_route_name", length = 160)
    private String selectedRouteName;
    @Column(name = "selected_distance_km")
    private Double selectedDistanceKm;
    @Column(name = "selected_eta_minutes")
    private Integer selectedEtaMinutes;
    @Column(name = "accepted_at", length = 48)
    private String acceptedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getWaybillCode() { return waybillCode; }
    public void setWaybillCode(String waybillCode) { this.waybillCode = waybillCode; }
    public int getLegSequence() { return legSequence; }
    public void setLegSequence(int legSequence) { this.legSequence = legSequence; }
    public String getLegType() { return legType; }
    public void setLegType(String legType) { this.legType = legType; }
    public String getFromProvinceId() { return fromProvinceId; }
    public void setFromProvinceId(String fromProvinceId) { this.fromProvinceId = fromProvinceId; }
    public String getToProvinceId() { return toProvinceId; }
    public void setToProvinceId(String toProvinceId) { this.toProvinceId = toProvinceId; }
    public String getFromLabel() { return fromLabel; }
    public void setFromLabel(String fromLabel) { this.fromLabel = fromLabel; }
    public String getToLabel() { return toLabel; }
    public void setToLabel(String toLabel) { this.toLabel = toLabel; }
    public String getDistrict() { return district; }
    public void setDistrict(String district) { this.district = district; }
    public String getHubId() { return hubId; }
    public void setHubId(String hubId) { this.hubId = hubId; }
    public String getDriverId() { return driverId; }
    public void setDriverId(String driverId) { this.driverId = driverId; }
    public String getManifestId() { return manifestId; }
    public void setManifestId(String manifestId) { this.manifestId = manifestId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSelectedRouteName() { return selectedRouteName; }
    public void setSelectedRouteName(String selectedRouteName) { this.selectedRouteName = selectedRouteName; }
    public Double getSelectedDistanceKm() { return selectedDistanceKm; }
    public void setSelectedDistanceKm(Double selectedDistanceKm) { this.selectedDistanceKm = selectedDistanceKm; }
    public Integer getSelectedEtaMinutes() { return selectedEtaMinutes; }
    public void setSelectedEtaMinutes(Integer selectedEtaMinutes) { this.selectedEtaMinutes = selectedEtaMinutes; }
    public String getAcceptedAt() { return acceptedAt; }
    public void setAcceptedAt(String acceptedAt) { this.acceptedAt = acceptedAt; }
}
