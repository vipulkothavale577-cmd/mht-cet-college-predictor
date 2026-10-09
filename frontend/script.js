const API_BASE = "";

let selectedBranches = [];
let allBranches = [];

const form = document.getElementById("predictForm");
const percentileInput = document.getElementById("percentile");
const categorySelect = document.getElementById("category");
const citySelect = document.getElementById("city");
const yearSelect = document.getElementById("yearSelect");
const branchToggle = document.getElementById("branchToggle");
const branchToggleLabel = document.getElementById("branchToggleLabel");
const branchPanel = document.getElementById("branchPanel");
const branchSearch = document.getElementById("branchSearch");
const branchPillsContainer = document.getElementById("branchPills");
const errorMsg = document.getElementById("errorMsg");
const resultsEl = document.getElementById("results");

document.getElementById("serial").textContent =
  "CAP-" + Math.floor(100000 + Math.random() * 900000);

branchToggle.setAttribute("aria-expanded", "false");
branchToggle.addEventListener("click", () => {
  branchPanel.hidden = !branchPanel.hidden;
  branchToggle.setAttribute("aria-expanded", String(!branchPanel.hidden));
  if (!branchPanel.hidden) branchSearch.focus();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !branchPanel.hidden) {
    branchPanel.hidden = true;
    branchToggle.setAttribute("aria-expanded", "false");
    branchToggle.focus();
  }
});

document.addEventListener("click", (e) => {
  const wrapper = document.getElementById("branchMultiselect");
  if (!wrapper.contains(e.target)) {
    branchPanel.hidden = true;
    branchToggle.setAttribute("aria-expanded", "false");
  }
});

function updateBranchToggleLabel() {
  branchToggleLabel.textContent = selectedBranches.length
    ? `${selectedBranches.length} branch${selectedBranches.length === 1 ? "" : "es"} selected`
    : "Any branch";
}

async function loadBranches() {
  try {
    const res = await fetch(`${API_BASE}/api/branches`);
    if (!res.ok) throw new Error("Failed to load branches");
    allBranches = await res.json();
    renderBranchPills(allBranches);
  } catch (err) {
    console.error(err);
    branchPillsContainer.innerHTML =
      `<span style="color:#991b1b; font-size:13px;">Couldn't load branches — is the backend running (node server.js)?</span>`;
  }
}

function renderBranchPills(branches) {
  branchPillsContainer.innerHTML = "";
  branches.forEach((branch) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill" + (selectedBranches.includes(branch) ? " active" : "");
    btn.textContent = branch;
    btn.dataset.branch = branch;
    btn.addEventListener("click", () => {
      if (selectedBranches.includes(branch)) {
        selectedBranches = selectedBranches.filter((b) => b !== branch);
        btn.classList.remove("active");
      } else {
        selectedBranches.push(branch);
        btn.classList.add("active");
      }
      updateBranchToggleLabel();
      updateSnapshot();
    });
    branchPillsContainer.appendChild(btn);
  });
}

branchSearch.addEventListener("input", () => {
  const q = branchSearch.value.trim().toLowerCase();
  const filtered = q ? allBranches.filter((b) => b.toLowerCase().includes(q)) : allBranches;
  renderBranchPills(filtered);
});

async function loadYears() {
  try {
    const res = await fetch(`${API_BASE}/api/years`);
    if (!res.ok) throw new Error("Failed to load years");
    const years = await res.json();
    years.forEach((y) => {
      const opt = document.createElement("option");
      opt.value = y;
      opt.textContent = y;
      yearSelect.appendChild(opt);
    });
  } catch (err) {
    console.error(err);
  }
}

loadYears();
loadBranches();

function updateSnapshot() {
  document.getElementById("snapPercentile").textContent = percentileInput.value || "--.--";
  document.getElementById("snapCategory").textContent = categorySelect.value;
  document.getElementById("snapSeatPool").textContent =
    document.querySelector('input[name="seatPool"]:checked').value;
  document.getElementById("snapBranches").textContent =
    selectedBranches.length ? selectedBranches.join(", ") : "Any";
  document.getElementById("snapCity").textContent = citySelect.value || "Any";
}

percentileInput.addEventListener("input", updateSnapshot);
categorySelect.addEventListener("change", updateSnapshot);
citySelect.addEventListener("change", updateSnapshot);
document.querySelectorAll('input[name="seatPool"]').forEach((r) =>
  r.addEventListener("change", updateSnapshot)
);

updateSnapshot();

function classify(userPct, cutoffPct) {
  const delta = userPct - cutoffPct;
  if (delta < 0) return null;
  if (delta >= 3) return "safe";
  if (delta >= 1) return "moderate";
  return "aspirational";
}

const TAG_LABEL = { safe: "SAFE", moderate: "MODERATE", aspirational: "ASPIRATIONAL" };

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const pct = parseFloat(percentileInput.value);
  if (Number.isNaN(pct) || pct < 0 || pct > 100) {
    errorMsg.textContent = "Enter a valid percentile between 0 and 100.";
    resultsEl.innerHTML = "";
    return;
  }
  errorMsg.textContent = "";

  const category = categorySelect.value;
  const district = citySelect.value;
  const year = yearSelect.value;

  resultsEl.innerHTML = `<p class="results-heading scanning">Scanning cutoff records...</p>`;

  try {
    const res = await fetch(`${API_BASE}/api/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ percentile: pct, category, branches: selectedBranches, district, year }),
    });

    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const rows = await res.json();

    const matches = rows
      .map((r) => ({
        ...r,
        r1: r.r1 !== null ? parseFloat(r.r1) : null,
        r2: r.r2 !== null ? parseFloat(r.r2) : null,
        r3: r.r3 !== null ? parseFloat(r.r3) : null,
        r4: r.r4 !== null ? parseFloat(r.r4) : null,
        latest: parseFloat(r.latest),
        tier: classify(pct, parseFloat(r.latest)),
      }))
      .filter((r) => r.tier !== null)
      .sort((a, b) => b.latest - a.latest);

    renderResults(matches);
  } catch (err) {
    console.error(err);
    resultsEl.innerHTML =
      `<div class="empty-state">Couldn't reach the backend. Make sure "node server.js" is running, then try again.</div>`;
  }
});

let currentMatches = [];
let sortState = { key: "latest", dir: "desc" };

function renderResults(matches) {
  currentMatches = matches;
  renderResultsTable();
}

function sortMatches(matches) {
  const { key, dir } = sortState;
  return [...matches].sort((a, b) => {
    let av = a[key], bv = b[key];
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    if (typeof av === "string") { av = av.toLowerCase(); bv = bv.toLowerCase(); }
    if (av < bv) return dir === "asc" ? -1 : 1;
    if (av > bv) return dir === "asc" ? 1 : -1;
    return 0;
  });
}

function arrowFor(key) {
  if (sortState.key !== key) return "";
  return sortState.dir === "asc" ? "▲" : "▼";
}

function fmt(val) {
  return val === null || val === undefined || Number.isNaN(val) ? "—" : val.toFixed(2);
}

function renderResultsTable() {
  const matches = sortMatches(currentMatches);

  let html = `
    <div id="printHeader" class="print-header">
      <h2>MHT-CET College Predictor — Results</h2>
      <p>Percentile: <strong>${percentileInput.value}</strong> &nbsp;|&nbsp; Category: <strong>${categorySelect.value}</strong> &nbsp;|&nbsp;
      Branches: <strong>${selectedBranches.length ? selectedBranches.join(", ") : "Any"}</strong> &nbsp;|&nbsp;
      District: <strong>${citySelect.value || "Any"}</strong></p>
      <p class="print-timestamp">Generated ${new Date().toLocaleDateString()} — for reference only, verify with official CAP sources.</p>
    </div>
    <div class="results-toolbar">
      <p class="results-heading">🔍 ${matches.length} Matching Seat${matches.length === 1 ? "" : "s"} — showing cutoffs across all CAP rounds</p>
      ${matches.length > 0 ? `<button class="export-btn" onclick="window.print()">🖨️ Export / Print</button>` : ""}
    </div>
  `;

  if (matches.length === 0) {
    html += `<div class="empty-state">No colleges match this profile yet. Try widening branch/district filters or a different category.</div>`;
    resultsEl.innerHTML = html;
    return;
  }

  html += `
    <div class="results-table-wrap">
      <table class="results-table">
        <thead>
          <tr>
            <th data-key="year">Year <span class="sort-arrow">${arrowFor("year")}</span></th>
            <th data-key="college">College <span class="sort-arrow">${arrowFor("college")}</span></th>
            <th data-key="branch">Branch <span class="sort-arrow">${arrowFor("branch")}</span></th>
            <th data-key="quota_type">Quota <span class="sort-arrow">${arrowFor("quota_type")}</span></th>
            <th data-key="r1">R1 <span class="sort-arrow">${arrowFor("r1")}</span></th>
            <th data-key="r2">R2 <span class="sort-arrow">${arrowFor("r2")}</span></th>
            <th data-key="r3">R3 <span class="sort-arrow">${arrowFor("r3")}</span></th>
            <th data-key="r4">R4 <span class="sort-arrow">${arrowFor("r4")}</span></th>
            <th data-key="tier">Status <span class="sort-arrow">${arrowFor("tier")}</span></th>
          </tr>
        </thead>
        <tbody>
  `;

  matches.forEach((r, i) => {
    html += `
      <tr style="animation-delay:${Math.min(i * 0.02, 0.3)}s">
        <td class="cutoff-cell">${r.year}</td>
        <td class="college-cell">${r.college}</td>
        <td>${r.branch}</td>
        <td>${r.quota_type}</td>
        <td class="cutoff-cell">${fmt(r.r1)}</td>
        <td class="cutoff-cell">${fmt(r.r2)}</td>
        <td class="cutoff-cell">${fmt(r.r3)}</td>
        <td class="cutoff-cell">${fmt(r.r4)}</td>
        <td><span class="tag ${r.tier}">${TAG_LABEL[r.tier]}</span></td>
      </tr>`;
  });

  html += `</tbody></table></div>`;
  resultsEl.innerHTML = html;

  resultsEl.querySelectorAll("th[data-key]").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.key;
      sortState = sortState.key === key
        ? { key, dir: sortState.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "college" || key === "branch" || key === "quota_type" ? "asc" : "desc" };
      renderResultsTable();
    });
  });
}