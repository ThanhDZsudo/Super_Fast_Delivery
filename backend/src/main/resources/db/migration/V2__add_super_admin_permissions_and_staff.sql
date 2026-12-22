-- V2: Super Admin hierarchy, Sub-Admin granular permissions, forced password change & managed scope

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS permissions TEXT NOT NULL DEFAULT '[]';

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS managed_region VARCHAR(32) NULL;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(255) NULL;

CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, account_status);
CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status);
