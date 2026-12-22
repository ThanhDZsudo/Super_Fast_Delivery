package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "hero_banners")
public class HeroBannerEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 180)
    private String title;

    @Column(nullable = false, length = 400)
    private String subtitle;

    @Column(name = "image_url", nullable = false, columnDefinition = "TEXT")
    private String imageUrl;

    @Column(name = "occasion_tag", nullable = false, length = 80)
    private String occasionTag = "Mặc định";

    @Column(name = "cta_label", nullable = false, length = 80)
    private String ctaLabel = "Tạo đơn ngay";

    @Column(name = "cta_link", nullable = false, length = 160)
    private String ctaLink = "/portal/orders/create";

    @Column(name = "secondary_cta_label", length = 80)
    private String secondaryCtaLabel;

    @Column(name = "secondary_cta_link", length = 160)
    private String secondaryCtaLink;

    @Column(name = "display_order", nullable = false)
    private int displayOrder = 1;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "updated_by", length = 160)
    private String updatedBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getSubtitle() { return subtitle; }
    public void setSubtitle(String subtitle) { this.subtitle = subtitle; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getOccasionTag() { return occasionTag; }
    public void setOccasionTag(String occasionTag) { this.occasionTag = occasionTag; }
    public String getCtaLabel() { return ctaLabel; }
    public void setCtaLabel(String ctaLabel) { this.ctaLabel = ctaLabel; }
    public String getCtaLink() { return ctaLink; }
    public void setCtaLink(String ctaLink) { this.ctaLink = ctaLink; }
    public String getSecondaryCtaLabel() { return secondaryCtaLabel; }
    public void setSecondaryCtaLabel(String secondaryCtaLabel) { this.secondaryCtaLabel = secondaryCtaLabel; }
    public String getSecondaryCtaLink() { return secondaryCtaLink; }
    public void setSecondaryCtaLink(String secondaryCtaLink) { this.secondaryCtaLink = secondaryCtaLink; }
    public int getDisplayOrder() { return displayOrder; }
    public void setDisplayOrder(int displayOrder) { this.displayOrder = displayOrder; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
