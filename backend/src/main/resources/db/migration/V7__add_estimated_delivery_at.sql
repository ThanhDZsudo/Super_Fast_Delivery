-- V7: Add concrete estimated_delivery_at column for SLA-driven automatic lifecycle progression

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS estimated_delivery_at VARCHAR(48);
