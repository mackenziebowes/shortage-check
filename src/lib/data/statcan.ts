import { GEOS, RATE_CODES } from "./constants";
import type { Row } from "./csv";
import { pySum, pythonRound } from "./rounding";

export type RowSource = AsyncIterable<Row> | Iterable<Row>;

export type RateSeries = [month: string, value: number];
export type RatesByGeo = Record<string, Record<string, RateSeries[]>>;
export type SeriesMap = Record<string, number | null>;

export interface AgeContextEntry {
  month: string;
  r1_avg12: number;
  r1_latest: number;
  r4_avg12: number;
  r4_latest: number;
  r8_avg12: number;
  r8_latest: number;
  window_start: string;
  window_end: string;
}

export type AgeContext = Record<string, AgeContextEntry>;

export interface LfsSeries {
  unemployment: RateSeries[];
  unemployment_rate: RateSeries[];
}

export type LfsByGeo = Record<string, LfsSeries>;

export interface LfsRateContext {
  month: string;
  unemployment_rate: number;
  employment_rate: number;
  participation_rate: number;
}

export interface OlderLfsContext {
  month: string;
  employment_rate: number;
  participation_rate: number;
  unemployment_rate: number;
}

export interface GenderContext {
  women: LfsRateContext;
  men: LfsRateContext;
  total: LfsRateContext;
  older_55_64: {
    age_group: string;
    basis: string;
    seasonally_adjusted: OlderLfsContext;
    unadjusted: OlderLfsContext;
  };
}

export interface JvSeries {
  vacancies: RateSeries[];
  vacancy_rate: RateSeries[];
}

export type JvByGeo = Record<string, JvSeries>;

export interface SectorRow {
  industry: string;
  vacancy_rate: number | null;
  vacancies: number | null;
  wage: number | null;
}

export interface SectorsResult {
  quarter: string | null;
  total: SectorRow | null;
  industries: SectorRow[];
}

const RATE_CODE_SET = new Set<string>(RATE_CODES);

async function forEachRow(
  source: RowSource,
  fn: (row: Row) => void,
): Promise<void> {
  for await (const row of source) {
    fn(row);
  }
}

function sortSeries(points: RateSeries[]): RateSeries[] {
  return points.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

export async function parseRates(
  rows: RowSource,
): Promise<{ data: RatesByGeo; ageContext: AgeContext }> {
  const data: RatesByGeo = {};
  for (const geo of GEOS) {
    const entry: Record<string, RateSeries[]> = {};
    for (let i = 1; i <= 8; i += 1) {
      entry[`R${i}`] = [];
    }
    data[geo] = entry;
  }
  const ageMap: Record<string, string> = {
    "15 to 24 years": "15_24",
    "25 to 54 years": "25_54",
    "55 years and over": "55_plus",
  };
  const ageSeries: Record<string, Record<string, RateSeries[]>> = {};
  for (const key of Object.values(ageMap)) {
    ageSeries[key] = { R1: [], R4: [], R8: [] };
  }

  await forEachRow(rows, (row) => {
    const geo = row.GEO ?? "";
    const code = (row["Supplementary unemployment rates"] ?? "").slice(0, 2);
    const age = row["Age group"];
    const ageKey = age !== undefined ? ageMap[age] : undefined;
    if (
      geo === "Canada" &&
      row.Gender === "Total - Gender" &&
      ageKey &&
      (row.REF_DATE ?? "") >= "1996-01" &&
      row.VALUE &&
      (code === "R1" || code === "R4" || code === "R8")
    ) {
      ageSeries[ageKey]?.[code]?.push([row.REF_DATE ?? "", Number(row.VALUE)]);
    }
    if (
      !(geo in data) ||
      row.Gender !== "Total - Gender" ||
      row["Age group"] !== "15 years and over" ||
      (row.REF_DATE ?? "") < "1996-01" ||
      !row.VALUE
    ) {
      return;
    }
    if (RATE_CODE_SET.has(code)) {
      data[geo]?.[code]?.push([row.REF_DATE ?? "", Number(row.VALUE)]);
    }
  });

  const ageContext: AgeContext = {};
  for (const [key, series] of Object.entries(ageSeries)) {
    for (const points of Object.values(series)) {
      sortSeries(points);
    }
    const r4 = series.R4 ?? [];
    const month = r4.length > 0 ? r4[r4.length - 1]?.[0] : null;
    if (
      !month ||
      Object.values(series).some(
        (points) =>
          points.length === 0 || points[points.length - 1]?.[0] !== month,
      )
    ) {
      throw new Error(
        `Age-specific rate series missing or misaligned for ${key}`,
      );
    }
    const entry = {
      month,
      r1_avg12: 0,
      r1_latest: 0,
      r4_avg12: 0,
      r4_latest: 0,
      r8_avg12: 0,
      r8_latest: 0,
      window_start: "",
      window_end: month,
    };
    for (const code of ["R1", "R4", "R8"]) {
      const points = series[code] ?? [];
      if (points.length < 12) {
        throw new Error(`Short age-specific rate series: ${key} ${code}`);
      }
      const recent = points.slice(-12);
      const avg12 = pythonRound(pySum(recent.map((p) => p[1])) / 12, 2);
      entry[
        `${code.toLowerCase()}_avg12` as "r1_avg12" | "r4_avg12" | "r8_avg12"
      ] = avg12;
      entry[
        `${code.toLowerCase()}_latest` as
          | "r1_latest"
          | "r4_latest"
          | "r8_latest"
      ] = points[points.length - 1]?.[1] ?? 0;
    }
    // window_start is derived from R4's trailing 12-month window.
    entry.window_start = r4[r4.length - 12]?.[0] ?? "";
    ageContext[key] = entry;
  }
  return { data, ageContext };
}

export async function parseLfs(
  rows: RowSource,
): Promise<{ data: LfsByGeo; genderContext: GenderContext }> {
  const want: Record<string, keyof LfsSeries> = {
    Unemployment: "unemployment",
    "Unemployment rate": "unemployment_rate",
  };
  const data: LfsByGeo = {};
  for (const geo of GEOS) {
    data[geo] = { unemployment: [], unemployment_rate: [] };
  }
  const genderMap: Record<string, string> = {
    "Women+": "women",
    "Men+": "men",
    "Total - Gender": "total",
  };
  const rateMap: Record<string, string> = {
    "Unemployment rate": "unemployment_rate",
    "Employment rate": "employment_rate",
    "Participation rate": "participation_rate",
  };
  const genderSeries: Record<string, Record<string, RateSeries[]>> = {};
  for (const key of Object.values(genderMap)) {
    genderSeries[key] = {};
    for (const metric of Object.values(rateMap)) {
      (genderSeries[key] as Record<string, RateSeries[]>)[metric] = [];
    }
  }
  const olderSeries: Record<string, Record<string, RateSeries[]>> = {};
  for (const key of ["sa", "unadjusted"]) {
    olderSeries[key] = {};
    for (const metric of Object.values(rateMap)) {
      (olderSeries[key] as Record<string, RateSeries[]>)[metric] = [];
    }
  }

  await forEachRow(rows, (row) => {
    const geo = row.GEO ?? "";
    const ageGroup = row["Age group"];
    const genderKey =
      row.Gender !== undefined ? genderMap[row.Gender] : undefined;
    const characteristic = row["Labour force characteristics"];
    const metric =
      characteristic !== undefined ? rateMap[characteristic] : undefined;
    const refDate = row.REF_DATE ?? "";

    if (
      geo === "Canada" &&
      ageGroup === "25 to 54 years" &&
      genderKey &&
      row["Data type"] === "Seasonally adjusted" &&
      row.Statistics === "Estimate" &&
      metric &&
      refDate >= "1996-01" &&
      row.VALUE
    ) {
      genderSeries[genderKey]?.[metric]?.push([refDate, Number(row.VALUE)]);
    }

    if (
      geo === "Canada" &&
      ageGroup === "55 to 64 years" &&
      row.Gender === "Total - Gender" &&
      (row["Data type"] === "Seasonally adjusted" ||
        row["Data type"] === "Unadjusted") &&
      row.Statistics === "Estimate" &&
      metric &&
      refDate >= "1996-01" &&
      row.VALUE
    ) {
      const dtype =
        row["Data type"] === "Seasonally adjusted" ? "sa" : "unadjusted";
      olderSeries[dtype]?.[metric]?.push([refDate, Number(row.VALUE)]);
    }

    const key = characteristic !== undefined ? want[characteristic] : undefined;
    if (
      key === undefined ||
      !(geo in data) ||
      row.Gender !== "Total - Gender" ||
      row["Age group"] !== "15 years and over" ||
      row["Data type"] !== "Seasonally adjusted" ||
      row.Statistics !== "Estimate" ||
      refDate < "1996-01" ||
      !row.VALUE
    ) {
      return;
    }
    data[geo]?.[key]?.push([refDate, Number(row.VALUE)]);
  });

  const genderContext: Partial<GenderContext> & Record<string, unknown> = {};
  for (const [key, series] of Object.entries(genderSeries)) {
    for (const points of Object.values(series)) {
      sortSeries(points);
    }
    const ur = series.unemployment_rate ?? [];
    const month = ur.length > 0 ? ur[ur.length - 1]?.[0] : null;
    if (
      !month ||
      Object.values(series).some(
        (points) =>
          points.length === 0 || points[points.length - 1]?.[0] !== month,
      )
    ) {
      throw new Error(
        `Gender-specific LFS series missing or misaligned for ${key}`,
      );
    }
    genderContext[key] = {
      month,
      unemployment_rate: ur[ur.length - 1]?.[1] ?? 0,
      employment_rate:
        series.employment_rate?.[series.employment_rate.length - 1]?.[1] ?? 0,
      participation_rate:
        series.participation_rate?.[
          series.participation_rate.length - 1
        ]?.[1] ?? 0,
    };
  }
  const older: {
    age_group: string;
    basis: string;
    seasonally_adjusted?: OlderLfsContext;
    unadjusted?: OlderLfsContext;
  } = {
    age_group: "55–64",
    basis: "Total gender; table 14-10-0287-01",
  };
  for (const [dtype, label] of [
    ["sa", "seasonally_adjusted"],
    ["unadjusted", "unadjusted"],
  ] as const) {
    const series = olderSeries[dtype] ?? {};
    for (const points of Object.values(series)) {
      sortSeries(points);
    }
    const er = series.employment_rate ?? [];
    const month = er.length > 0 ? er[er.length - 1]?.[0] : null;
    if (
      !month ||
      Object.values(series).some(
        (points) =>
          points.length === 0 || points[points.length - 1]?.[0] !== month,
      )
    ) {
      throw new Error(`55-64 LFS series missing or misaligned for ${dtype}`);
    }
    older[label] = {
      month,
      employment_rate: er[er.length - 1]?.[1] ?? 0,
      participation_rate:
        series.participation_rate?.[
          series.participation_rate.length - 1
        ]?.[1] ?? 0,
      unemployment_rate:
        series.unemployment_rate?.[series.unemployment_rate.length - 1]?.[1] ??
        0,
    };
  }
  genderContext.older_55_64 = older as GenderContext["older_55_64"];
  return { data, genderContext: genderContext as GenderContext };
}

export async function parseJv(rows: RowSource): Promise<JvByGeo> {
  const want: Record<string, keyof JvSeries> = {
    "Job vacancies": "vacancies",
    "Job vacancy rate": "vacancy_rate",
  };
  const data: JvByGeo = {};
  for (const geo of GEOS) {
    data[geo] = { vacancies: [], vacancy_rate: [] };
  }
  await forEachRow(rows, (row) => {
    const geo = row.GEO ?? "";
    const key = row.Statistics !== undefined ? want[row.Statistics] : undefined;
    if (!(geo in data) || key === undefined || !row.VALUE) {
      return;
    }
    data[geo]?.[key]?.push([row.REF_DATE ?? "", Number(row.VALUE)]);
  });
  return data;
}

const TOP_LEVEL = /\[(\d{2}|31-33|44-45|48-49)\]$/;

interface SectorRawRow {
  industry: string;
  statistic: string;
  value: number | null;
  symbol: string;
}

export async function parseSectors(rows: RowSource): Promise<SectorsResult> {
  let rawRows: SectorRawRow[] = [];
  let quarter: string | null = null;
  await forEachRow(rows, (row) => {
    if (row.GEO !== "Canada") {
      return;
    }
    if (quarter === null || (row.REF_DATE ?? "") > quarter) {
      quarter = row.REF_DATE ?? "";
      rawRows = [];
    }
    if (row.REF_DATE !== quarter) {
      return;
    }
    const industry =
      row["North American Industry Classification System (NAICS)"] ?? "";
    if (!(TOP_LEVEL.test(industry) || industry === "Total, all industries")) {
      return;
    }
    rawRows.push({
      industry,
      statistic: row.Statistics ?? "",
      value: row.VALUE ? Number(row.VALUE) : null,
      symbol: row.SYMBOL ?? "",
    });
  });

  const grouped = new Map<string, SectorRow>();
  for (const row of rawRows) {
    let item = grouped.get(row.industry);
    if (!item) {
      item = {
        industry: row.industry,
        vacancy_rate: null,
        vacancies: null,
        wage: null,
      };
      grouped.set(row.industry, item);
    }
    if (row.statistic === "Job vacancy rate") {
      item.vacancy_rate = row.value;
    } else if (row.statistic === "Job vacancies") {
      item.vacancies = row.value;
    } else if (row.statistic === "Average offered hourly wage") {
      item.wage = row.value;
    }
  }
  const total = grouped.get("Total, all industries") ?? null;
  grouped.delete("Total, all industries");
  const industries = [...grouped.values()]
    .filter((x) => x.vacancy_rate !== null)
    .sort((a, b) => {
      const diff = (b.vacancy_rate ?? 0) - (a.vacancy_rate ?? 0);
      if (diff !== 0) return diff;
      return a.industry < b.industry ? -1 : a.industry > b.industry ? 1 : 0;
    });
  return { quarter, total, industries };
}
