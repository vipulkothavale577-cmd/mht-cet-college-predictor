q# MHT-CET College Predictor

A rule-based web tool that predicts which Maharashtra engineering colleges a student is eligible for, based on their MHT-CET percentile and CAP category — built from **real official CAP cutoff data**, not estimates.

Built as a college mini-project. No AI-generated predictions, no third-party prediction APIs — every match comes from a PostgreSQL database seeded with cutoff data extracted directly from official DTE Maharashtra / State CET Cell CAP round PDFs.

## Features

- **Predictor** — enter percentile + category (+ optional branch/district filters) → get real matching colleges, tagged **Safe / Moderate / Aspirational** based on margin above cutoff
- **All 4 CAP rounds tracked** — see cutoffs across R1–R4 side by side for the same seat, so you can spot the trend
- **Browse Colleges** — explore all cutoff data without entering a percentile, searchable and filterable
- **Export/Print results** — save your predicted options as a clean printout for CAP form filling
- **AI chat assistant** (Gemini-powered) — explains MHT-CET terms, categories, and how the tool works (does not itself predict — always defers to the real database)

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | Plain HTML, CSS, JavaScript (no framework) — GSAP for animations |
| Backend | Node.js + Express |
| Database | PostgreSQL |
| AI | Google Gemini API (chat assistant only) |
| Data pipeline | Custom Python parser extracting structured data from official CAP cutoff PDFs |

## Project Structure

```
├── backend/          Express API + PostgreSQL connection
│   ├── server.js
│   ├── db.js / seed.js  DB connection + auto schema/CSV loader
│   └── all_cutoffs_all_rounds.csv
├── frontend/          4-page site (Home, Predictor, Browse Colleges, About)
│   ├── index.html / predictor.html / colleges.html / about.html
│   ├── script.js / colleges.js
│   ├── style-v2.css   Design system
│   ├── cursor.js       Custom cursor
│   └── chatbot.js      AI chat widget
├── data/              Source CAP cutoff PDFs + merged CSV
```

## Setup (local)

```bash
npm install
cp .env.example .env     # set DATABASE_URL and GEMINI_API_KEY
npm start                # creates the table and loads the CSV on first run
```
Open http://localhost:5050 — Express serves both the API and the frontend.

## Deploy on Railway

1. Push this repo to GitHub.
2. Railway → **New Project → Deploy from GitHub repo**.
3. In the project, **+ New → Database → PostgreSQL**.
4. Open your web service → **Variables** → add:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (reference the Postgres service)
   - `GEMINI_API_KEY` = your key
5. **Settings → Networking → Generate Domain**.

On first boot the app creates the `cutoffs` table and loads `backend/all_cutoffs_all_rounds.csv` (~80k rows) automatically. To reload manually: `npm run seed -- --force`.

## Data Source

Cutoff data extracted from official State CET Cell, Maharashtra CAP round PDFs (fe*.mahacet.org). Predictions are estimates based on past cutoffs — always verify with official DTE Maharashtra sources before finalizing CAP preferences.

## Disclaimer

This is a student academic project, not an official DTE Maharashtra or CET Cell tool.
