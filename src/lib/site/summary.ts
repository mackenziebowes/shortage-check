import {
  formatDateLabel,
  formatInt,
  monthLong,
  monthShort,
  quarterLabel,
} from "../format";
import { avg12, latestPoint, type RateValue, yearAvg } from "../rates";
import type { LabourData, RateCode } from "../types";
import { RATE_CODES } from "../types";
import { lastOf, requireValue } from "./shared";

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

export function compactMillions(thousands: number): string {
  return `${(thousands / 1000).toFixed(2)}M`;
}

export function buildSiteSummary(data: LabourData): SiteSummary {
  const ratioSeries = requireValue(data.ratio.Canada, "Canada ratio series");
  const latestRatio = lastOf(ratioSeries, "Canada ratio series");
  const lfsCanada = requireValue(data.lfs.Canada, "Canada unemployment rate");
  const latestLfsRate = latestPoint(
    requireValue(lfsCanada.unemployment_rate, "Canada unemployment rate"),
  );
  const latestLfsUnemployment = latestPoint(
    requireValue(lfsCanada.unemployment, "Canada unemployment level"),
  );
  const jvCanada = requireValue(data.jv.Canada, "Canada vacancies");
  const jvVacancies = latestPoint(
    requireValue(jvCanada.vacancies, "Canada vacancies"),
  );
  const jvRate = latestPoint(
    requireValue(jvCanada.vacancy_rate, "Canada vacancy rate"),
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
    r1: yearAvg(canadaRates.R1, 2019),
    r4: yearAvg(canadaRates.R4, 2019),
    r8: yearAvg(canadaRates.R8, 2019),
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
  const highest = provinces[provinces.length - 1] as ProvinceRatioSummary;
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
