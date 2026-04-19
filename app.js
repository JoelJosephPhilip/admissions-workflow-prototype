const state = {
  universities: [],
  selectedUniversityIds: [],
  filters: {
    preset: "tracked",
    country: "all",
    cadence: "manual",
    timezone: "Asia/Calcutta",
  },
  schedule: {
    type: "manual",
    day: "Monday",
    time: "09:00",
    rule: "changes",
  },
  alerts: [],
  runHistory: [],
  manualReviewQueue: [],
  lastRunSummary: null,
  persistedAt: null,
  hasUnsavedChanges: false,
};

const universityList = document.getElementById("universityList");
const resultsTableBody = document.getElementById("resultsTableBody");
const timeline = document.getElementById("timeline");
const alertsList = document.getElementById("alertsList");
const runStatus = document.getElementById("runStatus");
const scheduleSummary = document.getElementById("scheduleSummary");
const sourceStatusList = document.getElementById("sourceStatusList");
const manualReviewList = document.getElementById("manualReviewList");
const reviewQueueSummary = document.getElementById("reviewQueueSummary");
const lastRunSummaryCard = document.getElementById("lastRunSummaryCard");
const runNowButton = document.getElementById("runNowButton");
const openScheduleButton = document.getElementById("openScheduleButton");
const savePreferencesButton = document.getElementById("savePreferencesButton");
const presetSelect = document.getElementById("presetSelect");
const countrySelect = document.getElementById("countrySelect");
const cadenceSelect = document.getElementById("cadenceSelect");
const timezoneSelect = document.getElementById("timezoneSelect");
const scheduleType = document.getElementById("scheduleType");
const scheduleDay = document.getElementById("scheduleDay");
const scheduleTime = document.getElementById("scheduleTime");
const alertRule = document.getElementById("alertRule");
const universityTemplate = document.getElementById("universityTemplate");

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed with status ${response.status}`);
  }

  return response.json();
}

function renderUniversityList() {
  universityList.innerHTML = "";

  state.universities.forEach((university) => {
    const fragment = universityTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".university-card");
    const checkbox = fragment.querySelector("input");
    const meta = fragment.querySelector(".university-meta");
    const name = fragment.querySelector(".university-name");
    const note = fragment.querySelector(".university-note");

    checkbox.checked = state.selectedUniversityIds.includes(university.id);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        state.selectedUniversityIds = [
          ...new Set([...state.selectedUniversityIds, university.id]),
        ];
      } else {
        state.selectedUniversityIds = state.selectedUniversityIds.filter(
          (id) => id !== university.id,
        );
      }

      renderResults();
      renderSourceStatuses();
      renderManualReviewQueue();
    });

    meta.textContent = `${university.country} admissions research`;
    name.textContent = university.name;
    note.textContent = university.note;
    card.dataset.id = university.id;
    universityList.appendChild(fragment);
  });
}

function getFilteredUniversities() {
  return state.universities.filter((university) => {
    const matchesSelection = state.selectedUniversityIds.includes(university.id);
    const matchesCountry =
      state.filters.country === "all" ||
      university.country === state.filters.country;
    return matchesSelection && matchesCountry;
  });
}

function renderResults() {
  const filtered = getFilteredUniversities();
  resultsTableBody.innerHTML = "";

  filtered.forEach((university) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><strong>${university.name}</strong><br /><span>${university.country}</span></td>
      <td>${university.deadline}</td>
      <td>${university.english}</td>
      <td>${university.fee}</td>
      <td>${university.requirement}</td>
      <td><span class="table-status verified"><span class="dot dot-verified"></span>${university.status}</span></td>
    `;
    resultsTableBody.appendChild(row);
  });

  if (!filtered.length) {
    const emptyRow = document.createElement("tr");
    emptyRow.innerHTML = `
      <td colspan="6">No universities match the current selection. Choose at least one school or widen the country filter.</td>
    `;
    resultsTableBody.appendChild(emptyRow);
  }
}

function defaultTimeline() {
  return [
    {
      title: "1. Load saved preferences",
      detail:
        "Use the user's preset, tracked universities, and timezone to build the research scope.",
    },
    {
      title: "2. Generate AI draft",
      detail:
        "Create a first-pass extraction for deadlines, English evidence, fees, and notable requirements.",
    },
    {
      title: "3. Verify against official sources",
      detail:
        "Cross-check each field with official admissions pages and linked portals such as UCAS.",
    },
    {
      title: "4. Publish verified output",
      detail:
        "Update the comparison table, store the latest result, and only alert on meaningful changes.",
    },
  ];
}

function renderTimeline(items = defaultTimeline()) {
  timeline.innerHTML = "";
  items.forEach((item) => {
    const node = document.createElement("li");
    node.innerHTML = `
      <strong>${item.title}</strong>
      <small>${item.detail}</small>
    `;
    timeline.appendChild(node);
  });
}

function renderAlerts() {
  alertsList.innerHTML = "";
  state.alerts.forEach((alert) => {
    const node = document.createElement("article");
    node.className = `alert-card${alert.important ? " important" : ""}`;
    node.innerHTML = `
      <strong>${alert.title}</strong>
      <p class="alert-meta">${alert.detail}</p>
    `;
    alertsList.appendChild(node);
  });
}

function renderSourceStatuses() {
  sourceStatusList.innerHTML = "";

  getFilteredUniversities().forEach((university) => {
    const sourceStatus = university.sourceStatus || {
      mode: "stored_snapshot",
      label: "Stored Snapshot",
      detail: "No live refresh has been recorded yet for this university.",
      checkedAt: "Not yet checked",
    };

    const node = document.createElement("article");
    node.className = `source-status-card ${
      sourceStatus.mode === "live_refreshed" ? "live" : "snapshot"
    }`;
    node.innerHTML = `
      <div class="source-status-head">
        <div>
          <strong>${university.name}</strong>
          <p class="source-status-meta">${university.country} admissions source health</p>
        </div>
        <span class="mini-chip ${
          sourceStatus.mode === "live_refreshed" ? "live" : "snapshot"
        }">${sourceStatus.label}</span>
      </div>
      <p class="source-status-meta">${sourceStatus.detail}</p>
      <p class="source-status-meta">Last checked: ${sourceStatus.checkedAt || "Not available"}</p>
    `;
    sourceStatusList.appendChild(node);
  });

  if (!getFilteredUniversities().length) {
    sourceStatusList.innerHTML =
      '<article class="source-status-card snapshot"><strong>No universities selected</strong><p class="source-status-meta">Choose at least one university to see source status details.</p></article>';
  }
}

function renderManualReviewQueue() {
  manualReviewList.innerHTML = "";
  const filteredIds = new Set(getFilteredUniversities().map((item) => item.id));
  const visibleItems = state.manualReviewQueue.filter((item) =>
    filteredIds.has(item.id),
  );

  reviewQueueSummary.textContent = visibleItems.length
    ? `${visibleItems.length} manual review item${visibleItems.length > 1 ? "s" : ""}`
    : "No manual reviews queued";

  if (!visibleItems.length) {
    manualReviewList.innerHTML =
      '<article class="review-card"><strong>No reviewer action needed</strong><p class="review-meta">All visible universities are currently refreshing from live sources or have no unresolved review issue.</p></article>';
    return;
  }

  visibleItems.forEach((item) => {
    const node = document.createElement("article");
    node.className = "review-card";
    node.innerHTML = `
      <div class="review-head">
        <div>
          <strong>${item.name}</strong>
          <p class="review-meta">Queued at ${item.queuedAt || "Unknown time"}</p>
        </div>
        <span class="mini-chip snapshot">Manual Review</span>
      </div>
      <p class="review-meta">Issue: ${item.issue}</p>
      <p class="review-meta">Recommended action: ${item.recommendedAction}</p>
    `;
    manualReviewList.appendChild(node);
  });
}

function formatDateTime(value) {
  if (!value) {
    return "Not available";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString();
}

function renderLastRunSummary() {
  if (!state.lastRunSummary) {
    lastRunSummaryCard.innerHTML = `
      <strong>No completed run yet</strong>
      <p class="review-meta">Click <code>Run Research Now</code> to generate a visible run summary here.</p>
    `;
    return;
  }

  lastRunSummaryCard.innerHTML = `
    <strong>Last completed run: ${formatDateTime(state.lastRunSummary.completedAt)}</strong>
    <p class="review-meta">This card updates after every successful run so you can tell immediately whether the latest click actually executed.</p>
    <p class="review-meta">${
      state.hasUnsavedChanges
        ? "Current live results are not stored yet. Click Save Current State to persist them."
        : `Saved state last updated: ${formatDateTime(state.persistedAt)}`
    }</p>
    <div class="summary-metrics">
      <div class="summary-metric">
        <strong>${state.lastRunSummary.selectedCount}</strong>
        <span>Universities checked</span>
      </div>
      <div class="summary-metric">
        <strong>${state.lastRunSummary.liveRefreshedCount}</strong>
        <span>Live refreshed</span>
      </div>
      <div class="summary-metric">
        <strong>${state.lastRunSummary.snapshotFallbackCount}</strong>
        <span>Stored snapshots used</span>
      </div>
      <div class="summary-metric">
        <strong>${state.lastRunSummary.changedCount}</strong>
        <span>Verified changes found</span>
      </div>
    </div>
  `;
}

function updateScheduleSummary() {
  const typeLabels = {
    manual: "On-demand only",
    "one-time": `One-time run at ${state.schedule.time}`,
    weekly: `Weekly on ${state.schedule.day} at ${state.schedule.time}`,
    monthly: `Monthly at ${state.schedule.time}`,
    deadline: "30-day deadline alerts enabled",
  };

  scheduleSummary.textContent = typeLabels[state.schedule.type];
}

function applyPresetLocally(preset) {
  if (preset === "us") {
    state.selectedUniversityIds = state.universities
      .filter((item) => item.country === "US")
      .map((item) => item.id);
    state.filters.country = "US";
  } else if (preset === "uk") {
    state.selectedUniversityIds = state.universities
      .filter((item) => item.country === "UK")
      .map((item) => item.id);
    state.filters.country = "UK";
  } else if (preset === "grad") {
    state.selectedUniversityIds = ["mit", "stanford"];
    state.filters.country = "all";
  } else {
    state.selectedUniversityIds = state.universities.map((item) => item.id);
    state.filters.country = "all";
  }
}

function syncControlsFromState() {
  presetSelect.value = state.filters.preset;
  countrySelect.value = state.filters.country;
  cadenceSelect.value = state.filters.cadence;
  timezoneSelect.value = state.filters.timezone;
  scheduleType.value = state.schedule.type;
  scheduleDay.value = state.schedule.day;
  scheduleTime.value = state.schedule.time;
  alertRule.value = state.schedule.rule;
}

function setStateFromPayload(payload) {
  state.universities = payload.universities || [];
  state.selectedUniversityIds = payload.selectedUniversityIds || [];
  state.filters = payload.filters || state.filters;
  state.schedule = payload.schedule || state.schedule;
  state.alerts = payload.alerts || [];
  state.runHistory = payload.runHistory || [];
  state.manualReviewQueue = payload.manualReviewQueue || [];
  state.lastRunSummary = payload.lastRunSummary || null;
  state.persistedAt = payload.persistedAt || null;
  state.hasUnsavedChanges = Boolean(payload.hasUnsavedChanges);

  syncControlsFromState();
  renderUniversityList();
  renderResults();
  renderAlerts();
  renderSourceStatuses();
  renderManualReviewQueue();
  renderLastRunSummary();
  renderTimeline(state.runHistory.length ? state.runHistory[0].timeline : defaultTimeline());
  updateScheduleSummary();
}

async function loadState() {
  runStatus.textContent = "Loading saved state";
  runStatus.className = "status-chip status-running";

  try {
    const payload = await request("/api/state");
    setStateFromPayload(payload);
    runStatus.textContent = "Ready";
    runStatus.className = "status-chip status-complete";
  } catch (error) {
    runStatus.textContent = "Backend unavailable";
    runStatus.className = "status-chip status-muted";
    renderTimeline([
      {
        title: "Backend connection failed",
        detail: error.message,
      },
    ]);
  }
}

async function runResearchNow() {
  runStatus.textContent = "Running verification";
  runStatus.className = "status-chip status-running";
  runNowButton.disabled = true;
  runNowButton.textContent = "Running...";

  renderTimeline([
    {
      title: "1. Scoping tracked universities",
      detail:
        `${getFilteredUniversities().length} universities selected with ${timezoneSelect.value} as the reporting timezone.`,
    },
    {
      title: "2. Generating AI first-pass draft",
      detail:
        "The agent is assembling draft fields and flagging anything that looks cycle-sensitive or policy-sensitive.",
    },
    {
      title: "3. Verifying official pages",
      detail:
        "Admissions pages and official portals are checked before any field is marked verified.",
    },
    {
      title: "4. Publishing change log",
      detail:
        "Only verified differences are surfaced to the user, with updated table rows and alerts.",
    },
  ]);

  try {
    const payload = await request("/api/run", {
      method: "POST",
      body: JSON.stringify({
        selectedUniversityIds: state.selectedUniversityIds,
        filters: state.filters,
        schedule: state.schedule,
      }),
    });
    setStateFromPayload(payload);
    runStatus.textContent = "Verified results ready";
    runStatus.className = "status-chip status-complete";
    state.hasUnsavedChanges = true;
    renderLastRunSummary();
  } catch (error) {
    runStatus.textContent = "Run failed";
    runStatus.className = "status-chip status-muted";
    renderTimeline([
      {
        title: "Run failed",
        detail: error.message,
      },
    ]);
  } finally {
    runNowButton.disabled = false;
    runNowButton.textContent = "Run Research Now";
  }
}

async function savePreferences() {
  state.schedule.type = scheduleType.value;
  state.schedule.day = scheduleDay.value;
  state.schedule.time = scheduleTime.value;
  state.schedule.rule = alertRule.value;
  state.filters.preset = presetSelect.value;
  state.filters.country = countrySelect.value;
  state.filters.cadence = cadenceSelect.value;
  state.filters.timezone = timezoneSelect.value;

  runStatus.textContent = "Saving preferences";
  runStatus.className = "status-chip status-running";

  try {
    const payload = await request("/api/preferences", {
      method: "POST",
      body: JSON.stringify({
        universities: state.universities,
        selectedUniversityIds: state.selectedUniversityIds,
        filters: state.filters,
        schedule: state.schedule,
        alerts: state.alerts,
        runHistory: state.runHistory,
        manualReviewQueue: state.manualReviewQueue,
        lastRunSummary: state.lastRunSummary,
      }),
    });
    setStateFromPayload(payload);
    runStatus.textContent = "State saved";
    runStatus.className = "status-chip status-complete";
  } catch (error) {
    runStatus.textContent = "Save failed";
    runStatus.className = "status-chip status-muted";
    renderTimeline([
      {
        title: "Save failed",
        detail: error.message,
      },
    ]);
  }
}

runNowButton.addEventListener("click", runResearchNow);
openScheduleButton.addEventListener("click", () => {
  document
    .getElementById("scheduleForm")
    .scrollIntoView({ behavior: "smooth", block: "center" });
});
savePreferencesButton.addEventListener("click", savePreferences);
countrySelect.addEventListener("change", (event) => {
  state.filters.country = event.target.value;
  renderResults();
  renderSourceStatuses();
  renderManualReviewQueue();
});
presetSelect.addEventListener("change", (event) => {
  state.filters.preset = event.target.value;
  applyPresetLocally(event.target.value);
  countrySelect.value = state.filters.country;
  renderUniversityList();
  renderResults();
  renderSourceStatuses();
  renderManualReviewQueue();
});
cadenceSelect.addEventListener("change", (event) => {
  state.filters.cadence = event.target.value;
  scheduleType.value =
    event.target.value === "weekly" ||
    event.target.value === "monthly" ||
    event.target.value === "deadline"
      ? event.target.value
      : "manual";
  state.schedule.type = scheduleType.value;
  updateScheduleSummary();
});
timezoneSelect.addEventListener("change", (event) => {
  state.filters.timezone = event.target.value;
});
scheduleType.addEventListener("change", (event) => {
  state.schedule.type = event.target.value;
  updateScheduleSummary();
});
scheduleDay.addEventListener("change", (event) => {
  state.schedule.day = event.target.value;
  updateScheduleSummary();
});
scheduleTime.addEventListener("change", (event) => {
  state.schedule.time = event.target.value;
  updateScheduleSummary();
});
alertRule.addEventListener("change", (event) => {
  state.schedule.rule = event.target.value;
});

loadState();
