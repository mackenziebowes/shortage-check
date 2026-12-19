import { existsSync, readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pythonRound } from "../../src/lib/data/rounding";
import type { LabourData, QuestionsData } from "../../src/lib/data/schemas";
import type { GenderContext } from "../../src/lib/data/statcan";
import {
  BOREALIS_CACHE_DIR,
  DEFAULT_LABOUR_OUTPUT,
  DEFAULT_QUESTIONS_OUTPUT,
  fileExists,
  openTabRows,
  STATCAN_CACHE_DIR,
  zipCsvRows,
} from "./io";

const FAILURES: string[] = [];
let CHECKS = 0;

function check(condition: boolean, message: string): void {
  CHECKS += 1;
  if (!condition) {
    FAILURES.push(message);
    console.log(`FAIL  ${message}`);
  }
}

function close(a: number, b: number, tol = 0.01): boolean {
  return Math.abs(a - b) <= tol;
}

async function loadJson<T>(filePath: string): Promise<T> {
  if (!(await fileExists(filePath))) {
    throw new Error(
      `Missing ${filePath}. Run bun scripts/data/fetch.ts first.`,
    );
  }
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

function verifyInternal(labour: LabourData, questions: QuestionsData): void {
  console.log("Checking internal JSON consistency ...");
  const pumf = questions.pumf_r5;
  const why = questions.why_r5_moves;
  if (!pumf || !why) {
    throw new Error("Missing PUMF-derived fields");
  }
  for (const scopeKey of ["25_54", "15_plus"] as const) {
    const scope = pumf.scopes[scopeKey];
    const groupValues = Object.values(scope.groups);
    const groupSumPop = groupValues.reduce(
      (sum, g) => sum + g.weighted.population,
      0,
    );
    const groupSumLf = groupValues.reduce(
      (sum, g) => sum + g.weighted.labour_force,
      0,
    );
    check(
      groupSumPop === scope.all.weighted.population,
      `${scopeKey}: group populations sum to all (${groupSumPop} vs ${scope.all.weighted.population})`,
    );
    check(
      groupSumLf === scope.all.weighted.labour_force,
      `${scopeKey}: group labour force sums to all`,
    );
    for (const [key, group] of Object.entries(scope.groups)) {
      check(
        close(group.r5 - group.r4, group.r5_minus_r4, 0.011),
        `${scopeKey}/${key}: R5 - R4 equals reported delta`,
      );
      const expectedR4 =
        (group.weighted.unemployed / group.weighted.labour_force) * 100;
      const expectedR5 =
        ((group.weighted.unemployed + group.weighted.discouraged) /
          (group.weighted.labour_force + group.weighted.discouraged)) *
        100;
      check(
        close(group.r4, expectedR4, 0.01),
        `${scopeKey}/${key}: R4 matches counts`,
      );
      check(
        close(group.r5, expectedR5, 0.01),
        `${scopeKey}/${key}: R5 matches counts`,
      );
    }
    const base = scope.groups.non_immigrant;
    for (const key of ["landed_le_10", "landed_gt_10"] as const) {
      const group = scope.groups[key];
      check(
        close(
          group.gap_r4_vs_non_immigrant ?? Number.NaN,
          group.r4 - base.r4,
          0.011,
        ),
        `${scopeKey}/${key}: R4 gap matches difference vs non-immigrant`,
      );
      check(
        close(
          group.gap_r5_vs_non_immigrant ?? Number.NaN,
          group.r5 - base.r5,
          0.011,
        ),
        `${scopeKey}/${key}: R5 gap matches difference vs non-immigrant`,
      );
    }
  }

  const g25 = pumf.scopes["25_54"].groups.landed_le_10;
  const g25r4Gap = g25.gap_r4_vs_non_immigrant ?? Number.NaN;
  const g25r5Gap = g25.gap_r5_vs_non_immigrant ?? Number.NaN;
  if (pumf.month === "2026-11") {
    check(close(g25r4Gap, 2.31, 0.01), "25-54 landed <=10 R4 gap is 2.31 pts");
    check(close(g25r5Gap, 2.23, 0.01), "25-54 landed <=10 R5 gap is 2.23 pts");
    check(
      close(g25.r4, 6.75, 0.01) && close(g25.r5, 6.8, 0.01),
      "25-54 landed <=10 R4/R5 are 6.75/6.80",
    );
  }
  check(g25r4Gap > 0, "Landed <=10 R4 gap is positive");
  check(
    0 < g25r5Gap && g25r5Gap < g25r4Gap,
    "R5 slightly narrows the landed <=10 gap",
  );

  check(
    0 < why.discouraged && why.discouraged < 0.05 * why.labour_force,
    "Discouraged searchers are a small share of the labour force",
  );
  check(
    why.discouraged <= why.nilf_wanted_work &&
      why.nilf_wanted_work <= why.labour_force,
    "NILF/discouraged counts ordered",
  );
  check(
    close(why.discouraged, why.nilf_reasons[6]?.weighted ?? Number.NaN, 1),
    "Why-table discouraged equals YNOLOOK=6 reason total",
  );
  check(
    close(
      why.nilf_reasons.reduce((sum, r) => sum + r.weighted, 0),
      why.nilf_wanted_work,
      2,
    ),
    "NILF reasons sum to NILF wanting work",
  );
  check(
    (why.rates_latest.R8 ?? Number.NaN) > (why.rates_latest.R5 ?? Number.NaN) &&
      (why.rates_latest.R5 ?? Number.NaN) > (why.rates_latest.R4 ?? Number.NaN),
    "R4 < R5 < R8 published",
  );
  check(
    (why.rates_avg12.R8 ?? Number.NaN) > (why.rates_avg12.R4 ?? Number.NaN),
    "R8 avg12 > R4 avg12",
  );

  for (const code of ["R4", "R5", "R6", "R7", "R8"] as const) {
    const month = why.month;
    const seriesMap = new Map(labour.rates.Canada?.[code] ?? []);
    check(seriesMap.has(month), `Published ${code} exists for ${month}`);
    if (seriesMap.has(month)) {
      check(
        close(
          seriesMap.get(month) ?? Number.NaN,
          why.rates_latest[code] ?? Number.NaN,
          0.001,
        ),
        `questions ${code} latest matches labour.json`,
      );
    }
  }

  const imm = questions.immigrant_landing;
  const rates25: Record<string, number> = {};
  for (const group of imm.groups) {
    rates25[group.key] = group.rates["25_54"].unemployment;
  }
  check(
    (rates25.landed_le_5 ?? 0) > (rates25.landed_5_10 ?? 0) &&
      (rates25.landed_5_10 ?? 0) > (rates25.landed_gt_10 ?? 0) &&
      (rates25.landed_gt_10 ?? 0) > (rates25.born_canada ?? 0),
    "Immigrant 25-54 unemployment falls with years since landing",
  );
  check(
    imm.groups.every((g) => !("15_plus" in g.rates)),
    "Immigrant landing groups do not expose 15+ rates by duration",
  );
  const landedAll = imm.aggregates.landed_all?.rates;
  const born = imm.aggregates.born_canada?.rates;
  check(
    (landedAll?.["15_plus"]?.employment ?? 0) >
      (born?.["15_plus"]?.employment ?? 0),
    "15+ headline immigrant employment rate is above Canadian-born",
  );
  check(
    (landedAll?.["25_54"]?.employment ?? 0) <
      (born?.["25_54"]?.employment ?? 0),
    "25-54 immigrant employment rate is below Canadian-born",
  );
  const std = imm.standardized_15_plus;
  check(
    close(std.landed_all.employment, std.born_canada.employment, 0.1),
    "Age-standardised 15+ employment rates are essentially identical",
  );
  check(
    close(std.landed_all.employment, std.born_canada.employment, 0.1),
    "Age-standardised 15+ employment rates match after standardising",
  );
  if (imm.month === "2026-11") {
    check(
      close(std.landed_all.employment, 59.1, 0.1),
      "Age-standardised landed 15+ employment rate is about 59.1% in November 2026",
    );
  }
  check(
    imm.window_end === imm.month && imm.window_start < imm.month,
    "Immigrant window is a three-month average ending at the reference month",
  );
  check(
    imm.basis.includes("Three-month moving average") &&
      imm.basis.includes("excluding territories"),
    "Immigrant basis labels three-month average and Canada excluding territories",
  );
  check(
    pumf.category_note.includes("not comparable") &&
      pumf.category_note.includes("non-permanent residents"),
    "PUMF category note distinguishes categories and basis from table 14-10-0471-01",
  );
  check(
    why.window_start < why.window_end && why.window_end === why.month,
    "Why-R5 trailing 12-month window is recorded",
  );

  const ages: Record<string, (typeof questions.age_context.groups)[number]> =
    {};
  for (const group of questions.age_context.groups) {
    ages[group.key] = group;
  }
  check(
    (ages["15_24"]?.r8_avg12 ?? 0) > (ages["15_24"]?.r4_avg12 ?? 0),
    "Youth R8 above R4",
  );
  check(
    (ages["55_plus"]?.employment_rate ?? 0) <
      (ages["25_54"]?.employment_rate ?? 0),
    "55+ employment rate is below prime-age employment rate",
  );
  const older = questions.age_context
    .older_55_64 as GenderContext["older_55_64"];
  check(
    older.seasonally_adjusted.employment_rate >
      (ages["55_plus"]?.employment_rate ?? 0),
    "55-64 employment rate is above the 55+ average (reflects retired 65+ share)",
  );
  if (questions.age_context.month === "2026-11") {
    check(
      close(older.seasonally_adjusted.employment_rate, 63.8, 0.05),
      "55-64 SA employment rate is 63.8 in November 2026",
    );
    check(
      close(older.unadjusted.employment_rate, 64.0, 0.05),
      "55-64 unadjusted employment rate is 64.0 in November 2026",
    );
  }
  const gender = questions.gender_context.groups;
  check(
    gender.women.unemployment_rate <= gender.men.unemployment_rate,
    "Women 25-54 unemployment is at or below men",
  );
  check(
    gender.women.employment_rate < gender.men.employment_rate,
    "Women 25-54 employment rate below men",
  );
  check(
    gender.women.participation_rate < gender.men.participation_rate,
    "Women 25-54 participation rate below men",
  );
  check(
    pumf.published_check.matches_rounded,
    "PUMF weighted totals round to published R4/R5",
  );
  if (pumf.month === "2026-11") {
    check(
      pumf.published_check.pumf_weighted_r4_3dp === 5.974 &&
        pumf.published_check.pumf_weighted_r5_3dp === 6.097,
      "PUMF weighted totals are 5.974% R4 and 6.097% R5 in November 2026",
    );
  }
}

function emptyAccum() {
  return { n: 0, population: 0, lf: 0, u: 0, d: 0, d_n: 0, nilf: 0 };
}

async function verifyPumfSource(questions: QuestionsData): Promise<void> {
  const pumf = questions.pumf_r5;
  if (!pumf) {
    throw new Error("Missing PUMF-derived fields");
  }
  let tab: string | null = null;
  const metaPath = path.join(BOREALIS_CACHE_DIR, "latest_pumf.json");
  if (existsSync(metaPath)) {
    try {
      const meta = JSON.parse(readFileSync(metaPath, "utf8")) as {
        filename?: string;
      };
      if (meta.filename) {
        const candidate = path.join(BOREALIS_CACHE_DIR, meta.filename);
        if (existsSync(candidate)) {
          tab = candidate;
        }
      }
    } catch {
      // Ignore unreadable metadata and fall back to globbing.
    }
  }
  if (tab === null) {
    const tabs = listTabs(BOREALIS_CACHE_DIR);
    tab = tabs.length > 0 ? (tabs[tabs.length - 1] ?? null) : null;
  }
  if (tab === null) {
    console.log("SKIP  PUMF source recheck (no cached .tab file).");
    return;
  }
  await verifyPumfTab(tab, questions, pumf);
}

function listTabs(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".tab"))
      .sort()
      .map((name) => path.join(dir, name));
  } catch {
    return [];
  }
}

async function verifyPumfTab(
  tab: string,
  questions: QuestionsData,
  pumf: NonNullable<QuestionsData["pumf_r5"]>,
): Promise<void> {
  console.log(`Recomputing PUMF totals from ${path.basename(tab)} ...`);
  const groups: Record<string, string> = {
    "1": "landed_le_10",
    "2": "landed_gt_10",
    "3": "non_immigrant",
  };
  const acc: Record<
    "25_54" | "15_plus",
    Record<string, ReturnType<typeof emptyAccum>>
  > = {
    "25_54": {
      landed_le_10: emptyAccum(),
      landed_gt_10: emptyAccum(),
      non_immigrant: emptyAccum(),
    },
    "15_plus": {
      landed_le_10: emptyAccum(),
      landed_gt_10: emptyAccum(),
      non_immigrant: emptyAccum(),
    },
  };
  const months = new Set<string>();
  let rows = 0;
  const { rows: rowIter } = await openTabRows(tab);
  for await (const row of rowIter) {
    rows += 1;
    const w = Number(row.FINALWT);
    const st = Number.parseInt(row.LFSSTAT ?? "", 10);
    const age = Number.parseInt(row.AGE_12 ?? "", 10);
    const imm = (row.IMMIG ?? "").trim();
    if (
      !(imm in groups) ||
      ![1, 2, 3, 4].includes(st) ||
      !(age >= 1 && age <= 12)
    ) {
      throw new Error(`Unexpected PUMF codes on row ${rows}`);
    }
    const ynolook = (row.YNOLOOK ?? "").trim()
      ? Number.parseInt(row.YNOLOOK ?? "", 10)
      : null;
    const availabl = (row.AVAILABL ?? "").trim()
      ? Number.parseInt(row.AVAILABL ?? "", 10)
      : null;
    const year = Number.parseInt(row.SURVYEAR ?? "", 10);
    const monthNum = Number.parseInt(row.SURVMNTH ?? "", 10);
    months.add(
      `${String(year).padStart(4, "0")}-${String(monthNum).padStart(2, "0")}`,
    );
    const lf = st === 1 || st === 2 || st === 3;
    const unemp = st === 3;
    const disc = st === 4 && ynolook === 6 && availabl === 2;
    const nilfWant = st === 4 && ynolook !== null;
    const scopes: Array<"15_plus" | "25_54"> = ["15_plus"];
    if (age >= 3 && age <= 8) {
      scopes.push("25_54");
    }
    for (const scope of scopes) {
      const key = groups[imm] as string;
      const bucket = acc[scope][key] as ReturnType<typeof emptyAccum>;
      bucket.n += 1;
      bucket.population += w;
      if (lf) bucket.lf += w;
      if (unemp) bucket.u += w;
      if (disc) {
        bucket.d += w;
        bucket.d_n += 1;
      }
      if (nilfWant) bucket.nilf += w;
    }
  }

  check(
    months.size === 1 && [...months][0] === pumf.month,
    "PUMF cached month matches JSON",
  );
  for (const [scopeKey, scope] of Object.entries(pumf.scopes)) {
    const scopeAcc = acc[scopeKey as "25_54" | "15_plus"];
    for (const key of Object.values(groups)) {
      const src = scopeAcc[key] as ReturnType<typeof emptyAccum>;
      const entry = scope.groups[key as keyof typeof scope.groups];
      if (!entry) {
        throw new Error(`Missing PUMF group ${scopeKey}/${key}`);
      }
      const r4 = (src.u / src.lf) * 100;
      const r5 = ((src.u + src.d) / (src.lf + src.d)) * 100;
      check(
        close(entry.r4, r4, 0.011),
        `PUMF ${scopeKey}/${key} R4 matches source (${entry.r4} vs ${r4.toFixed(3)})`,
      );
      check(
        close(entry.r5, r5, 0.011),
        `PUMF ${scopeKey}/${key} R5 matches source (${entry.r5} vs ${r5.toFixed(3)})`,
      );
      check(
        entry.weighted.discouraged === pythonRound(src.d),
        `PUMF ${scopeKey}/${key} discouraged count matches source`,
      );
      check(
        entry.weighted.unemployed === pythonRound(src.u),
        `PUMF ${scopeKey}/${key} unemployed count matches source`,
      );
      check(
        entry.sample.discouraged === src.d_n,
        `PUMF ${scopeKey}/${key} discouraged sample matches source`,
      );
    }
    const totalN = Object.values(scopeAcc).reduce(
      (sum, bucket) => sum + bucket.n,
      0,
    );
    check(
      totalN === scope.all.sample.n,
      `PUMF ${scopeKey} sample total matches`,
    );
  }

  const all15 = emptyAccum();
  for (const key of Object.values(groups)) {
    const src = acc["15_plus"][key] as ReturnType<typeof emptyAccum>;
    all15.n += src.n;
    all15.population += src.population;
    all15.lf += src.lf;
    all15.u += src.u;
    all15.d += src.d;
    all15.d_n += src.d_n;
    all15.nilf += src.nilf;
  }
  const overallR4 = (all15.u / all15.lf) * 100;
  const overallR5 = ((all15.u + all15.d) / (all15.lf + all15.d)) * 100;
  check(
    pythonRound(overallR4, 1) === pythonRound(pumf.published_check.r4, 1),
    `PUMF weighted R4 rounds to published ${pumf.published_check.r4} (${overallR4.toFixed(3)})`,
  );
  check(
    pythonRound(overallR5, 1) === pythonRound(pumf.published_check.r5, 1),
    `PUMF weighted R5 rounds to published ${pumf.published_check.r5} (${overallR5.toFixed(3)})`,
  );
  check(
    close(overallR4, pumf.published_check.pumf_weighted_r4_3dp, 0.001),
    "PUMF R4 3dp total matches",
  );
  check(
    close(overallR5, pumf.published_check.pumf_weighted_r5_3dp, 0.001),
    "PUMF R5 3dp total matches",
  );
  const why = questions.why_r5_moves;
  if (!why) {
    throw new Error("Missing why_r5_moves");
  }
  check(
    pythonRound(all15.d) === why.discouraged,
    "PUMF discouraged total matches explainer",
  );
  check(
    pythonRound(all15.nilf) === why.nilf_wanted_work,
    "PUMF NILF wanting work matches explainer",
  );
}

async function verifyStatcanSources(questions: QuestionsData): Promise<void> {
  const immZip = path.join(STATCAN_CACHE_DIR, "14100471-eng.zip");
  const ratesZip = path.join(STATCAN_CACHE_DIR, "14100077-eng.zip");
  const lfsZip = path.join(STATCAN_CACHE_DIR, "14100287-eng.zip");
  if (
    !(await fileExists(immZip)) ||
    !(await fileExists(ratesZip)) ||
    !(await fileExists(lfsZip))
  ) {
    console.log("SKIP  StatCan source recheck (missing cached zips).");
    return;
  }

  console.log("Rechecking StatCan-derived values against cached zips ...");
  const statuses: Record<string, string> = {
    "Immigrants, landed 5 or less years earlier": "landed_le_5",
    "Immigrants, landed more than 5 to 10 years earlier": "landed_5_10",
    "Immigrants, landed more than 10 years earlier": "landed_gt_10",
    "Born in Canada": "born_canada",
    "Landed immigrants": "landed_all",
    "Total population": "total_population",
  };
  const ages: Record<string, string> = {
    "25 to 54 years": "25_54",
    "15 years and over": "15_plus",
    "15 to 24 years": "15_24",
    "55 years and over": "55_plus",
  };
  const inds: Record<string, string> = {
    "Unemployment rate": "unemployment",
    "Employment rate": "employment",
    "Participation rate": "participation",
    Population: "population",
  };
  const seen = new Map<string, [string, number]>();
  for await (const row of zipCsvRows(immZip)) {
    if (
      row.GEO !== "Canada" ||
      row["Country of birth"] !== "Total - Country of birth" ||
      row.Gender !== "Total - Gender" ||
      row.Statistics !== "Estimate" ||
      !row.VALUE
    ) {
      continue;
    }
    const st = statuses[row["Immigrant status"] ?? ""];
    const age = ages[row["Age group"] ?? ""];
    const ind = inds[row["Labour force characteristics"] ?? ""];
    if (!st || !age || !ind) {
      continue;
    }
    const key = `${st}|${age}|${ind}`;
    const existing = seen.get(key);
    const date = row.REF_DATE ?? "";
    if (existing === undefined || date > existing[0]) {
      seen.set(key, [date, Number(row.VALUE)]);
    }
  }
  const seenValue = (
    st: string,
    age: string,
    ind: string,
  ): [string, number] => {
    const entry = seen.get(`${st}|${age}|${ind}`);
    if (!entry) {
      throw new Error(`Missing source key ${st} ${age} ${ind}`);
    }
    return entry;
  };
  const imm = questions.immigrant_landing;
  check(
    imm.month === seenValue("landed_all", "25_54", "unemployment")[0],
    "Immigrant landing month matches 14-10-0471",
  );
  for (const group of imm.groups) {
    for (const metric of [
      "unemployment",
      "employment",
      "participation",
    ] as const) {
      const value = seenValue(group.key, "25_54", metric)[1];
      check(
        close(group.rates["25_54"][metric], value, 0.001),
        `0471 ${group.key} 25_54 ${metric} matches source`,
      );
    }
  }
  for (const key of ["landed_all", "born_canada"] as const) {
    const aggregate = imm.aggregates[key];
    if (!aggregate) throw new Error(`Missing aggregate ${key}`);
    check(
      aggregate.population_15_plus ===
        pythonRound(seenValue(key, "15_plus", "population")[1] * 1000),
      `0471 aggregate ${key} population matches source`,
    );
    for (const age of ["25_54", "15_plus"] as const) {
      for (const metric of [
        "unemployment",
        "employment",
        "participation",
      ] as const) {
        const value = seenValue(key, age, metric)[1];
        check(
          close(aggregate.rates[age]?.[metric] ?? Number.NaN, value, 0.001),
          `0471 aggregate ${key} ${age} ${metric} matches source`,
        );
      }
    }
  }
  const ageKeys = ["15_24", "25_54", "55_plus"] as const;
  const bornWeights: Record<string, number> = {};
  for (const age of ageKeys) {
    bornWeights[age] = seenValue("born_canada", age, "population")[1];
  }
  const bornTotal = ageKeys.reduce(
    (sum, age) => sum + (bornWeights[age] ?? 0),
    0,
  );
  for (const status of ["landed_all", "born_canada"] as const) {
    for (const metric of [
      "unemployment",
      "employment",
      "participation",
    ] as const) {
      let expected = 0;
      for (const age of ageKeys) {
        expected +=
          (seenValue(status, age, metric)[1] * (bornWeights[age] ?? 0)) /
          bornTotal;
      }
      const standardized = imm.standardized_15_plus[status];
      check(
        close(standardized[metric], expected, 0.02),
        `0471 standardized ${status} ${metric} matches source`,
      );
    }
  }
  const totalPop = seenValue("total_population", "15_plus", "population")[1];
  const outside =
    totalPop -
    seenValue("landed_all", "15_plus", "population")[1] -
    seenValue("born_canada", "15_plus", "population")[1];
  check(
    imm.outside_comparison_groups.population_15_plus ===
      pythonRound(outside * 1000),
    "0471 outside-comparison-group population matches source",
  );
  for (const group of questions.age_context.groups) {
    const key = group.key;
    check(
      close(
        group.employment_rate,
        seenValue("total_population", key, "employment")[1],
        0.001,
      ),
      `0471 total-population employment rate matches for ${key}`,
    );
    check(
      close(
        group.participation_rate,
        seenValue("total_population", key, "participation")[1],
        0.001,
      ),
      `0471 total-population participation rate matches for ${key}`,
    );
  }

  const ageMap: Record<string, string> = {
    "15 to 24 years": "15_24",
    "25 to 54 years": "25_54",
    "55 years and over": "55_plus",
  };
  const rateSeries: Record<
    string,
    Record<string, Array<[string, number]>>
  > = {};
  for (const ageKey of Object.values(ageMap)) {
    rateSeries[ageKey] = { R1: [], R4: [], R8: [] };
  }
  for await (const row of zipCsvRows(ratesZip)) {
    if (
      row.GEO !== "Canada" ||
      row.Gender !== "Total - Gender" ||
      !(row["Age group"] && row["Age group"] in ageMap) ||
      (row.REF_DATE ?? "") < "1996-01" ||
      !row.VALUE
    ) {
      continue;
    }
    const ageKey = ageMap[row["Age group"] ?? ""] as string;
    const code = (row["Supplementary unemployment rates"] ?? "").slice(0, 2);
    if (code === "R1" || code === "R4" || code === "R8") {
      rateSeries[ageKey]?.[code]?.push([row.REF_DATE ?? "", Number(row.VALUE)]);
    }
  }
  const ageLookup: Record<string, Record<string, unknown>> = {};
  for (const group of questions.age_context.groups) {
    ageLookup[group.key] = group as unknown as Record<string, unknown>;
  }
  for (const [key, series] of Object.entries(rateSeries)) {
    for (const code of ["R1", "R4", "R8"]) {
      const points = [...(series[code] ?? [])].sort((a, b) =>
        a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0,
      );
      const window = points.slice(-12);
      const avg = window.reduce((sum, p) => sum + p[1], 0) / window.length;
      check(
        window[window.length - 1]?.[0] === questions.age_context.month,
        `0077 ${key} latest month matches age context`,
      );
      check(
        close(
          Number(ageLookup[key]?.[`${code.toLowerCase()}_avg12`] ?? Number.NaN),
          avg,
          0.011,
        ),
        `0077 ${key} ${code} trailing 12-month average matches`,
      );
    }
  }

  const wanted: Record<string, string> = { "Women+": "women", "Men+": "men" };
  const metrics: Record<string, string> = {
    "Unemployment rate": "unemployment_rate",
    "Employment rate": "employment_rate",
    "Participation rate": "participation_rate",
  };
  const genderSeen = new Map<string, [string, number]>();
  const olderSeen = new Map<string, [string, number]>();
  for await (const row of zipCsvRows(lfsZip)) {
    if (row.GEO === "Canada") {
      const ageGroup = row["Age group"];
      const metricKey = metrics[row["Labour force characteristics"] ?? ""];
      const refDate = row.REF_DATE ?? "";
      if (
        ageGroup === "25 to 54 years" &&
        row.Gender !== undefined &&
        row.Gender in wanted &&
        row["Data type"] === "Seasonally adjusted" &&
        row.Statistics === "Estimate" &&
        metricKey &&
        refDate >= "1996-01" &&
        row.VALUE
      ) {
        const key = `${wanted[row.Gender]}|${metricKey}`;
        const existing = genderSeen.get(key);
        if (existing === undefined || refDate > existing[0]) {
          genderSeen.set(key, [refDate, Number(row.VALUE)]);
        }
      }
      if (
        ageGroup === "55 to 64 years" &&
        row.Gender === "Total - Gender" &&
        (row["Data type"] === "Seasonally adjusted" ||
          row["Data type"] === "Unadjusted") &&
        row.Statistics === "Estimate" &&
        metricKey &&
        refDate >= "1996-01" &&
        row.VALUE
      ) {
        const dtype =
          row["Data type"] === "Seasonally adjusted"
            ? "seasonally_adjusted"
            : "unadjusted";
        const key = `${dtype}|${metricKey}`;
        const existing = olderSeen.get(key);
        if (existing === undefined || refDate > existing[0]) {
          olderSeen.set(key, [refDate, Number(row.VALUE)]);
        }
      }
    }
  }
  const gender = questions.gender_context;
  check(
    gender.month === (genderSeen.get("women|unemployment_rate")?.[0] ?? ""),
    "Gender context month matches 14-10-0287",
  );
  for (const person of ["women", "men"] as const) {
    for (const metric of [
      "unemployment_rate",
      "employment_rate",
      "participation_rate",
    ] as const) {
      const value = genderSeen.get(`${person}|${metric}`)?.[1] ?? Number.NaN;
      check(
        close(gender.groups[person][metric], value, 0.001),
        `0287 ${person} ${metric} matches source`,
      );
    }
  }
  const older = questions.age_context
    .older_55_64 as GenderContext["older_55_64"];
  for (const dtype of ["seasonally_adjusted", "unadjusted"] as const) {
    for (const metric of [
      "employment_rate",
      "participation_rate",
      "unemployment_rate",
    ] as const) {
      const value = olderSeen.get(`${dtype}|${metric}`)?.[1] ?? Number.NaN;
      check(
        close(older[dtype][metric], value, 0.001),
        `0287 55-64 ${dtype} ${metric} matches source`,
      );
    }
  }
}

async function main(): Promise<number> {
  const labour = await loadJson<LabourData>(DEFAULT_LABOUR_OUTPUT);
  const questions = await loadJson<QuestionsData>(DEFAULT_QUESTIONS_OUTPUT);
  check("meta" in labour && "rates" in labour, "labour.json has expected keys");
  check(
    questions.meta.latest.pumf === questions.pumf_r5?.month,
    "PUMF latest month matches",
  );
  verifyInternal(labour, questions);
  await verifyPumfSource(questions);
  await verifyStatcanSources(questions);

  if (FAILURES.length > 0) {
    console.log(`\n${FAILURES.length} of ${CHECKS} checks FAILED:`);
    for (const failure of FAILURES) {
      console.log(`  - ${failure}`);
    }
    return 1;
  }
  console.log(`\nAll ${CHECKS} checks passed.`);
  return 0;
}

if (import.meta.main) {
  try {
    const code = await main();
    process.exit(code);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
