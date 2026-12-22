package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "saved_addresses")
public class SavedAddressEntity {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "customer_id", nullable = false, length = 64)
    private String customerId;
    @Column(nullable = false, length = 120)
    private String label;
    @Column(name = "contact_name", nullable = false, length = 120)
    private String contactName;
    @Column(nullable = false, length = 20)
    private String phone;
    @Column(name = "province_id", nullable = false, length = 64)
    private String provinceId;
    @Column(nullable = false, length = 120)
    private String ward;
    @Column(name = "street_address", nullable = false, length = 255)
    private String streetAddress;
    @Column(nullable = false)
    private double lat;
    @Column(nullable = false)
    private double lng;
    @Column(name = "is_default", nullable = false)
    private boolean defaultAddress;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getContactName() { return contactName; }
    public void setContactName(String contactName) { this.contactName = contactName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getProvinceId() { return provinceId; }
    public void setProvinceId(String provinceId) { this.provinceId = provinceId; }
    public String getWard() { return ward; }
    public void setWard(String ward) { this.ward = ward; }
    public String getStreetAddress() { return streetAddress; }
    public void setStreetAddress(String streetAddress) { this.streetAddress = streetAddress; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public boolean isDefaultAddress() { return defaultAddress; }
    public void setDefaultAddress(boolean defaultAddress) { this.defaultAddress = defaultAddress; }
}
