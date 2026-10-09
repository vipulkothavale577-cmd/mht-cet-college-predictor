-- Run this AFTER your existing schema.sql / data import — it only adds
-- indexes on top of your existing cutoffs table, doesn't touch the data.

-- pg_trgm lets Postgres index ILIKE '%text%' searches (normally impossible
-- with a regular index, since the leading % forces a full table scan).
-- This is the single biggest speed win for district/college-name search.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_cutoffs_college_trgm
  ON cutoffs USING GIN (college gin_trgm_ops);

-- Composite index for the most common /api/predict filter combo
-- (category + branch together) — faster than two separate single-column
-- indexes when both are used in the same query.
CREATE INDEX IF NOT EXISTS idx_cutoffs_category_branch
  ON cutoffs (category, branch);

-- Speeds up ORDER BY percentile after filtering, combined with category
CREATE INDEX IF NOT EXISTS idx_cutoffs_category_percentile
  ON cutoffs (category, percentile DESC);

ANALYZE cutoffs;
