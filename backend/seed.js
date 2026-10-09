// Creates the cutoffs table + indexes and loads the CSV if the table is empty.
// Runs automatically on server start, or manually with `npm run seed`
// (use `npm run seed -- --force` to wipe and reload).
const fs = require('fs');
const path = require('path');
const pool = require('./db');

const CSV_PATH = path.join(__dirname, 'all_cutoffs_all_rounds.csv');

function parseCsvLine(line) {
  const out = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cutoffs (
      id            SERIAL PRIMARY KEY,
      cap_round     SMALLINT NOT NULL,
      college_code  TEXT,
      college       TEXT NOT NULL,
      branch_code   TEXT,
      branch        TEXT NOT NULL,
      quota_type    TEXT NOT NULL,
      category      TEXT NOT NULL,
      round         TEXT NOT NULL,
      rank          INTEGER,
      percentile    NUMERIC(10,7) NOT NULL,
      year          SMALLINT NOT NULL DEFAULT 2025
    )`);
  const idx = [
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_category ON cutoffs (category)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_branch ON cutoffs (branch)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_percentile ON cutoffs (percentile)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_cap_round ON cutoffs (cap_round)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_year ON cutoffs (year)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_category_year ON cutoffs (category, year)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_category_branch ON cutoffs (category, branch)',
    'CREATE INDEX IF NOT EXISTS idx_cutoffs_category_percentile ON cutoffs (category, percentile DESC)',
  ];
  for (const q of idx) await pool.query(q);
  // pg_trgm speeds up ILIKE '%text%'; optional, so don't fail if unavailable.
  try {
    await pool.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_cutoffs_college_trgm ON cutoffs USING GIN (college gin_trgm_ops)');
  } catch (e) {
    console.warn('pg_trgm not available, skipping trigram index:', e.message);
  }
}

async function loadCsv() {
  const lines = fs.readFileSync(CSV_PATH, 'utf8').split(/\r?\n/).filter(Boolean);
  lines.shift(); // header
  const COLS = 10;
  const BATCH = 2000;
  let total = 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < lines.length; i += BATCH) {
      const rows = lines.slice(i, i + BATCH).map(parseCsvLine).filter(r => r.length >= COLS);
      const params = [];
      const tuples = rows.map((r, ri) => {
        params.push(
          parseInt(r[0], 10), r[1] || null, r[2], r[3] || null, r[4],
          r[5], r[6], r[7], r[8] === '' ? null : parseInt(r[8], 10), parseFloat(r[9])
        );
        const b = ri * COLS;
        return '(' + Array.from({ length: COLS }, (_, k) => `$${b + k + 1}`).join(',') + ')';
      });
      await client.query(
        `INSERT INTO cutoffs (cap_round, college_code, college, branch_code, branch, quota_type, category, round, rank, percentile)
         VALUES ${tuples.join(',')}`, params);
      total += rows.length;
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  await pool.query('ANALYZE cutoffs');
  return total;
}

async function seedIfEmpty({ force = false } = {}) {
  await ensureSchema();
  if (force) await pool.query('TRUNCATE cutoffs RESTART IDENTITY');
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM cutoffs');
  if (rows[0].n > 0) {
    console.log(`cutoffs table already has ${rows[0].n} rows — skipping seed`);
    return rows[0].n;
  }
  console.log('Seeding cutoffs from CSV...');
  const n = await loadCsv();
  console.log(`Seeded ${n} rows`);
  return n;
}

module.exports = { seedIfEmpty };

if (require.main === module) {
  seedIfEmpty({ force: process.argv.includes('--force') })
    .then(() => pool.end())
    .catch((e) => { console.error(e); process.exit(1); });
}
