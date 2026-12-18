import {
  NILF_REASON_LABELS,
  NILF_REASON_SET,
  PUMF_GROUPS,
  type PumfGroupKey,
} from "./constants";
import type { RowSource } from "./csv";
import { formatWithCommas } from "./format";
import { pySum, pythonRound } from "./rounding";
import type { RateSeries } from "./statcan";

export interface PumfMeta {
  persistent_id?: string;
  doi: string;
  doi_url: string;
  title: string;
  publication_date?: string | null;
  version?: number | null;
  file_id?: number;
  filename?: string | null;
  filesize?: number | null;
  md5?: string | null;
  served_md5?: string;
  served_filesize?: number;
}

export interface PumfCounters {
  n: number;
  population: number;
  lf: number;
  lf_n: number;
  unemployed: number;
  unemployed_n: number;
  discouraged: number;
  discouraged_n: number;
  nilf_wanted_work: number;
  nilf_wanted_n: number;
  involuntary_part_time: number;
}

export interface PumfGroupSummary {
  r4: number;
  r5: number;
  r5_minus_r4: number;
  weighted: {
    population: number;
    labour_force: number;
    unemployed: number;
    discouraged: number;
    nilf_wanted_work: number;
    involuntary_part_time: number;
  };
  sample: {
    n: number;
    unemployed: number;
    discouraged: number;
    nilf_wanted_work: number;
  };
  gap_r4_vs_non_immigrant?: number;
  gap_r5_vs_non_immigrant?: number;
  label?: string;
}

export interface PumfScopeSummary {
  label: string;
  groups: Record<PumfGroupKey, PumfGroupSummary>;
  all: PumfGroupSummary;
}

export interface PumfR5 {
  month: string;
  age_primary: string;
  basis: string;
  source: {
    doi: string;
    doi_url: string;
    title: string;
    publication_date: string | null;
    version: number | null;
    filename: string | null;
    md5: string | null;
  };
  categories: Array<{ key: PumfGroupKey; label: string }>;
  scopes: Record<"25_54" | "15_plus", PumfScopeSummary>;
  published_check: {
    month: string;
    r4: number;
    r5: number;
    source_table: string;
    pumf_weighted_r4: number;
    pumf_weighted_r5: number;
    pumf_weighted_r4_3dp: number;
    pumf_weighted_r5_3dp: number;
    matches_rounded: boolean;
  };
  category_note: string;
}

export interface WhyR5Moves {
  month: string;
  published_month: string;
  window_start: string;
  window_end: string;
  discouraged: number;
  r5_minus_r4_pp: number;
  nilf_wanted_work: number;
  labour_force: number;
  discouraged_share_of_lf: number;
  discouraged_share_of_nilf_wanted_work: number | null;
  involuntary_part_time: number;
  rates_latest: Record<string, number>;
  rates_avg12: Record<string, number>;
  nilf_reasons: Array<{
    code: number;
    label: string;
    weighted: number;
    sample: number;
  }>;
  source: string;
}

export interface PumfResult {
  pumf_r5: PumfR5;
  why_r5_moves: WhyR5Moves;
}

export const PUMF_REQUIRED_COLUMNS = [
  "LFSSTAT",
  "IMMIG",
  "AGE_12",
  "YNOLOOK",
  "AVAILABL",
  "WHYPT",
  "FINALWT",
  "SURVYEAR",
  "SURVMNTH",
] as const;

const IMM_TO_KEY: Record<string, PumfGroupKey> = {};
const GROUP_LABELS: Record<PumfGroupKey, string> = {
  landed_le_10: "",
  landed_gt_10: "",
  non_immigrant: "",
};
for (const [key, code, label] of PUMF_GROUPS) {
  IMM_TO_KEY[code] = key;
  GROUP_LABELS[key] = label;
}

function emptyCounter(): PumfCounters {
  return {
    n: 0,
    population: 0,
    lf: 0,
    lf_n: 0,
    unemployed: 0,
    unemployed_n: 0,
    discouraged: 0,
    discouraged_n: 0,
    nilf_wanted_work: 0,
    nilf_wanted_n: 0,
    involuntary_part_time: 0,
  };
}

function addCounter(target: PumfCounters, source: PumfCounters): void {
  target.n += source.n;
  target.population += source.population;
  target.lf += source.lf;
  target.lf_n += source.lf_n;
  target.unemployed += source.unemployed;
  target.unemployed_n += source.unemployed_n;
  target.discouraged += source.discouraged;
  target.discouraged_n += source.discouraged_n;
  target.nilf_wanted_work += source.nilf_wanted_work;
  target.nilf_wanted_n += source.nilf_wanted_n;
  target.involuntary_part_time += source.involuntary_part_time;
}

function parseIntStrict(value: string | undefined): number | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return null;
  return Number.parseInt(trimmed, 10);
}

function parseOptionalInt(
  raw: string,
  label: string,
  row: number,
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseIntStrict(trimmed);
  if (parsed === null) {
    throw new Error(`LFS PUMF has invalid ${label} on row ${row}`);
  }
  return parsed;
}

function pyList(items: Array<string | number>): string {
  return `[${items.map((item) => (typeof item === "string" ? `'${item}'` : String(item))).join(", ")}]`;
}

export function publishedRatesMap(
  ratesCanada: Record<string, RateSeries[]>,
  month: string,
): { latest: Record<string, number>; avg12: Record<string, number> } {
  const latest: Record<string, number> = {};
  const avg12: Record<string, number> = {};
  for (const code of ["R4", "R5", "R6", "R7", "R8"]) {
    const series = ratesCanada[code] ?? [];
    const index = series.findIndex((point) => point[0] === month);
    if (index === -1) {
      throw new Error(`Published ${code} is missing reference month ${month}`);
    }
    const point = series[index];
    if (!point) {
      throw new Error(`Published ${code} is missing reference month ${month}`);
    }
    latest[code] = point[1];
    const window = series.slice(Math.max(0, index - 11), index + 1);
    avg12[code] = pythonRound(
      pySum(window.map((p) => p[1])) / window.length,
      2,
    );
  }
  return { latest, avg12 };
}

export interface ParsePumfOptions {
  minRows?: number;
  minPopulation?: number;
}

export async function parsePumf(
  headers: string[],
  rows: RowSource,
  meta: PumfMeta,
  ratesCanada: Record<string, RateSeries[]>,
  options: ParsePumfOptions = {},
): Promise<PumfResult> {
  const minRows = options.minRows ?? 50000;
  const minPopulation = options.minPopulation ?? 20_000_000;
  const missing = PUMF_REQUIRED_COLUMNS.filter(
    (column) => !headers.includes(column),
  ).sort();
  if (missing.length > 0) {
    throw new Error(`LFS PUMF is missing columns: ${pyList(missing)}`);
  }

  const accum: Record<
    "25_54" | "15_plus",
    Record<PumfGroupKey, PumfCounters>
  > = {
    "25_54": {
      landed_le_10: emptyCounter(),
      landed_gt_10: emptyCounter(),
      non_immigrant: emptyCounter(),
    },
    "15_plus": {
      landed_le_10: emptyCounter(),
      landed_gt_10: emptyCounter(),
      non_immigrant: emptyCounter(),
    },
  };
  const nilfReasons = new Map<number, { weighted: number; sample: number }>();
  for (const [code] of NILF_REASON_LABELS) {
    nilfReasons.set(code, { weighted: 0, sample: 0 });
  }
  const months = new Set<string>();
  let rowCount = 0;

  for await (const row of rows) {
    rowCount += 1;
    let year: number | null;
    let monthNum: number | null;
    let lfsstat: number | null;
    let age: number | null;
    let finalwt: number;
    const immig = (row.IMMIG ?? "").trim();
    try {
      year = parseIntStrict(row.SURVYEAR);
      monthNum = parseIntStrict(row.SURVMNTH);
      lfsstat = parseIntStrict(row.LFSSTAT);
      age = parseIntStrict(row.AGE_12);
      const wtRaw = row.FINALWT;
      if (wtRaw === undefined || wtRaw.trim() === "") {
        throw new Error("empty FINALWT");
      }
      finalwt = Number(wtRaw);
      if (
        year === null ||
        monthNum === null ||
        lfsstat === null ||
        age === null ||
        Number.isNaN(finalwt)
      ) {
        throw new Error("unparseable core field");
      }
    } catch {
      throw new Error(`LFS PUMF has unparseable core field on row ${rowCount}`);
    }
    if (!Number.isFinite(finalwt) || finalwt < 0) {
      throw new Error(`LFS PUMF has invalid FINALWT on row ${rowCount}`);
    }
    if (lfsstat !== 1 && lfsstat !== 2 && lfsstat !== 3 && lfsstat !== 4) {
      throw new Error(
        `LFS PUMF has unexpected LFSSTAT ${lfsstat} on row ${rowCount}`,
      );
    }
    if (!(immig in IMM_TO_KEY)) {
      throw new Error(
        `LFS PUMF has unexpected IMMIG '${immig}' on row ${rowCount}`,
      );
    }
    if (age < 1 || age > 12) {
      throw new Error(
        `LFS PUMF has unexpected AGE_12 ${age} on row ${rowCount}`,
      );
    }
    if (monthNum < 1 || monthNum > 12) {
      throw new Error(
        `LFS PUMF has unexpected SURVMNTH ${monthNum} on row ${rowCount}`,
      );
    }
    months.add(
      `${String(year).padStart(4, "0")}-${String(monthNum).padStart(2, "0")}`,
    );

    const ynolook = parseOptionalInt(row.YNOLOOK ?? "", "YNOLOOK", rowCount);
    if (ynolook !== null && !NILF_REASON_SET.has(ynolook)) {
      throw new Error(
        `LFS PUMF has unexpected YNOLOOK ${ynolook} on row ${rowCount}`,
      );
    }
    const availabl = parseOptionalInt(row.AVAILABL ?? "", "AVAILABL", rowCount);
    if (availabl !== null && availabl !== 1 && availabl !== 2) {
      throw new Error(
        `LFS PUMF has unexpected AVAILABL ${availabl} on row ${rowCount}`,
      );
    }
    const whypt = parseOptionalInt(row.WHYPT ?? "", "WHYPT", rowCount);
    if (whypt !== null && (whypt < 0 || whypt > 7)) {
      throw new Error(
        `LFS PUMF has unexpected WHYPT ${whypt} on row ${rowCount}`,
      );
    }

    const key = IMM_TO_KEY[immig] as PumfGroupKey;
    const inLabourForce = lfsstat === 1 || lfsstat === 2 || lfsstat === 3;
    const unemployed = lfsstat === 3;
    const discouraged = lfsstat === 4 && ynolook === 6 && availabl === 2;
    const nilfWanted = lfsstat === 4 && ynolook !== null;
    const involuntaryPt =
      (lfsstat === 1 || lfsstat === 2) && (whypt === 6 || whypt === 7);

    const scopes: Array<"15_plus" | "25_54"> = ["15_plus"];
    if (age >= 3 && age <= 8) {
      scopes.push("25_54");
    }
    for (const scope of scopes) {
      const bucket = accum[scope][key];
      bucket.n += 1;
      bucket.population += finalwt;
      if (inLabourForce) {
        bucket.lf += finalwt;
        bucket.lf_n += 1;
      }
      if (unemployed) {
        bucket.unemployed += finalwt;
        bucket.unemployed_n += 1;
      }
      if (discouraged) {
        bucket.discouraged += finalwt;
        bucket.discouraged_n += 1;
      }
      if (nilfWanted) {
        bucket.nilf_wanted_work += finalwt;
        bucket.nilf_wanted_n += 1;
      }
      if (involuntaryPt) {
        bucket.involuntary_part_time += finalwt;
      }
    }
    if (nilfWanted) {
      const reason = nilfReasons.get(ynolook as number);
      if (reason) {
        reason.weighted += finalwt;
        reason.sample += 1;
      }
    }
  }

  if (months.size !== 1) {
    throw new Error(
      `LFS PUMF should cover one reference month, found ${pyList([...months].sort())}`,
    );
  }
  const month = [...months][0] as string;
  if (rowCount < minRows) {
    throw new Error(`LFS PUMF has unexpectedly few rows: ${rowCount}`);
  }

  const totalPopulation = pySum(
    PUMF_GROUPS.map(([key]) => accum["15_plus"][key].population),
  );
  if (totalPopulation < minPopulation) {
    throw new Error("LFS PUMF weighted population is implausibly small");
  }

  const { latest: publishedLatest, avg12: publishedAvg12 } = publishedRatesMap(
    ratesCanada,
    month,
  );

  const summarise = (
    counter: PumfCounters,
    base?: PumfCounters,
  ): PumfGroupSummary => {
    const lf = counter.lf;
    const u = counter.unemployed;
    const d = counter.discouraged;
    if (lf <= 0) {
      throw new Error("LFS PUMF group has no labour force");
    }
    const r4 = (u / lf) * 100;
    const r5 = lf + d > 0 ? ((u + d) / (lf + d)) * 100 : r4;
    const entry: PumfGroupSummary = {
      r4: pythonRound(r4, 2),
      r5: pythonRound(r5, 2),
      r5_minus_r4: pythonRound(r5 - r4, 2),
      weighted: {
        population: pythonRound(counter.population),
        labour_force: pythonRound(lf),
        unemployed: pythonRound(u),
        discouraged: pythonRound(d),
        nilf_wanted_work: pythonRound(counter.nilf_wanted_work),
        involuntary_part_time: pythonRound(counter.involuntary_part_time),
      },
      sample: {
        n: counter.n,
        unemployed: counter.unemployed_n,
        discouraged: counter.discouraged_n,
        nilf_wanted_work: counter.nilf_wanted_n,
      },
    };
    if (base) {
      const baseLf = base.lf;
      const baseU = base.unemployed;
      const baseD = base.discouraged;
      const baseR4 = (baseU / baseLf) * 100;
      const baseR5 =
        baseLf + baseD > 0
          ? ((baseU + baseD) / (baseLf + baseD)) * 100
          : baseR4;
      entry.gap_r4_vs_non_immigrant = pythonRound(r4 - baseR4, 2);
      entry.gap_r5_vs_non_immigrant = pythonRound(r5 - baseR5, 2);
    }
    return entry;
  };

  const scopesOut = {} as Record<"25_54" | "15_plus", PumfScopeSummary>;
  for (const scope of ["25_54", "15_plus"] as const) {
    const base = accum[scope].non_immigrant;
    const groups = {} as Record<PumfGroupKey, PumfGroupSummary>;
    for (const [key, , label] of PUMF_GROUPS) {
      const summary = summarise(accum[scope][key], base);
      summary.label = label;
      groups[key] = summary;
    }
    const overall = emptyCounter();
    for (const [key] of PUMF_GROUPS) {
      addCounter(overall, accum[scope][key]);
    }
    scopesOut[scope] = {
      label: scope === "25_54" ? "25–54" : "15+",
      groups,
      all: summarise(overall),
    };
  }

  const all15 = scopesOut["15_plus"].all;
  const nilfTotal = all15.weighted.nilf_wanted_work;
  const discTotal = all15.weighted.discouraged;
  const lfTotal = all15.weighted.labour_force;
  if (discTotal > nilfTotal) {
    throw new Error("Discouraged searchers exceed NILF who wanted work");
  }

  const pumfR5: PumfR5 = {
    month,
    age_primary: "25_54",
    basis:
      "Derived by this project from the LFS public-use microdata file, weighted with FINALWT. R4 = unemployed / labour force. R5 = (unemployed + discouraged) / (labour force + discouraged); discouraged = not in labour force, wanted work because none suitable available, and available.",
    source: {
      doi: meta.doi,
      doi_url: meta.doi_url,
      title: meta.title,
      publication_date: meta.publication_date ?? null,
      version: meta.version ?? null,
      filename: meta.filename ?? null,
      md5: meta.md5 ?? null,
    },
    categories: PUMF_GROUPS.map(([key, , label]) => ({ key, label })),
    scopes: scopesOut,
    published_check: {
      month,
      r4: 0,
      r5: 0,
      source_table: "14-10-0077-01",
      pumf_weighted_r4: 0,
      pumf_weighted_r5: 0,
      pumf_weighted_r4_3dp: 0,
      pumf_weighted_r5_3dp: 0,
      matches_rounded: false,
    },
  };

  const sumU = pySum(
    PUMF_GROUPS.map(([key]) => accum["15_plus"][key].unemployed),
  );
  const sumLf = pySum(PUMF_GROUPS.map(([key]) => accum["15_plus"][key].lf));
  const sumD = pySum(
    PUMF_GROUPS.map(([key]) => accum["15_plus"][key].discouraged),
  );
  const weightedR4 = (sumU / sumLf) * 100;
  const weightedR5 = ((sumU + sumD) / (sumLf + sumD)) * 100;
  const pubR4 = publishedLatest.R4 as number;
  const pubR5 = publishedLatest.R5 as number;
  if (
    Math.abs(weightedR4 - pubR4) > 0.1 ||
    Math.abs(weightedR5 - pubR5) > 0.1
  ) {
    throw new Error(
      `PUMF weighted totals R4 ${weightedR4.toFixed(2)}/R5 ${weightedR5.toFixed(2)} do not match published ${pubR4}/${pubR5} for ${month}`,
    );
  }
  pumfR5.published_check = {
    month,
    r4: pubR4,
    r5: pubR5,
    source_table: "14-10-0077-01",
    pumf_weighted_r4: pythonRound(weightedR4, 2),
    pumf_weighted_r5: pythonRound(weightedR5, 2),
    pumf_weighted_r4_3dp: pythonRound(weightedR4, 3),
    pumf_weighted_r5_3dp: pythonRound(weightedR5, 3),
    matches_rounded:
      pythonRound(weightedR4, 1) === pythonRound(pubR4, 1) &&
      pythonRound(weightedR5, 1) === pythonRound(pubR5, 1),
  };
  const nonImmPop =
    scopesOut["15_plus"].groups.non_immigrant.weighted.population;
  pumfR5.category_note =
    "PUMF IMMIG categories are landed 10 years or less, landed more than 10 years, " +
    `and non-immigrant (all non-landed persons, including non-permanent residents; ` +
    `weighted ${formatWithCommas(nonImmPop)} aged 15+). They are not comparable to table 14-10-0471-01's ` +
    "landed <=5 / >5-10 / >10 / born-in-Canada categories: different groups, and the PUMF " +
    "is a single unadjusted month while table 14-10-0471-01 is a three-month moving average.";

  const r4Points = ratesCanada.R4 ?? [];
  const r4Index = r4Points.findIndex((point) => point[0] === month);
  const avg12Start = r4Points[Math.max(0, r4Index - 11)]?.[0] ?? "";
  const whyR5Moves: WhyR5Moves = {
    month,
    published_month: month,
    window_start: avg12Start,
    window_end: month,
    discouraged: discTotal,
    r5_minus_r4_pp: pythonRound(weightedR5 - weightedR4, 2),
    nilf_wanted_work: nilfTotal,
    labour_force: lfTotal,
    discouraged_share_of_lf: pythonRound((discTotal / lfTotal) * 100, 2),
    discouraged_share_of_nilf_wanted_work:
      nilfTotal !== 0 ? pythonRound((discTotal / nilfTotal) * 100, 1) : null,
    involuntary_part_time: all15.weighted.involuntary_part_time,
    rates_latest: publishedLatest,
    rates_avg12: publishedAvg12,
    nilf_reasons: NILF_REASON_LABELS.map(([code, label]) => ({
      code,
      label,
      weighted: pythonRound(nilfReasons.get(code)?.weighted ?? 0),
      sample: nilfReasons.get(code)?.sample ?? 0,
    })),
    source: "Weighted LFS PUMF; published R4–R8 from table 14-10-0077-01",
  };
  return { pumf_r5: pumfR5, why_r5_moves: whyR5Moves };
}
