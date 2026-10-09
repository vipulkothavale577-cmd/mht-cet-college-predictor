const path = require('path');
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const { seedIfEmpty } = require('./seed');

const app = express();
app.use(cors());
app.use(express.json());

// Health check for Railway
app.get('/health', (req, res) => res.json({ ok: true }));

app.get('/api/test', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ connected: true, time: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ connected: false, error: err.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT COUNT(DISTINCT college) AS colleges FROM cutoffs`
    );
    res.json({ colleges: parseInt(result.rows[0].colleges, 10) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/categories', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT category FROM cutoffs ORDER BY category`
    );
    res.json(result.rows.map(r => r.category));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/branches', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT branch FROM cutoffs ORDER BY branch`
    );
    res.json(result.rows.map(r => r.branch));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------------------------------
// Browse-all-colleges endpoint. Now returns R1-R4 side by side
// instead of one row per cap_round, using conditional aggregation.
// -----------------------------------------------------------------
app.get('/api/years', async (req, res) => {
  try {
    const result = await pool.query(`SELECT DISTINCT year FROM cutoffs ORDER BY year DESC`);
    res.json(result.rows.map(r => r.year));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/colleges', async (req, res) => {
  const { search, branch, district, category, year } = req.query;

  try {
    let query = `
      SELECT college, branch, quota_type, category, year,
        MAX(CASE WHEN cap_round = 1 THEN percentile END) AS r1,
        MAX(CASE WHEN cap_round = 2 THEN percentile END) AS r2,
        MAX(CASE WHEN cap_round = 3 THEN percentile END) AS r3,
        MAX(CASE WHEN cap_round = 4 THEN percentile END) AS r4
      FROM cutoffs
      WHERE 1=1
    `;
    const params = [];

    if (category) {
      params.push(category);
      query += ` AND category = $${params.length}`;
    }
    if (branch) {
      params.push(branch);
      query += ` AND branch = $${params.length}`;
    }
    if (district) {
      params.push(`%${district}%`);
      query += ` AND college ILIKE $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND college ILIKE $${params.length}`;
    }
    if (year) {
      params.push(year);
      query += ` AND year = $${params.length}`;
    }

    query += `
      GROUP BY college, branch, quota_type, category, year
      ORDER BY year DESC, college, branch
      LIMIT 500
    `;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------------------------------
// Main prediction endpoint — now returns R1/R2/R3/R4 cutoffs side by
// side for each college+branch+quota, instead of one round only.
// Eligibility/tier is based on the LATEST round available for that
// seat (R4 if it exists, else R3, else R2, else R1) since that's the
// most current picture of where the cutoff actually landed.
// -----------------------------------------------------------------
app.post('/api/predict', async (req, res) => {
  const { percentile, category, branches, district, year } = req.body;

  // Basic server-side validation — don't trust the client, especially once deployed publicly.
  const pct = parseFloat(percentile);
  if (Number.isNaN(pct) || pct < 0 || pct > 100) {
    return res.status(400).json({ error: 'percentile must be a number between 0 and 100' });
  }
  if (!category || typeof category !== 'string') {
    return res.status(400).json({ error: 'category is required' });
  }

  try {
    let query = `
      SELECT college, branch, quota_type, category, year,
        MAX(CASE WHEN cap_round = 1 THEN percentile END) AS r1,
        MAX(CASE WHEN cap_round = 2 THEN percentile END) AS r2,
        MAX(CASE WHEN cap_round = 3 THEN percentile END) AS r3,
        MAX(CASE WHEN cap_round = 4 THEN percentile END) AS r4,
        COALESCE(
          MAX(CASE WHEN cap_round = 4 THEN percentile END),
          MAX(CASE WHEN cap_round = 3 THEN percentile END),
          MAX(CASE WHEN cap_round = 2 THEN percentile END),
          MAX(CASE WHEN cap_round = 1 THEN percentile END)
        ) AS latest
      FROM cutoffs
      WHERE category = $1
    `;
    const params = [category];

    if (branches && branches.length) {
      params.push(branches);
      query += ` AND branch = ANY($${params.length})`;
    }
    if (district) {
      params.push(`%${district}%`);
      query += ` AND college ILIKE $${params.length}`;
    }
    if (year) {
      params.push(year);
      query += ` AND year = $${params.length}`;
    }

    // year is included in GROUP BY so 2025 and 2026 data for the same
    // college+branch+category never get blended into one row — each
    // year produces its own R1-R4 set, kept separate.
    query += ` GROUP BY college, branch, quota_type, category, year`;

    // Eligibility check now happens in SQL (via the same COALESCE logic,
    // repeated here since HAVING can't reference a SELECT alias) — this
    // means Postgres only returns rows the student is actually eligible
    // for, instead of the whole category's data being pulled every time.
    params.push(pct);
    query += `
      HAVING COALESCE(
        MAX(CASE WHEN cap_round = 4 THEN percentile END),
        MAX(CASE WHEN cap_round = 3 THEN percentile END),
        MAX(CASE WHEN cap_round = 2 THEN percentile END),
        MAX(CASE WHEN cap_round = 1 THEN percentile END)
      ) <= $${params.length}
    `;

    query += ` ORDER BY year DESC, latest DESC LIMIT 300`;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------------------------------
// AI chatbot proxy. The Gemini API key stays server-side (.env) —
// the frontend only ever talks to THIS endpoint, never Google
// directly, so the key can never leak via browser dev tools or
// a public GitHub repo.
// -----------------------------------------------------------------
const SYSTEM_INSTRUCTION = `You are a helpful assistant embedded in the "MHT-CET College Predictor" website,
a tool for Maharashtra engineering admission (CAP) students. You can:
- Explain MHT-CET/CAP terms (percentile, categories like GOPENS/GOBCS/EWS, CAP rounds, quota types like Home University).
- Explain how the predictor tool works (enter percentile + category -> matched against real cutoff data -> tagged Safe/Moderate/Aspirational).
- Give general guidance on the CAP admission process.
Do NOT invent specific college cutoff numbers or predict admission chances yourself — always direct the student to actually use the Predictor or Browse Colleges pages on this site for real data, since you don't have live access to the database.
Keep answers concise (2-4 sentences unless asked for detail) and friendly, suitable for a 17-18 year old student.`;

app.post('/api/chat', async (req, res) => {
  const { message, history } = req.body;

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'GEMINI_API_KEY not set in .env' });
  }
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message is required' });
  }

  try {
    const contents = [
      ...(Array.isArray(history) ? history : []),
      { role: 'user', parts: [{ text: message }] },
    ];

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents,
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        }),
      }
    );

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      console.error('Gemini API error:', data);
      return res.status(geminiRes.status).json({ error: data.error?.message || 'Gemini API error' });
    }

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I couldn't generate a response.";
    res.json({ reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Serve the frontend from the same service, so the API and the site share one origin.
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const PORT = process.env.PORT || 5050;

// Listen right away (so Railway's healthcheck passes), then make sure the
// DB schema/data exist in the background.
app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
seedIfEmpty().catch((err) => console.error('DB init/seed failed:', err));
