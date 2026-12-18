import { SECTOR_SHORT } from "@/content/rates";
import {
  buildHistoryRows,
  buildHistorySeries,
  type HistoryPoint,
  type HistoryRow,
} from "./charts";
import {
  formatDateLabel,
  formatInt,
  monthLong,
  monthShort,
  quarterLabel,
} from "./format";
import {
  avg12,
  latestPoint,
  type RateValue,
  rollingAvg,
  yearAvg,
} from "./rates";
import type {
  LabourData,
  RateCode,
  RatioPoint,
  SectorRow,
  Series,
} from "./types";
import { RATE_CODES } from "./types";

export interface ProvinceRatioSummary {
  geo: string;
  ratio: number;
}

export interface SiteSummary {
  generatedLabel: string;
  latestLine: string;
  ratio: {
    date: string;
    monthLong: string;
    monthShort: string;
    value: number;
    exact: string;
    rounded: string;
    people: number;
    jobs: number;
    peopleLabel: string;
    jobsLabel: string;
  };
  lfs: {
    rate: number;
    monthShort: string;
    unemploymentThousands: number;
    countLabel: string;
    r4Sa: number;
  };
  rates: {
    monthShort: string;
    avg: Record<RateCode, RateValue>;
    latest: Record<RateCode, RateValue>;
    r8Avg: number;
    r8Latest: number;
    r1Avg: number;
    r4Avg: number;
    r1SharePct: number;
    r8GapAvg: number;
    r8GapLatest: number;
    r1Vs2019: number;
    r4Vs2019: number;
    r8Vs2019: number;
  };
  jv: {
    vacancies: number;
    vacanciesLabel: string;
    rate: number;
    monthShort: string;
  };
  provinces: {
    lowest: ProvinceRatioSummary;
    highest: ProvinceRatioSummary;
    list: ProvinceRatioSummary[];
  };
  sectors: {
    totalRate: number;
    quarterLabel: string;
  };
}

function requireValue<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined)
    throw new Error(`Missing ${label}`);
  return value;
}

function lastOf<T>(items: ReadonlyArray<T> | undefined, label: string): T {
  if (!items || items.length === 0) throw new Error(`Missing ${label}`);
  return items[items.length - 1] as T;
}

export function compactMillions(thousands: number): string {
  return `${(thousands / 1000).toFixed(2)}M`;
}

export function buildSiteSummary(data: LabourData): SiteSummary {
  const ratioSeries = requireValue(data.ratio.Canada, "Canada ratio series");
  const latestRatio = lastOf(ratioSeries, "Canada ratio series");
  const latestLfsRate = latestPoint(
    requireValue(
      data.lfs.Canada?.unemployment_rate,
      "Canada unemployment rate",
    ),
  );
  const latestLfsUnemployment = latestPoint(
    requireValue(data.lfs.Canada?.unemployment, "Canada unemployment level"),
  );
  const jvVacancies = latestPoint(
    requireValue(data.jv.Canada?.vacancies, "Canada vacancies"),
  );
  const jvRate = latestPoint(
    requireValue(data.jv.Canada?.vacancy_rate, "Canada vacancy rate"),
  );
  const canadaRates = requireValue(data.rates.Canada, "Canada rates series");

  const avg = {} as Record<RateCode, RateValue>;
  const latest = {} as Record<RateCode, RateValue>;
  for (const code of RATE_CODES) {
    const series = requireValue(canadaRates[code], `Canada ${code} series`);
    avg[code] = avg12(series);
    latest[code] = latestPoint(series);
  }

  const r1Avg = avg.R1.value;
  const r4Avg = avg.R4.value;
  const r8Avg = avg.R8.value;
  const baseline2019 = {
    r1: yearAvg(requireValue(canadaRates.R1, "Canada R1"), 2019),
    r4: yearAvg(requireValue(canadaRates.R4, "Canada R4"), 2019),
    r8: yearAvg(requireValue(canadaRates.R8, "Canada R8"), 2019),
  };

  const provinces = data.geographies
    .filter((geo) => geo !== "Canada")
    .map((geo) => ({
      geo,
      ratio: lastOf(
        requireValue(data.ratio[geo], `ratio ${geo}`),
        `ratio ${geo}`,
      )[1],
    }))
    .sort((a, b) => a.ratio - b.ratio);
  const lowest = requireValue(provinces[0], "province list");
  const highest = requireValue(
    provinces[provinces.length - 1],
    "province list",
  );
  const ratesMonth = latest.R4.asOf;
  const ratioDate = latestRatio[0];
  const lfsMonth = latestLfsRate.asOf;

  return {
    generatedLabel: formatDateLabel(data.meta.generated_at),
    latestLine: `Jobs ${monthShort(lfsMonth)} · Vacancies ${monthShort(jvVacancies.asOf)}`,
    ratio: {
      date: ratioDate,
      monthLong: monthLong(ratioDate),
      monthShort: monthShort(ratioDate),
      value: latestRatio[1],
      exact: latestRatio[1].toFixed(2),
      rounded: latestRatio[1].toFixed(1),
      people: latestRatio[2],
      jobs: latestRatio[3],
      peopleLabel: formatInt(latestRatio[2]),
      jobsLabel: formatInt(latestRatio[3]),
    },
    lfs: {
      rate: latestLfsRate.value,
      monthShort: monthShort(lfsMonth),
      unemploymentThousands: latestLfsUnemployment.value,
      countLabel: compactMillions(latestLfsUnemployment.value),
      r4Sa: latestLfsRate.value,
    },
    rates: {
      monthShort: monthShort(ratesMonth),
      avg,
      latest,
      r8Avg,
      r8Latest: latest.R8.value,
      r1Avg,
      r4Avg,
      r1SharePct: Math.round((r1Avg / r4Avg) * 100),
      r8GapAvg: r8Avg - r4Avg,
      r8GapLatest: latest.R8.value - latest.R4.value,
      r1Vs2019: baseline2019.r1 === null ? 0 : r1Avg / baseline2019.r1,
      r4Vs2019: baseline2019.r4 === null ? 0 : r4Avg / baseline2019.r4,
      r8Vs2019: baseline2019.r8 === null ? 0 : r8Avg / baseline2019.r8,
    },
    jv: {
      vacancies: jvVacancies.value,
      vacanciesLabel: formatInt(jvVacancies.value),
      rate: jvRate.value,
      monthShort: monthShort(jvVacancies.asOf),
    },
    provinces: { lowest, highest, list: provinces },
    sectors: {
      totalRate: data.sectors.total.vacancy_rate,
      quarterLabel: quarterLabel(data.sectors.quarter),
    },
  };
}

export interface ScoreSparks {
  r4: Series;
  r8: Series;
  r1: Series;
  jobs: Series;
}

export function buildScoreSparks(data: LabourData): ScoreSparks {
  const canada = requireValue(data.rates.Canada, "Canada rates series");
  const jobs = requireValue(data.jv.Canada?.vacancies, "Canada vacancies");
  return {
    r4: rollingAvg(requireValue(canada.R4, "Canada R4")).slice(-60),
    r8: rollingAvg(requireValue(canada.R8, "Canada R8")).slice(-60),
    r1: rollingAvg(requireValue(canada.R1, "Canada R1")).slice(-60),
    jobs: jobs.slice(-60),
  };
}

export interface HistoryModel {
  points: HistoryPoint[];
  rows: HistoryRow[];
}

export function buildHistoryModel(data: LabourData): HistoryModel {
  const canada = requireValue(data.rates.Canada, "Canada rates series");
  const points = buildHistorySeries(canada);
  return { points, rows: buildHistoryRows(points) };
}

export interface ProvinceModel {
  geo: string;
  isCanada: boolean;
  ratio: number;
  ratioMonthShort: string;
  ratioMonthLong: string;
  compareLead: string;
  compareTail: string;
  r4: { value: number; monthShort: string };
  r8: {
    avg: number;
    avgAsOfShort: string;
    latest: number;
    latestMonthShort: string;
  };
  jv: { rate: number; monthShort: string };
  low: { value: number; monthShort: string };
  monthsBelow: number;
  series: RatioPoint[];
}

export function buildProvinceModels(
  data: LabourData,
  summary: SiteSummary,
): ProvinceModel[] {
  const nationalLatest = lastOf(
    requireValue(data.ratio.Canada, "Canada ratio series"),
    "Canada ratio series",
  );
  const nationalRatio = nationalLatest[1];

  return data.geographies.map((geo) => {
    const series = requireValue(data.ratio[geo], `ratio ${geo}`);
    const latest = lastOf(series, `ratio ${geo}`);
    const r4 = latestPoint(
      requireValue(data.lfs[geo]?.unemployment_rate, `unemployment ${geo}`),
    );
    const r8Series = requireValue(data.rates[geo]?.R8, `R8 ${geo}`);
    const r8Avg = avg12(r8Series);
    const r8Latest = latestPoint(r8Series);
    const jv = latestPoint(
      requireValue(data.jv[geo]?.vacancy_rate, `vacancy rate ${geo}`),
    );
    const lowPoint = series.reduce((best, point) =>
      point[1] < best[1] ? point : best,
    );
    const isCanada = geo === "Canada";
    let compareLead = "National benchmark.";
    let compareTail = `Every province sits above the 1.0 line today. ${summary.provinces.lowest.geo} is lowest at ${summary.provinces.lowest.ratio.toFixed(2)}; ${summary.provinces.highest.geo} is highest at ${summary.provinces.highest.ratio.toFixed(2)}.`;
    if (!isCanada) {
      const delta = latest[1] - nationalRatio;
      compareLead =
        Math.abs(delta) < 0.005
          ? "level with"
          : delta > 0
            ? `${delta.toFixed(2)} above`
            : `${Math.abs(delta).toFixed(2)} below`;
      compareTail = `the national ratio of ${nationalRatio.toFixed(2)}.`;
    }
    return {
      geo,
      isCanada,
      ratio: latest[1],
      ratioMonthShort: monthShort(latest[0]),
      ratioMonthLong: monthLong(latest[0]),
      compareLead,
      compareTail,
      r4: { value: r4.value, monthShort: monthShort(r4.asOf) },
      r8: {
        avg: r8Avg.value,
        avgAsOfShort: monthShort(r8Avg.asOf),
        latest: r8Latest.value,
        latestMonthShort: monthShort(r8Latest.asOf),
      },
      jv: { rate: jv.value, monthShort: monthShort(jv.asOf) },
      low: { value: lowPoint[1], monthShort: monthShort(lowPoint[0]) },
      monthsBelow: series.filter((point) => point[1] < 1).length,
      series,
    };
  });
}

export function provinceOrder(
  models: ReadonlyArray<ProvinceModel>,
): ProvinceModel[] {
  const canada = models.find((model) => model.isCanada);
  const provinces = models
    .filter((model) => !model.isCanada)
    .sort((a, b) => a.ratio - b.ratio);
  return canada ? [canada, ...provinces] : provinces;
}

export interface SectorView {
  code: string;
  fullName: string;
  shortName: string;
  vacancyRate: number;
  vacancies: number;
  wage: number;
  aboveTotal: boolean;
}

export interface IndustryModel {
  totalRate: number;
  totalWage: number;
  totalVacancies: number;
  rows: SectorView[];
  top: SectorView;
  mostVacancies: SectorView;
  lowest: SectorView;
}

export function sectorCode(industry: string): string {
  const match = industry.match(/\[([^\]]+)\]$/);
  return match?.[1] ?? "";
}

export function sectorFullName(industry: string): string {
  return industry.replace(/\s*\[[^\]]+\]$/, "");
}

export function buildIndustryModel(data: LabourData): IndustryModel {
  const total = data.sectors.total;
  const rows: SectorView[] = data.sectors.industries.map((row: SectorRow) => {
    const code = sectorCode(row.industry);
    const fullName = sectorFullName(row.industry);
    return {
      code,
      fullName,
      shortName: SECTOR_SHORT[code] ?? fullName,
      vacancyRate: row.vacancy_rate,
      vacancies: row.vacancies ?? 0,
      wage: row.wage,
      aboveTotal: row.vacancy_rate > total.vacancy_rate,
    };
  });
  const top = requireValue(rows[0], "industry rows");
  const mostVacancies = rows.reduce(
    (best, row) => (row.vacancies > best.vacancies ? row : best),
    top,
  );
  const lowest = lastOf(rows, "industry rows");
  return {
    totalRate: total.vacancy_rate,
    totalWage: total.wage,
    totalVacancies: total.vacancies,
    rows,
    top,
    mostVacancies,
    lowest,
  };
}
