-- Spec 26: Migrate to 34 Vietnam provincial units (2026: 9 Centrally-Governed Cities + 25 Provinces)
-- Preserve existing V1-V8 checksums untouched; add unit_type metadata column safely.
ALTER TABLE provinces
    ADD COLUMN IF NOT EXISTS unit_type VARCHAR(32) NOT NULL DEFAULT 'PROVINCE';
