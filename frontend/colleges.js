const API_BASE = "";

const searchInput = document.getElementById("browseSearch");
const categorySelect = document.getElementById("browseCategory");
const districtSelect = document.getElementById("browseDistrict");
const yearSelect = document.getElementById("browseYear");
const resultsEl = document.getElementById("browseResults");

let currentRows = [];
let sortState = { key: "r1", dir: "desc" };
let debounceTimer = null;

function arrowFor(key) {
  if (sortState.key !== key) return "";
  return sortState.dir === "asc" ? "▲" : "▼";
}

function fmt(val) {
  return val === null || val === undefined || Number.isNaN(val) ? "—" : val.toFixed(2);
}

function sortRows(rows) {
  const { key, dir } = sortState;
  return [...rows].sort((a, b) => {
    let av = a[key], bv = b[key];
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    if (typeof av === "string") { av = av.toLowerCase(); bv = bv.toLowerCase(); }
    if (av < bv) return dir === "asc" ? -1 : 1;
    if (av > bv) return dir === "asc" ? 1 : -1;
    return 0;
  });
}

async function loadColleges() {
  resultsEl.innerHTML = `<p class="results-heading scanning">Loading colleges...</p>`;

  const params = new URLSearchParams();
  if (searchInput.value.trim()) params.set("search", searchInput.value.trim());
  if (categorySelect.value) params.set("category", categorySelect.value);
  if (districtSelect.value) params.set("district", districtSelect.value);
  if (yearSelect.value) params.set("year", yearSelect.value);

  try {
    const res = await fetch(`${API_BASE}/api/colleges?${params.toString()}`);
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    currentRows = (await res.json()).map((r) => ({
      ...r,
      r1: r.r1 !== null ? parseFloat(r.r1) : null,
      r2: r.r2 !== null ? parseFloat(r.r2) : null,
      r3: r.r3 !== null ? parseFloat(r.r3) : null,
      r4: r.r4 !== null ? parseFloat(r.r4) : null,
    }));
    renderTable();
  } catch (err) {
    console.error(err);
    resultsEl.innerHTML = `<div class="empty-state">Couldn't reach the backend. Make sure "node server.js" is running.</div>`;
  }
}

function renderTable() {
  const rows = sortRows(currentRows);
  let html = `
    <div id="printHeader" class="print-header">
      <h2>MHT-CET College Predictor — Browse Results</h2>
      <p>Category: <strong>${categorySelect.value}</strong> &nbsp;|&nbsp; District: <strong>${districtSelect.value || "Any"}</strong>
      ${searchInput.value.trim() ? `&nbsp;|&nbsp; Search: <strong>${searchInput.value.trim()}</strong>` : ""}</p>
      <p class="print-timestamp">Generated ${new Date().toLocaleDateString()} — for reference only, verify with official CAP sources.</p>
    </div>
    <div class="results-toolbar">
      <p class="results-heading">📋 ${rows.length}${rows.length === 500 ? "+" : ""} Result${rows.length === 1 ? "" : "s"}${rows.length === 500 ? " (showing first 500 — refine your search)" : ""}</p>
      ${rows.length > 0 ? `<button class="export-btn" onclick="window.print()">🖨️ Export / Print</button>` : ""}
    </div>
  `;

  if (rows.length === 0) {
    html += `<div class="empty-state">No colleges match this search. Try a different name or district.</div>`;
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
          </tr>
        </thead>
        <tbody>
  `;

  rows.forEach((r, i) => {
    html += `
      <tr style="animation-delay:${Math.min(i * 0.015, 0.3)}s">
        <td class="cutoff-cell">${r.year}</td>
        <td class="college-cell">${r.college}</td>
        <td>${r.branch}</td>
        <td>${r.quota_type}</td>
        <td class="cutoff-cell">${fmt(r.r1)}</td>
        <td class="cutoff-cell">${fmt(r.r2)}</td>
        <td class="cutoff-cell">${fmt(r.r3)}</td>
        <td class="cutoff-cell">${fmt(r.r4)}</td>
      </tr>`;
  });

  html += `</tbody></table></div>`;
  resultsEl.innerHTML = html;

  resultsEl.querySelectorAll("th[data-key]").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.key;
      sortState = sortState.key === key
        ? { key, dir: sortState.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" };
      renderTable();
    });
  });
}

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

searchInput.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(loadColleges, 350);
});
categorySelect.addEventListener("change", loadColleges);
districtSelect.addEventListener("change", loadColleges);
yearSelect.addEventListener("change", loadColleges);

loadYears();
loadColleges();