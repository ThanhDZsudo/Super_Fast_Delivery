package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "hubs")
public class HubEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "hub_code", nullable = false, unique = true, length = 32)
    private String hubCode;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(name = "province_id", nullable = false, length = 64)
    private String provinceId;

    @Column(name = "province_name", nullable = false, length = 120)
    private String provinceName;

    @Column(nullable = false, length = 120)
    private String district;

    @Column(nullable = false, length = 255)
    private String address;

    @Column(name = "hub_type", nullable = false, length = 32)
    private String hubType;

    @Column(nullable = false)
    private double lat;

    @Column(nullable = false)
    private double lng;

    @Column(name = "working_hours", nullable = false, length = 64)
    private String workingHours;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "stock_count", nullable = false)
    private int stockCount = 0;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getHubCode() { return hubCode; }
    public void setHubCode(String hubCode) { this.hubCode = hubCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getProvinceId() { return provinceId; }
    public void setProvinceId(String provinceId) { this.provinceId = provinceId; }
    public String getProvinceName() { return provinceName; }
    public void setProvinceName(String provinceName) { this.provinceName = provinceName; }
    public String getDistrict() { return district; }
    public void setDistrict(String district) { this.district = district; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getHubType() { return hubType; }
    public void setHubType(String hubType) { this.hubType = hubType; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public String getWorkingHours() { return workingHours; }
    public void setWorkingHours(String workingHours) { this.workingHours = workingHours; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public int getStockCount() { return stockCount; }
    public void setStockCount(int stockCount) { this.stockCount = stockCount; }
}
