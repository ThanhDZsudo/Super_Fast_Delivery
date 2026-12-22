-- V4: Dynamic Hero Banner Slider (reusable by occasion) & Logistics News Articles

CREATE TABLE IF NOT EXISTS hero_banners (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    subtitle VARCHAR(400) NOT NULL,
    image_url TEXT NOT NULL,
    occasion_tag VARCHAR(80) NOT NULL DEFAULT 'Mặc định',
    cta_label VARCHAR(80) NOT NULL DEFAULT 'Tạo đơn ngay',
    cta_link VARCHAR(160) NOT NULL DEFAULT '/portal/orders/create',
    secondary_cta_label VARCHAR(80) NULL,
    secondary_cta_link VARCHAR(160) NULL,
    display_order INT NOT NULL DEFAULT 1,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by VARCHAR(160) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS news_articles (
    id VARCHAR(64) PRIMARY KEY,
    slug VARCHAR(160) NOT NULL UNIQUE,
    title VARCHAR(220) NOT NULL,
    summary VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    thumbnail_url TEXT NOT NULL,
    category VARCHAR(64) NOT NULL,
    published_date VARCHAR(32) NOT NULL,
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
