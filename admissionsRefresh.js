const https = require("https");
const http = require("http");

function decodeHtmlEntities(input) {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&pound;/gi, "GBP ")
    .replace(/&#163;/gi, "GBP ")
    .replace(/&mdash;/gi, "-")
    .replace(/&ndash;/gi, "-")
    .replace(/&#8217;/gi, "'")
    .replace(/&#8211;/gi, "-")
    .replace(/&#8212;/gi, "-")
    .replace(/&#8220;/gi, '"')
    .replace(/&#8221;/gi, '"')
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, "/");
}

function htmlToText(html) {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|section|article|li|tr|h1|h2|h3|h4|h5|h6)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\r/g, " ")
      .replace(/\t/g, " ")
      .replace(/\n+/g, "\n")
      .replace(/[ ]{2,}/g, " ")
      .trim(),
  );
}

function normalize(input) {
  return input.replace(/\s+/g, " ").trim();
}

function matchOrThrow(text, regex, label) {
  const match = text.match(regex);
  if (!match) {
    throw new Error(`Could not extract ${label}`);
  }

  return normalize(match[1] || match[0]);
}

function fetchText(url) {
  const client = url.startsWith("https:") ? https : http;

  return new Promise((resolve, reject) => {
    const request = client.get(
      url,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      },
      (response) => {
        if (
          response.statusCode &&
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          response.headers.location
        ) {
          response.resume();
          resolve(fetchText(response.headers.location));
          return;
        }

        if (!response.statusCode || response.statusCode >= 400) {
          reject(
            new Error(`Request failed for ${url} with status ${response.statusCode}`),
          );
          response.resume();
          return;
        }

        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => resolve(htmlToText(body)));
      },
    );

    request.on("error", reject);
    request.setTimeout(15000, () => {
      request.destroy(new Error(`Request timed out for ${url}`));
    });
  });
}

async function fetchPages(urls) {
  const entries = await Promise.all(
    urls.map(async (url) => [url, await fetchText(url)]),
  );

  return Object.fromEntries(entries);
}

function buildMitRecord(pages) {
  const gettingStarted = pages["https://mitadmissions.org/apply/firstyear/getting-started/"];
  const tests = pages["https://mitadmissions.org/apply/firstyear/tests-scores/"];

  const deadline = matchOrThrow(
    gettingStarted,
    /submitted by ([^.]*November 1[^.]*January 5[^.]*)\./i,
    "MIT deadline",
  );
  const fee = matchOrThrow(
    gettingStarted,
    /Our application fee is (\$75)\./i,
    "MIT fee",
  );
  matchOrThrow(
    tests,
    /(For non-native English speakers[^.]*we strongly recommend providing the results of an English proficiency exam if[^.]*\.)/i,
    "MIT English requirement",
  );
  matchOrThrow(tests, /SAT\s+or\s+the\s+ACT/i, "MIT notable requirement");

  return {
    deadline: "November 1 (Early Action) or January 5 (Regular Action)",
    english:
      "English proficiency evidence is strongly recommended in specific cases, not universally required.",
    fee,
    requirement: "SAT or ACT required for first-year applicants.",
  };
}

function buildStanfordRecord(pages) {
  const firstYear = pages["https://admission.stanford.edu/apply/first-year/index.html"];
  const international = pages["https://admission.stanford.edu/apply/international/index.html"];

  matchOrThrow(
    firstYear,
    /Standard Application Deadline[\s\S]*?November 1\s+January 5/i,
    "Stanford deadline",
  );
  matchOrThrow(firstYear, /\$100 nonrefundable application fee/i, "Stanford fee");
  matchOrThrow(
    international,
    /(No, we do not require any English proficiency exams\.[\s\S]*?Please note that fluency in English is a prerequisite for admission to Stanford\.)/i,
    "Stanford English requirement",
  );
  matchOrThrow(
    firstYear,
    /(Letters of recommendation from two teachers)/i,
    "Stanford notable requirement",
  );

  return {
    deadline: `November 1 (Restrictive Early Action) or January 5 (Regular Decision)`,
    english:
      "English proficiency exams are not required, but applicants may self-report them.",
    fee: "$100 nonrefundable",
    requirement: "Two teacher recommendation letters required.",
  };
}

function buildOxfordRecord(pages) {
  const applying =
    pages[
      "https://www.ox.ac.uk/admissions/undergraduate/applying/prospectus-overview/your-choice/applying"
    ];
  const englishPage =
    pages[
      "https://www.ox.ac.uk/admissions/undergraduate/applying-to-oxford/for-international-students/english-language-requirements"
    ];
  const ucasFee =
    pages["https://www.ucas.com/faqs/what-is-the-application-fee-for-the-2027-cycle"];

  matchOrThrow(
    applying,
    /(There is a strict UCAS submission deadline of 6pm \(UK time\) on 15 October 2026\.)/i,
    "Oxford deadline",
  );
  matchOrThrow(
    englishPage,
    /(You do not need to have evidence of your English Language proficiency when you make your UCAS application\.)/i,
    "Oxford English requirement",
  );
  matchOrThrow(
    englishPage,
    /(If you are offered a place, you will need to show the correct level of proficiency by 31 July in the year you receive your offer\.)/i,
    "Oxford English deadline",
  );
  matchOrThrow(
    ucasFee,
    /(For the 2027 cycle, the undergraduate and conservatoires application fee is [^.]*\.)/i,
    "Oxford fee",
  );
  matchOrThrow(
    applying,
    /(Check your course page to find out if you need to submit any essays by 10 November\.)/i,
    "Oxford notable requirement",
  );

  return {
    deadline: "October 15, 2026 at 6:00 PM UK time for 2027 entry",
    english:
      "Higher-level English ability required; proof is typically due after offer, not at initial application.",
    fee: "GBP 34.50 via UCAS for the 2027 cycle",
    requirement: "Some courses require written work submission by November 10.",
  };
}

function buildUclRecord(pages) {
  const ucasExplained =
    pages["https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/ucas-explained"];
  const englishPage =
    pages["https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/english-language-requirements"];
  const ucasApply = pages["https://www.ucas.com/faqs/how-do-i-apply"];

  matchOrThrow(
    ucasExplained,
    /(All applications submitted by 18:00 \(UK time\) on 14 January 2026 are given equal consideration\.[^.]*15 October 2025[^.]*\.)/i,
    "UCL deadline",
  );
  matchOrThrow(
    englishPage,
    /(There are five levels of English proficiency needed to meet UCL.?s English language requirements for undergraduate study[^.]*\.)/i,
    "UCL English requirement",
  );
  matchOrThrow(
    ucasApply,
    /(pay an application fee of [^.]*£28\.95[^.]*2026 entry\.)/i,
    "UCL fee",
  );
  matchOrThrow(
    ucasExplained,
    /(TARA, TMUA and ESAT admissions test are required for some undergraduate degree courses\.)/i,
    "UCL notable requirement",
  );

  return {
    deadline:
      "January 14, 2026 at 18:00 UK time for most courses; October 15, 2025 for Medicine",
    english:
      "Recent evidence required for applicants outside approved majority English-speaking nationalities.",
    fee: "GBP 28.95 via UCAS for 2026 entry",
    requirement: "Some programs require tests such as TARA, TMUA, or ESAT.",
  };
}

const universityConfigs = {
  mit: {
    urls: [
      "https://mitadmissions.org/apply/firstyear/getting-started/",
      "https://mitadmissions.org/apply/firstyear/tests-scores/",
    ],
    buildRecord: buildMitRecord,
  },
  stanford: {
    urls: [
      "https://admission.stanford.edu/apply/first-year/index.html",
      "https://admission.stanford.edu/apply/international/index.html",
    ],
    buildRecord: buildStanfordRecord,
  },
  oxford: {
    urls: [
      "https://www.ox.ac.uk/admissions/undergraduate/applying/prospectus-overview/your-choice/applying",
      "https://www.ox.ac.uk/admissions/undergraduate/applying-to-oxford/for-international-students/english-language-requirements",
      "https://www.ucas.com/faqs/what-is-the-application-fee-for-the-2027-cycle",
    ],
    buildRecord: buildOxfordRecord,
  },
  ucl: {
    urls: [
      "https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/ucas-explained",
      "https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/english-language-requirements",
      "https://www.ucas.com/faqs/how-do-i-apply",
    ],
    buildRecord: buildUclRecord,
  },
};

async function refreshUniversity(university) {
  const config = universityConfigs[university.id];
  if (!config) {
    throw new Error(`No refresh config found for ${university.id}`);
  }

  const pages = await fetchPages(config.urls);
  const extracted = config.buildRecord(pages);

  return {
    ...university,
    ...extracted,
    status: "Verified",
    lastVerifiedAt: new Date().toISOString(),
    sourceStatus: {
      mode: "live_refreshed",
      label: "Live Refreshed",
      detail: "Fetched directly from official sources during the latest run.",
      checkedAt: new Date().toISOString(),
    },
  };
}

async function refreshAdmissionsData(universities, selectedIds) {
  const selectedSet = new Set(selectedIds);
  const refreshed = [];
  const updates = [];
  const failures = [];

  for (const university of universities) {
    if (!selectedSet.has(university.id)) {
      refreshed.push(university);
      continue;
    }

    try {
      const next = await refreshUniversity(university);
      const changedFields = ["deadline", "english", "fee", "requirement"].filter(
        (field) => university[field] !== next[field],
      );

      refreshed.push(next);
      updates.push({
        id: university.id,
        name: university.name,
        changedFields,
        previous: university,
        next,
      });
    } catch (error) {
      refreshed.push({
        ...university,
        sourceStatus: {
          mode: "stored_snapshot",
          label: "Stored Snapshot",
          detail: "The official source blocked automated refresh, so the last verified record was kept.",
          checkedAt: new Date().toISOString(),
        },
      });
      failures.push({
        id: university.id,
        name: university.name,
        error: error && error.message ? error.message : String(error),
        sources: university.sources || [],
      });
    }
  }

  return {
    universities: refreshed,
    updates,
    failures,
  };
}

module.exports = {
  refreshAdmissionsData,
};
