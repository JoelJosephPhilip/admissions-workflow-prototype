const http = require("http");
const fs = require("fs");
const path = require("path");
const { refreshAdmissionsData } = require("./admissionsRefresh");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const OLD_OXFORD_ELR_URL =
  "https://www.ox.ac.uk/admissions/undergraduate/applying/for-international-students/english-language-requirements-visas";
const CURRENT_OXFORD_ELR_URL =
  "https://www.ox.ac.uk/admissions/undergraduate/applying-to-oxford/for-international-students/english-language-requirements";

const seedStore = {
  universities: [
    {
      id: "mit",
      name: "MIT",
      country: "US",
      note: "Strong STEM benchmark with English-testing nuance.",
      deadline: "November 1 (Early Action) or January 5 (Regular Action)",
      english:
        "English proficiency evidence is strongly recommended in specific cases, not universally required.",
      fee: "$75",
      requirement: "SAT or ACT required for first-year applicants.",
      status: "Verified",
      sources: [
        "https://mitadmissions.org/apply/firstyear/getting-started/",
        "https://mitadmissions.org/apply/firstyear/tests-scores/",
      ],
    },
    {
      id: "stanford",
      name: "Stanford University",
      country: "US",
      note: "Good example of optional English exam policy.",
      deadline:
        "November 1 (Restrictive Early Action) or January 5 (Regular Decision)",
      english:
        "English proficiency exams are not required, but applicants may self-report them.",
      fee: "$100 nonrefundable",
      requirement: "Two teacher recommendation letters required.",
      status: "Verified",
      sources: [
        "https://admission.stanford.edu/apply/first-year/index.html",
        "https://admission.stanford.edu/apply/international/index.html",
      ],
    },
    {
      id: "oxford",
      name: "University of Oxford",
      country: "UK",
      note: "Cycle-specific deadline requires exact-date handling.",
      deadline: "October 15, 2026 at 6:00 PM UK time for 2027 entry",
      english:
        "Higher-level English ability required; proof is typically due after offer, not at initial application.",
      fee: "GBP 34.50 via UCAS for the 2027 cycle",
      requirement: "Some courses require written work submission by November 10.",
      status: "Verified",
      sources: [
        "https://www.ox.ac.uk/admissions/undergraduate/applying/prospectus-overview/your-choice/applying",
        "https://www.ox.ac.uk/admissions/undergraduate/applying-to-oxford/for-international-students/english-language-requirements",
        "https://www.ucas.com/faqs/what-is-the-application-fee-for-the-2027-cycle",
      ],
    },
    {
      id: "ucl",
      name: "UCL",
      country: "UK",
      note: "General deadline differs from Medicine deadline.",
      deadline:
        "January 14, 2026 at 18:00 UK time for most courses; October 15, 2025 for Medicine",
      english:
        "Recent evidence required for applicants outside approved majority English-speaking nationalities.",
      fee: "GBP 28.95 via UCAS for 2026 entry",
      requirement: "Some programs require tests such as TARA, TMUA, or ESAT.",
      status: "Verified",
      sources: [
        "https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/ucas-explained",
        "https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/english-language-requirements",
        "https://www.ucas.com/faqs/how-do-i-apply",
      ],
    },
  ],
  selectedUniversityIds: ["mit", "stanford", "oxford", "ucl"],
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
  alerts: [
    {
      title: "Oxford fee cycle updated",
      detail: "The official UCAS fee for the 2027 cycle is now stored as GBP 34.50.",
      important: true,
      createdAt: "2026-04-19T09:00:00.000Z",
    },
    {
      title: "Stanford English policy clarified",
      detail:
        "The workflow corrected the draft from 'required' to 'optional self-report'.",
      important: false,
      createdAt: "2026-04-19T09:01:00.000Z",
    },
  ],
  runHistory: [],
  manualReviewQueue: [],
  lastRunSummary: null,
  persistedAt: null,
};

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(seedStore, null, 2));
  }
}

function readStore() {
  ensureStore();
  const stored = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
  const normalized = {
    ...seedStore,
    ...stored,
    filters: {
      ...seedStore.filters,
      ...(stored.filters || {}),
    },
    schedule: {
      ...seedStore.schedule,
      ...(stored.schedule || {}),
    },
  };

  normalized.alerts = (normalized.alerts || []).map((alert) => ({
    ...alert,
    detail:
      typeof alert.detail === "string"
        ? alert.detail.replaceAll(OLD_OXFORD_ELR_URL, CURRENT_OXFORD_ELR_URL)
        : alert.detail,
  }));

  normalized.manualReviewQueue = (normalized.manualReviewQueue || [])
    .map((item) => ({
      ...item,
      issue:
        typeof item.issue === "string"
          ? item.issue.replaceAll(OLD_OXFORD_ELR_URL, CURRENT_OXFORD_ELR_URL)
          : item.issue,
    }))
    .filter((item) => item.name !== "University of Oxford" || item.issue);

  normalized.universities = (normalized.universities || []).map((university) => ({
    ...university,
    sources: (university.sources || []).map((source) =>
      source === OLD_OXFORD_ELR_URL ? CURRENT_OXFORD_ELR_URL : source,
    ),
  }));

  return normalized;
}

function writeStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, message) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
  });
  response.end(message);
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
  };

  return types[ext] || "application/octet-stream";
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body too large"));
      }
    });
    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("Invalid JSON payload"));
      }
    });
    request.on("error", reject);
  });
}

function buildTimeline(store) {
  return [
    {
      title: "1. Loaded saved user preferences",
      detail: `Preset ${store.filters.preset} with timezone ${store.filters.timezone}.`,
    },
    {
      title: "2. Generated AI first-pass extraction",
      detail: "Drafted deadlines, English evidence, fees, and notable requirements.",
    },
    {
      title: "3. Verified with official admissions sources",
      detail:
        "Matched university pages and official portals such as UCAS before marking fields verified.",
    },
    {
      title: "4. Stored updated research state",
      detail:
        "Persisted tracked universities, run history, and alerts so future sessions resume from the latest verified snapshot.",
    },
  ];
}

function buildRefreshTimeline(store, refreshResult) {
  const updatedCount = refreshResult.updates.filter(
    (update) => update.changedFields.length > 0,
  ).length;
  const successCount =
    store.selectedUniversityIds.length - refreshResult.failures.length;

  return [
    {
      title: "1. Loaded saved user preferences",
      detail: `Preset ${store.filters.preset} with timezone ${store.filters.timezone}.`,
    },
    {
      title: "2. Fetched official admissions sources",
      detail: `Attempted live verification for ${store.selectedUniversityIds.length} selected universities and refreshed ${successCount} of them directly from official sources.`,
    },
    {
      title: "3. Compared extracted fields to the stored snapshot",
      detail: `${updatedCount} universities produced verified field changes and ${refreshResult.failures.length} sources fell back to the previously verified snapshot.`,
    },
    {
      title: "4. Persisted the latest verified state",
      detail:
        "Stored refreshed university records, alerts, and run history for future runs.",
    },
  ];
}

function prependAlert(store, alert) {
  store.alerts = [
    {
      ...alert,
      createdAt: new Date().toISOString(),
    },
    ...store.alerts,
  ].slice(0, 6);
}

function handleSavePreferences(store, payload) {
  store.universities = payload.universities || store.universities;
  store.selectedUniversityIds = payload.selectedUniversityIds || store.selectedUniversityIds;
  store.filters = payload.filters || store.filters;
  store.schedule = payload.schedule || store.schedule;
  store.alerts = payload.alerts || store.alerts;
  store.runHistory = payload.runHistory || store.runHistory;
  store.manualReviewQueue = payload.manualReviewQueue || store.manualReviewQueue;
  store.lastRunSummary = payload.lastRunSummary || store.lastRunSummary;
  store.persistedAt = new Date().toISOString();

  prependAlert(store, {
    title: "State saved",
    detail: `Preset: ${store.filters.preset}. Cadence: ${store.filters.cadence}. Current live results are now stored.`,
    important: false,
  });

  writeStore(store);
  return {
    ...store,
    hasUnsavedChanges: false,
  };
}

function handleRun(store, payload) {
  throw new Error("handleRun must be called asynchronously");
}

function serveStatic(requestPath, response) {
  const normalized = requestPath === "/" ? "/index.html" : requestPath;
  const filePath = path.join(ROOT, normalized);

  if (!filePath.startsWith(ROOT)) {
    sendText(response, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendText(response, 404, "Not found");
      return;
    }

    response.writeHead(200, {
      "Content-Type": getContentType(filePath),
    });
    response.end(content);
  });
}

async function handleRunAsync(store, payload) {
  if (Array.isArray(payload.selectedUniversityIds)) {
    store.selectedUniversityIds = payload.selectedUniversityIds;
  }

  if (payload.filters) {
    store.filters = payload.filters;
  }

  if (payload.schedule) {
    store.schedule = payload.schedule;
  }

  const refreshResult = await refreshAdmissionsData(
    store.universities,
    store.selectedUniversityIds,
  );

  const manualReviewQueue = refreshResult.failures.map((failure) => ({
    id: failure.id,
    name: failure.name,
    issue: failure.error,
    recommendedAction:
      "Open the official source manually, confirm the blocked field, and approve or update the stored snapshot.",
    sourceCount: failure.sources ? failure.sources.length : 0,
    queuedAt: new Date().toISOString(),
  }));

  const transientAlerts = [...store.alerts];

  for (const update of refreshResult.updates) {
    if (update.changedFields.length === 0) {
      continue;
    }

    transientAlerts.unshift({
      title: `${update.name} updated`,
      detail: `Changed fields: ${update.changedFields.join(", ")}.`,
      important: update.changedFields.includes("deadline") || update.changedFields.includes("fee"),
      createdAt: new Date().toISOString(),
    });
  }

  for (const failure of refreshResult.failures) {
    transientAlerts.unshift({
      title: `${failure.name} used stored snapshot`,
      detail: `Live fetch failed, so the app kept the last verified value. ${failure.error}`,
      important: true,
      createdAt: new Date().toISOString(),
    });
  }

  const selectedCount = store.selectedUniversityIds.length;
  const timeline = buildRefreshTimeline(store, refreshResult);
  const completedAt = new Date().toISOString();
  const liveRefreshedCount = selectedCount - refreshResult.failures.length;
  const changedCount = refreshResult.updates.filter(
    (update) => update.changedFields.length > 0,
  ).length;

  const runHistory = [
    {
      id: `run-${Date.now()}`,
      completedAt,
      selectedCount,
      timeline,
    },
    ...store.runHistory,
  ].slice(0, 8);

  transientAlerts.unshift({
    title: "Run completed successfully",
    detail: `Verified ${selectedCount} universities. ${refreshResult.failures.length} used stored snapshots after live fetch issues.`,
    important: false,
    createdAt: new Date().toISOString(),
  });

  const lastRunSummary = {
    completedAt,
    selectedCount,
    liveRefreshedCount,
    snapshotFallbackCount: refreshResult.failures.length,
    changedCount,
  };

  return {
    ...store,
    universities: refreshResult.universities,
    alerts: transientAlerts.slice(0, 6),
    runHistory,
    manualReviewQueue,
    lastRunSummary,
    hasUnsavedChanges: true,
  };
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  try {
    if (request.method === "GET" && url.pathname === "/api/state") {
      sendJson(response, 200, readStore());
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/preferences") {
      const payload = await readBody(request);
      sendJson(response, 200, handleSavePreferences(readStore(), payload));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/run") {
      const payload = await readBody(request);
      sendJson(response, 200, await handleRunAsync(readStore(), payload));
      return;
    }

    if (request.method === "GET") {
      serveStatic(url.pathname, response);
      return;
    }

    sendText(response, 405, "Method not allowed");
  } catch (error) {
    sendText(response, 500, error.message || "Internal server error");
  }
});

server.listen(PORT, () => {
  ensureStore();
  console.log(`Admissions Research Agent running at http://localhost:${PORT}`);
});
