-- Run this after optimize.sql. Adds year tracking so 2025 and 2026 (or
-- any future year) cutoffs can coexist in the same table without mixing.

ALTER TABLE cutoffs ADD COLUMN IF NOT EXISTS year SMALLINT NOT NULL DEFAULT 2025;

-- Speeds up year-filtered queries the same way cap_round's index does
CREATE INDEX IF NOT EXISTS idx_cutoffs_year ON cutoffs (year);

-- Composite index for the common "category + year" filter combo
CREATE INDEX IF NOT EXISTS idx_cutoffs_category_year ON cutoffs (category, year);

ANALYZE cutoffs;
