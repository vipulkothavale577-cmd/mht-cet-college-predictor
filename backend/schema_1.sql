-- Run this against your mini_project database.
-- This REPLACES the old CAP1-only cutoffs table with one that holds
-- all 4 CAP rounds, distinguished by the new cap_round column.

DROP TABLE IF EXISTS cutoffs;

CREATE TABLE cutoffs (
  id            SERIAL PRIMARY KEY,
  cap_round     SMALLINT NOT NULL,  -- 1, 2, 3, or 4 (which CAP round PDF this came from)
  college_code  TEXT,
  college       TEXT NOT NULL,
  branch_code   TEXT,
  branch        TEXT NOT NULL,
  quota_type    TEXT NOT NULL,
  category      TEXT NOT NULL,
  round         TEXT NOT NULL,      -- 'I', 'II', 'III'... sub-stage WITHIN this cap_round
  rank          INTEGER,
  percentile    NUMERIC(10,7) NOT NULL
);

CREATE INDEX idx_cutoffs_category   ON cutoffs (category);
CREATE INDEX idx_cutoffs_branch     ON cutoffs (branch);
CREATE INDEX idx_cutoffs_percentile ON cutoffs (percentile);
CREATE INDEX idx_cutoffs_cap_round  ON cutoffs (cap_round);
