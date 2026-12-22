-- V1: Super Fast Delivery - 15 Core Tables Schema (SRS v2.0 Vietnam Road Freight)

CREATE TABLE provinces (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(16) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    region VARCHAR(24) NOT NULL,
    center_lat DOUBLE PRECISION NOT NULL,
    center_lng DOUBLE PRECISION NOT NULL,
    is_remote BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE hubs (
    id VARCHAR(64) PRIMARY KEY,
    hub_code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    province_name VARCHAR(120) NOT NULL,
    district VARCHAR(120) NOT NULL,
    address VARCHAR(255) NOT NULL,
    hub_type VARCHAR(32) NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    working_hours VARCHAR(64) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL,
    account_status VARCHAR(32) NOT NULL,
    assigned_hub_id VARCHAR(64) NULL REFERENCES hubs(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE customer_profiles (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL UNIQUE REFERENCES users(id),
    tier VARCHAR(32) NOT NULL,
    company_name VARCHAR(160),
    tax_code VARCHAR(32),
    discount_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
    credit_limit DECIMAL(15, 2) NOT NULL DEFAULT 0,
    current_debt DECIMAL(15, 2) NOT NULL DEFAULT 0,
    bank_name VARCHAR(80) NOT NULL,
    bank_account_number VARCHAR(64) NOT NULL
);

CREATE TABLE driver_profiles (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL UNIQUE REFERENCES users(id),
    home_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    home_hub_id VARCHAR(64) NOT NULL REFERENCES hubs(id),
    vehicle_type VARCHAR(32) NOT NULL,
    plate_number VARCHAR(32) NOT NULL UNIQUE,
    license_number VARCHAR(32) NOT NULL,
    max_weight_kg DOUBLE PRECISION NOT NULL,
    max_volume_cbm DOUBLE PRECISION NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    gplx_doc_name VARCHAR(160),
    vehicle_doc_name VARCHAR(160),
    submitted_at VARCHAR(40)
);

CREATE TABLE saved_addresses (
    id VARCHAR(64) PRIMARY KEY,
    customer_id VARCHAR(64) NOT NULL REFERENCES users(id),
    label VARCHAR(120) NOT NULL,
    contact_name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    ward VARCHAR(120) NOT NULL,
    street_address VARCHAR(255) NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE orders (
    id VARCHAR(64) PRIMARY KEY,
    waybill_code VARCHAR(40) NOT NULL UNIQUE,
    customer_id VARCHAR(64) NOT NULL REFERENCES users(id),
    origin_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    dest_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    sender_name VARCHAR(120) NOT NULL,
    sender_phone VARCHAR(20) NOT NULL,
    sender_address VARCHAR(255) NOT NULL,
    receiver_name VARCHAR(120) NOT NULL,
    receiver_phone VARCHAR(20) NOT NULL,
    receiver_address VARCHAR(255) NOT NULL,
    receiver_lat DOUBLE PRECISION NOT NULL,
    receiver_lng DOUBLE PRECISION NOT NULL,
    length_cm DOUBLE PRECISION NOT NULL,
    width_cm DOUBLE PRECISION NOT NULL,
    height_cm DOUBLE PRECISION NOT NULL,
    actual_weight_kg DOUBLE PRECISION NOT NULL,
    chargeable_weight_kg DOUBLE PRECISION NOT NULL,
    cargo_type VARCHAR(32) NOT NULL,
    service_speed VARCHAR(32) NOT NULL,
    delivery_model VARCHAR(32) NOT NULL,
    fee_payer VARCHAR(32) NOT NULL,
    vehicle_type VARCHAR(32) NOT NULL,
    pricing_model VARCHAR(32) NOT NULL,
    zone_type VARCHAR(32) NOT NULL,
    standard_distance_km DOUBLE PRECISION NOT NULL,
    declared_value DECIMAL(15, 2) NOT NULL DEFAULT 0,
    cod_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_shipping_fee DECIMAL(15, 2) NOT NULL,
    status VARCHAR(32) NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    cod_settlement_id VARCHAR(64) NULL,
    eta_label VARCHAR(80),
    created_at VARCHAR(48) NOT NULL,
    updated_at VARCHAR(48) NOT NULL
);

CREATE TABLE manifests (
    id VARCHAR(64) PRIMARY KEY,
    manifest_code VARCHAR(40) NOT NULL UNIQUE,
    origin_hub_id VARCHAR(64) NOT NULL REFERENCES hubs(id),
    dest_hub_id VARCHAR(64) NOT NULL REFERENCES hubs(id),
    origin_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    dest_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    driver_id VARCHAR(64) NOT NULL REFERENCES driver_profiles(id),
    driver_name VARCHAR(120) NOT NULL,
    vehicle_plate VARCHAR(32) NOT NULL,
    vehicle_type VARCHAR(32) NOT NULL,
    max_weight_kg DOUBLE PRECISION NOT NULL,
    max_volume_cbm DOUBLE PRECISION NOT NULL,
    status VARCHAR(32) NOT NULL,
    sealed_at VARCHAR(48),
    arrived_at VARCHAR(48),
    created_at VARCHAR(48) NOT NULL
);

CREATE TABLE shipment_legs (
    id VARCHAR(64) PRIMARY KEY,
    order_id VARCHAR(64) NOT NULL REFERENCES orders(id),
    waybill_code VARCHAR(40) NOT NULL,
    leg_sequence INTEGER NOT NULL,
    leg_type VARCHAR(32) NOT NULL,
    from_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    to_province_id VARCHAR(64) NOT NULL REFERENCES provinces(id),
    from_label VARCHAR(200) NOT NULL,
    to_label VARCHAR(200) NOT NULL,
    district VARCHAR(120),
    hub_id VARCHAR(64) NULL REFERENCES hubs(id),
    driver_id VARCHAR(64) NULL REFERENCES driver_profiles(id),
    manifest_id VARCHAR(64) NULL REFERENCES manifests(id),
    status VARCHAR(32) NOT NULL,
    selected_route_name VARCHAR(160),
    selected_distance_km DOUBLE PRECISION,
    selected_eta_minutes INTEGER
);

CREATE TABLE order_status_history (
    id VARCHAR(64) PRIMARY KEY,
    order_id VARCHAR(64) NOT NULL REFERENCES orders(id),
    status VARCHAR(32) NOT NULL,
    title VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    actor_name VARCHAR(120) NOT NULL,
    location VARCHAR(180) NOT NULL,
    created_at VARCHAR(48) NOT NULL
);

CREATE TABLE pricing_rules (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    pricing_model VARCHAR(32) NOT NULL,
    zone_type VARCHAR(32) NOT NULL,
    vehicle_type VARCHAR(32) NOT NULL,
    min_unit DOUBLE PRECISION NOT NULL,
    max_unit DOUBLE PRECISION NOT NULL,
    base_price DECIMAL(15, 2) NOT NULL,
    step_unit DOUBLE PRECISION NOT NULL,
    step_price DECIMAL(15, 2) NOT NULL,
    volumetric_divisor INTEGER NOT NULL DEFAULT 4000,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE surcharge_configs (
    id VARCHAR(64) PRIMARY KEY,
    config_key VARCHAR(48) NOT NULL UNIQUE,
    label VARCHAR(160) NOT NULL,
    category VARCHAR(32) NOT NULL,
    config_value DOUBLE PRECISION NOT NULL,
    min_fee DECIMAL(15, 2),
    unit VARCHAR(24) NOT NULL
);

CREATE TABLE cod_settlements (
    id VARCHAR(64) PRIMARY KEY,
    settlement_code VARCHAR(40) NOT NULL UNIQUE,
    customer_id VARCHAR(64) NOT NULL REFERENCES users(id),
    customer_name VARCHAR(120) NOT NULL,
    cutoff_date VARCHAR(32) NOT NULL,
    gross_cod_amount DECIMAL(15, 2) NOT NULL,
    total_fee_deducted DECIMAL(15, 2) NOT NULL,
    net_payout_amount DECIMAL(15, 2) NOT NULL,
    bank_account VARCHAR(120) NOT NULL,
    bank_ref VARCHAR(64) NOT NULL,
    status VARCHAR(24) NOT NULL,
    settled_by VARCHAR(120) NOT NULL,
    settled_at VARCHAR(48) NOT NULL
);

CREATE TABLE invoices (
    id VARCHAR(64) PRIMARY KEY,
    invoice_code VARCHAR(40) NOT NULL UNIQUE,
    customer_id VARCHAR(64) NOT NULL REFERENCES users(id),
    period_label VARCHAR(120) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    status VARCHAR(24) NOT NULL,
    payment_gateway VARCHAR(24),
    paid_at VARCHAR(48),
    hmac_verified BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    actor_name VARCHAR(120) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    entity VARCHAR(120) NOT NULL,
    detail TEXT NOT NULL,
    category VARCHAR(32) NOT NULL,
    created_at VARCHAR(48) NOT NULL
);
