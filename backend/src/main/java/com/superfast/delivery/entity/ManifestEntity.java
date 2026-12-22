package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "manifests")
public class ManifestEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "manifest_code", nullable = false, unique = true, length = 40)
    private String manifestCode;
    @Column(name = "origin_hub_id", nullable = false, length = 64)
    private String originHubId;
    @Column(name = "dest_hub_id", nullable = false, length = 64)
    private String destHubId;
    @Column(name = "origin_province_id", nullable = false, length = 64)
    private String originProvinceId;
    @Column(name = "dest_province_id", nullable = false, length = 64)
    private String destProvinceId;
    @Column(name = "driver_id", nullable = false, length = 64)
    private String driverId;
    @Column(name = "driver_name", nullable = false, length = 120)
    private String driverName;
    @Column(name = "vehicle_plate", nullable = false, length = 32)
    private String vehiclePlate;
    @Column(name = "vehicle_type", nullable = false, length = 32)
    private String vehicleType;
    @Column(name = "max_weight_kg", nullable = false)
    private double maxWeightKg;
    @Column(name = "max_volume_cbm", nullable = false)
    private double maxVolumeCbm;
    @Column(nullable = false, length = 32)
    private String status;
    @Column(name = "sealed_at", length = 48)
    private String sealedAt;
    @Column(name = "arrived_at", length = 48)
    private String arrivedAt;
    @Column(name = "created_at", nullable = false, length = 48)
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getManifestCode() { return manifestCode; }
    public void setManifestCode(String manifestCode) { this.manifestCode = manifestCode; }
    public String getOriginHubId() { return originHubId; }
    public void setOriginHubId(String originHubId) { this.originHubId = originHubId; }
    public String getDestHubId() { return destHubId; }
    public void setDestHubId(String destHubId) { this.destHubId = destHubId; }
    public String getOriginProvinceId() { return originProvinceId; }
    public void setOriginProvinceId(String originProvinceId) { this.originProvinceId = originProvinceId; }
    public String getDestProvinceId() { return destProvinceId; }
    public void setDestProvinceId(String destProvinceId) { this.destProvinceId = destProvinceId; }
    public String getDriverId() { return driverId; }
    public void setDriverId(String driverId) { this.driverId = driverId; }
    public String getDriverName() { return driverName; }
    public void setDriverName(String driverName) { this.driverName = driverName; }
    public String getVehiclePlate() { return vehiclePlate; }
    public void setVehiclePlate(String vehiclePlate) { this.vehiclePlate = vehiclePlate; }
    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public double getMaxWeightKg() { return maxWeightKg; }
    public void setMaxWeightKg(double maxWeightKg) { this.maxWeightKg = maxWeightKg; }
    public double getMaxVolumeCbm() { return maxVolumeCbm; }
    public void setMaxVolumeCbm(double maxVolumeCbm) { this.maxVolumeCbm = maxVolumeCbm; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSealedAt() { return sealedAt; }
    public void setSealedAt(String sealedAt) { this.sealedAt = sealedAt; }
    public String getArrivedAt() { return arrivedAt; }
    public void setArrivedAt(String arrivedAt) { this.arrivedAt = arrivedAt; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
