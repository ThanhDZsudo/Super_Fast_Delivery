package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "driver_profiles")
public class DriverProfileEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "user_id", nullable = false, unique = true, length = 64)
    private String userId;

    @Column(name = "home_province_id", nullable = false, length = 64)
    private String homeProvinceId;

    @Column(name = "home_hub_id", nullable = false, length = 64)
    private String homeHubId;

    @Column(name = "vehicle_type", nullable = false, length = 32)
    private String vehicleType;

    @Column(name = "plate_number", nullable = false, unique = true, length = 32)
    private String plateNumber;

    @Column(name = "license_number", nullable = false, length = 32)
    private String licenseNumber;

    @Column(name = "max_weight_kg", nullable = false)
    private double maxWeightKg;

    @Column(name = "max_volume_cbm", nullable = false)
    private double maxVolumeCbm;

    @Column(name = "is_available", nullable = false)
    private boolean available = true;

    @Column(name = "gplx_doc_name", length = 160)
    private String gplxDocName;

    @Column(name = "vehicle_doc_name", length = 160)
    private String vehicleDocName;

    @Column(name = "submitted_at", length = 40)
    private String submittedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getHomeProvinceId() { return homeProvinceId; }
    public void setHomeProvinceId(String homeProvinceId) { this.homeProvinceId = homeProvinceId; }
    public String getHomeHubId() { return homeHubId; }
    public void setHomeHubId(String homeHubId) { this.homeHubId = homeHubId; }
    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public String getPlateNumber() { return plateNumber; }
    public void setPlateNumber(String plateNumber) { this.plateNumber = plateNumber; }
    public String getLicenseNumber() { return licenseNumber; }
    public void setLicenseNumber(String licenseNumber) { this.licenseNumber = licenseNumber; }
    public double getMaxWeightKg() { return maxWeightKg; }
    public void setMaxWeightKg(double maxWeightKg) { this.maxWeightKg = maxWeightKg; }
    public double getMaxVolumeCbm() { return maxVolumeCbm; }
    public void setMaxVolumeCbm(double maxVolumeCbm) { this.maxVolumeCbm = maxVolumeCbm; }
    public boolean isAvailable() { return available; }
    public void setAvailable(boolean available) { this.available = available; }
    public String getGplxDocName() { return gplxDocName; }
    public void setGplxDocName(String gplxDocName) { this.gplxDocName = gplxDocName; }
    public String getVehicleDocName() { return vehicleDocName; }
    public void setVehicleDocName(String vehicleDocName) { this.vehicleDocName = vehicleDocName; }
    public String getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(String submittedAt) { this.submittedAt = submittedAt; }
}
