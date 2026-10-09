-- Run this against your mini_project database.
-- It creates a NEW clean table (does not touch project_data / staging_table,
-- so your friend's existing tables are untouched — you can drop them later
-- once everyone agrees this is the table to use).

DROP TABLE IF EXISTS cutoffs;

CREATE TABLE cutoffs (
  id            SERIAL PRIMARY KEY,
  college_code  TEXT,
  college       TEXT NOT NULL,
  branch_code   TEXT,
  branch        TEXT NOT NULL,
  quota_type    TEXT NOT NULL,   -- e.g. 'State Level', 'Home University Seats Allotted to Home University Candidates'
  category      TEXT NOT NULL,   -- e.g. 'GOPENS', 'LSCS', 'EWS'
  round         TEXT NOT NULL,   -- 'I', 'II', 'III'...
  rank          INTEGER,
  percentile    NUMERIC(10,7) NOT NULL
);

-- Helpful indexes for the predictor's filter queries
CREATE INDEX idx_cutoffs_category   ON cutoffs (category);
CREATE INDEX idx_cutoffs_branch     ON cutoffs (branch);
CREATE INDEX idx_cutoffs_percentile ON cutoffs (percentile);
