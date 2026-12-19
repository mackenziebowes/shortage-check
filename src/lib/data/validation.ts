import { GEOS, RATE_CODES } from "./constants";
import type { LabourData, QuestionsData } from "./schemas";

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Fail loudly if a source table changes shape or stops publishing. */
export function validateLabour(data: LabourData): void {
  for (const geo of GEOS) {
    for (const code of RATE_CODES) {
      const series = data.rates[geo]?.[code] ?? [];
      if (series.length < 100) {
        throw new Error(`Short or missing rate series: ${geo} ${code}`);
      }
    }
    if ((data.lfs[geo]?.unemployment_rate ?? []).length < 100) {
      throw new Error(`Short or missing LFS series: ${geo}`);
    }
    if ((data.jv[geo]?.vacancies ?? []).length < 50) {
      throw new Error(`Short or missing vacancy series: ${geo}`);
    }
    const ratio = data.ratio[geo] ?? [];
    if (ratio.length < 50) {
      throw new Error(`Short or missing ratio series: ${geo}`);
    }
    const last = ratio[ratio.length - 1];
    if (!last || last[0] < "2024-01") {
      throw new Error(`Stale ratio series: ${geo}`);
    }
  }
  if (data.sectors.industries.length < 15) {
    throw new Error("Industry table did not contain enough top-level sectors");
  }
  const total: (typeof data.sectors)["total"] | null = data.sectors.total;
  if (total === null) {
    throw new Error("Industry table is missing the all-industries total");
  }
}

export function validateQuestions(
  data: QuestionsData,
  log: (message: string) => void = () => {},
): void {
  const raw = data as unknown as Obj;
  const meta = raw.meta as Obj | undefined;
  if (
    !meta?.sources ||
    (Array.isArray(meta.sources) && meta.sources.length === 0)
  ) {
    throw new Error("Questions dataset is missing sources");
  }
  const imm = raw.immigrant_landing as Obj | undefined;
  if (!imm || ((imm.month as string | undefined) ?? "") < "2024-01") {
    throw new Error("Immigrant landing data is missing or stale");
  }
  const immGroups = (imm.groups as Obj[] | undefined) ?? [];
  if (immGroups.length !== 4) {
    throw new Error("Immigrant landing table should have four groups");
  }
  for (const group of immGroups) {
    const rates = ((group.rates as Obj | undefined)?.["25_54"] ?? {}) as Obj;
    if ("15_plus" in ((group.rates as Obj | undefined) ?? {})) {
      throw new Error(
        "Immigrant landing groups must not expose 15+ rates by duration",
      );
    }
    for (const metric of ["unemployment", "employment", "participation"]) {
      const value = rates[metric];
      if (!isNumber(value) || !(value >= 0 && value <= 100)) {
        throw new Error(
          `Invalid immigrant rate: ${String(group.key)} 25_54 ${metric}`,
        );
      }
    }
  }
  const aggregates = (imm.aggregates as Obj | undefined) ?? {};
  for (const key of ["landed_all", "born_canada"]) {
    if (!(key in aggregates)) {
      throw new Error(`Missing immigrant aggregate ${key}`);
    }
    const aggregate = aggregates[key] as Obj;
    if (!aggregate.population_15_plus) {
      throw new Error(`Missing immigrant aggregate population ${key}`);
    }
    const aggregateRates = (aggregate.rates as Obj | undefined) ?? {};
    for (const age of ["25_54", "15_plus"]) {
      const ageRates = (aggregateRates[age] as Obj | undefined) ?? {};
      for (const metric of ["unemployment", "employment", "participation"]) {
        const value = ageRates[metric];
        if (!isNumber(value) || !(value >= 0 && value <= 100)) {
          throw new Error(
            `Invalid immigrant aggregate: ${key} ${age} ${metric}`,
          );
        }
      }
    }
  }
  if (
    !("standardized_15_plus" in imm) ||
    !("outside_comparison_groups" in imm)
  ) {
    throw new Error("Immigrant age-composition context is missing");
  }

  const age = (raw.age_context as Obj | undefined) ?? {};
  const ageGroups = (age.groups as Obj[] | undefined) ?? [];
  if (
    ((age.month as string | undefined) ?? "") < "2024-01" ||
    ageGroups.length !== 3
  ) {
    throw new Error("Age context is missing or stale");
  }
  const older = (age.older_55_64 as Obj | undefined) ?? {};
  if (
    !isObject(older.seasonally_adjusted) ||
    Object.keys(older.seasonally_adjusted).length === 0
  ) {
    throw new Error("55–64 comparison context is missing");
  }
  for (const group of ageGroups) {
    for (const key of [
      "r1_avg12",
      "r4_avg12",
      "r8_avg12",
      "employment_rate",
      "participation_rate",
    ]) {
      const value = group[key];
      if (!isNumber(value) || !(value >= 0 && value <= 100)) {
        throw new Error(
          `Invalid age-context value: ${String(group.key)} ${key}`,
        );
      }
    }
    if ((group.r8_avg12 as number) < (group.r4_avg12 as number)) {
      throw new Error(`R8 below R4 in age context for ${String(group.key)}`);
    }
  }

  const gender = (raw.gender_context as Obj | undefined) ?? {};
  if (((gender.month as string | undefined) ?? "") < "2024-01") {
    throw new Error("Gender context is missing or stale");
  }
  const genderGroups = (gender.groups as Obj | undefined) ?? {};
  for (const key of ["women", "men"]) {
    const group = (genderGroups[key] as Obj | undefined) ?? {};
    for (const metric of [
      "unemployment_rate",
      "employment_rate",
      "participation_rate",
    ]) {
      const value = group[metric];
      if (!isNumber(value) || !(value >= 0 && value <= 100)) {
        throw new Error(`Invalid gender-context value: ${key} ${metric}`);
      }
    }
  }

  const pumf = raw.pumf_r5 as Obj | null | undefined;
  const why = raw.why_r5_moves as Obj | null | undefined;
  if (Boolean(pumf) !== Boolean(why)) {
    throw new Error(
      "PUMF-derived sections should be present or absent together",
    );
  }
  if (pumf && why) {
    if (((pumf.month as string | undefined) ?? "") < "2024-01") {
      throw new Error("PUMF-derived data is stale");
    }
    if (!pumf.category_note) {
      throw new Error("PUMF category note is missing");
    }
    if (((pumf.categories as unknown[]) ?? []).length !== 3) {
      throw new Error("PUMF should have three immigrant-status categories");
    }
    const scopes = (pumf.scopes as Obj | undefined) ?? {};
    for (const scopeKey of ["25_54", "15_plus"]) {
      const scope = scopes[scopeKey] as Obj | undefined;
      if (!scope) {
        throw new Error(`Missing PUMF scope ${scopeKey}`);
      }
      const groups = (scope.groups as Obj | undefined) ?? {};
      for (const key of ["landed_le_10", "landed_gt_10", "non_immigrant"]) {
        const entry = groups[key] as Obj | undefined;
        if (!entry) {
          throw new Error(`Missing PUMF group ${scopeKey} ${key}`);
        }
        const r4 = entry.r4;
        const r5 = entry.r5;
        if (
          !isNumber(r4) ||
          !isNumber(r5) ||
          !(r4 >= 0 && r4 <= 50 && r5 >= 0 && r5 <= 50)
        ) {
          throw new Error(`Implausible PUMF rate ${scopeKey} ${key}`);
        }
        const r5MinusR4 = entry.r5_minus_r4;
        if (!isNumber(r5MinusR4) || Math.abs(r5 - r4 - r5MinusR4) > 0.02) {
          throw new Error(`Inconsistent PUMF delta ${scopeKey} ${key}`);
        }
        const weighted = (entry.weighted as Obj | undefined) ?? {};
        const discouraged = weighted.discouraged;
        if (!isNumber(discouraged) || discouraged < 0) {
          throw new Error("Negative discouraged count");
        }
      }
      const all = scope.all as Obj | undefined;
      if (!all) {
        throw new Error(`Missing PUMF all for ${scopeKey}`);
      }
      if ((all.r5 as number) < (all.r4 as number)) {
        throw new Error(`PUMF R5 below R4 for ${scopeKey}`);
      }
    }
    const check = (pumf.published_check as Obj | undefined) ?? {};
    if (check.source_table !== "14-10-0077-01") {
      throw new Error("PUMF published validation is missing");
    }
    if (!check.matches_rounded) {
      log(
        "  WARNING: PUMF totals do not round to published R4/R5 exactly; within tolerance.",
      );
    }
    const discouraged = why.discouraged;
    const nilf = why.nilf_wanted_work;
    const lf = why.labour_force;
    if (
      !isNumber(discouraged) ||
      !isNumber(nilf) ||
      !isNumber(lf) ||
      !(0 < discouraged && discouraged <= nilf && nilf <= lf)
    ) {
      throw new Error("Inconsistent discouraged/NILF/labour-force counts");
    }
    const ratesLatest = (why.rates_latest as Obj | undefined) ?? {};
    const ratesAvg12 = (why.rates_avg12 as Obj | undefined) ?? {};
    for (const code of ["R4", "R5", "R6", "R7", "R8"]) {
      if (!(code in ratesLatest) || !(code in ratesAvg12)) {
        throw new Error(`Missing published rate ${code} in why_r5_moves`);
      }
    }
    if ((ratesLatest.R8 as number) <= (ratesLatest.R4 as number)) {
      throw new Error("R8 should exceed R4");
    }
  }
}
