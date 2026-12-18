import {
  AGE_META,
  GEOS,
  IMMIGRANT_TABLE,
  TABLES,
  type TableKey,
  type TableSpec,
} from "./constants";
import { formatNoteNumber, formatWithCommas } from "./format";
import type { ImmigrantLanding } from "./immigrants";
import type { PumfResult } from "./pumf";
import { pythonRound } from "./rounding";
import type {
  AgeContext,
  GenderContext,
  JvByGeo,
  LfsByGeo,
  RatesByGeo,
  SectorsResult,
  SeriesMap,
} from "./statcan";

export type RatioPoint = [
  month: string,
  ratio: number,
  unemployedPeople: number,
  jobs: number,
  unemploymentRate: number | null,
  vacancyRate: number | null,
];

export interface RatioByGeo {
  [geo: string]: RatioPoint[];
}

export interface LabourData {
  meta: {
    generated_at: string;
    latest: { lfs: string; rates: string; jv: string; sectors: string | null };
    sources: Array<{
      key: string;
      id: string;
      pid: string;
      title: string;
      cadence: string;
      url: string;
      csv: string;
    }>;
    notes: string[];
  };
  geographies: string[];
  rates: RatesByGeo;
  lfs: LfsByGeo;
  jv: JvByGeo;
  ratio: RatioByGeo;
  sectors: SectorsResult;
}

function toMap(series: Array<[string, number]>): SeriesMap {
  const map: SeriesMap = {};
  for (const [date, value] of series) {
    map[date] = value;
  }
  return map;
}

export function computeRatio(lfs: LfsByGeo, jv: JvByGeo): RatioByGeo {
  const ratio: RatioByGeo = {};
  for (const geo of GEOS) {
    const lfsGeo = lfs[geo];
    const jvGeo = jv[geo];
    const unemployment = toMap(lfsGeo?.unemployment ?? []);
    const unemploymentRate = toMap(lfsGeo?.unemployment_rate ?? []);
    const vacancies = toMap(jvGeo?.vacancies ?? []);
    const vacancyRate = toMap(jvGeo?.vacancy_rate ?? []);
    const months = [
      ...new Set([...Object.keys(unemployment), ...Object.keys(vacancies)]),
    ]
      .filter((month) => month in unemployment && month in vacancies)
      .sort();
    const points: RatioPoint[] = [];
    for (const month of months) {
      const people = pythonRound((unemployment[month] ?? 0) * 1000);
      const jobs = pythonRound(vacancies[month] ?? 0);
      if (jobs <= 0) {
        continue;
      }
      points.push([
        month,
        pythonRound(people / jobs, 3),
        people,
        jobs,
        unemploymentRate[month] ?? null,
        vacancyRate[month] ?? null,
      ]);
    }
    ratio[geo] = points;
  }
  return ratio;
}

export function tableSource(
  key: string,
  table: TableSpec,
  use?: string,
): {
  key: string;
  id: string;
  pid: string;
  title: string;
  cadence: string;
  url: string;
  csv: string;
  use?: string;
} {
  const base: {
    key: string;
    id: string;
    pid: string;
    title: string;
    cadence: string;
    url: string;
    csv: string;
    use?: string;
  } = {
    key,
    id: table.id,
    pid: table.pid,
    title: table.title,
    cadence: table.cadence,
    url: `https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=${table.pid}`,
    csv: `https://www150.statcan.gc.ca/n1/tbl/csv/${table.id}-eng.zip`,
  };
  if (use !== undefined) {
    base.use = use;
  }
  return base;
}

export function buildLabourDataset(
  rates: RatesByGeo,
  ageContext: AgeContext,
  lfs: LfsByGeo,
  jv: JvByGeo,
  sectors: SectorsResult,
  generatedAt: string,
): LabourData {
  void ageContext;
  const ratio = computeRatio(lfs, jv);
  const latestLfs =
    lfs.Canada?.unemployment?.[lfs.Canada.unemployment.length - 1]?.[0] ?? "";
  const latestRates =
    rates.Canada?.R4?.[(rates.Canada.R4?.length ?? 0) - 1]?.[0] ?? "";
  const latestJv =
    jv.Canada?.vacancies?.[jv.Canada.vacancies.length - 1]?.[0] ?? "";
  const meta = {
    generated_at: generatedAt,
    latest: {
      lfs: latestLfs,
      rates: latestRates,
      jv: latestJv,
      sectors: sectors.quarter,
    },
    sources: (Object.keys(TABLES) as TableKey[]).map((key) => {
      const table = TABLES[key];
      return {
        key,
        id: table.id,
        pid: table.pid,
        title: table.title,
        cadence: table.cadence,
        url: `https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=${table.pid}`,
        csv: `https://www150.statcan.gc.ca/n1/tbl/csv/${table.id}-eng.zip`,
      };
    }),
    notes: [
      "R1-R8 are published without seasonal adjustment. The ladder's default view is a trailing 12-month average of the unadjusted monthly values; the latest-month view is raw.",
      "The official unemployment rate and the unemployment level used in the ratio come from table 14-10-0287-01, seasonally adjusted, total gender, 15 years and over.",
      "Job vacancies and the job vacancy rate come from table 14-10-0432-01, seasonally adjusted.",
      "The ratio uses the same month for numerator and denominator, so the latest ratio month is earlier than the latest Labour Force Survey month when the Job Vacancy and Wage Survey lags.",
      "The provincial ratio series has gaps where a provincial vacancy estimate was not published; lines skip those months.",
      "Industry vacancy data are quarterly, unadjusted, and cover top-level NAICS sectors only.",
    ],
  };
  return {
    meta,
    geographies: [...GEOS],
    rates,
    lfs,
    jv,
    ratio,
    sectors,
  };
}

export interface AgeGroupOutput {
  key: string;
  label: string;
  short: string;
  month: string;
  r1_avg12: number;
  r1_latest: number;
  r4_avg12: number;
  r4_latest: number;
  r8_avg12: number;
  r8_latest: number;
  window_start: string;
  window_end: string;
  employment_rate: number;
  participation_rate: number;
  employment_month: string;
}

export interface QuestionsData {
  meta: {
    generated_at: string;
    latest: {
      rates: string;
      immigrants: string;
      lfs: string;
      pumf: string | null;
    };
    sources: Array<Record<string, unknown>>;
    notes: string[];
  };
  immigrant_landing: ImmigrantLanding;
  pumf_r5: PumfResult["pumf_r5"] | null;
  why_r5_moves: PumfResult["why_r5_moves"] | null;
  age_context: {
    month: string;
    window_start: string;
    window_end: string;
    employment_month: string;
    employment_window_start: string;
    basis: string;
    groups: AgeGroupOutput[];
    older_55_64: GenderContext["older_55_64"] | Record<string, never>;
  };
  gender_context: {
    month: string;
    age_group: string;
    basis: string;
    groups: {
      women: { label: string } & GenderContext["women"];
      men: { label: string } & GenderContext["men"];
      total: { label: string } & GenderContext["total"];
    };
  };
}

export function pickPreviousPumf(
  previous: Record<string, unknown> | null,
): PumfResult | null {
  const pumf = previous?.pumf_r5;
  const why = previous?.why_r5_moves;
  if (pumf && why) {
    return structuredClone({
      pumf_r5: pumf,
      why_r5_moves: why,
    }) as unknown as PumfResult;
  }
  return null;
}

export function buildQuestionsDataset(
  ratesData: RatesByGeo,
  ageContext: AgeContext,
  genderContext: GenderContext,
  imm: ImmigrantLanding,
  pumfResult: PumfResult | null,
  generatedAt: string,
): QuestionsData {
  void ratesData;
  const pumfR5 = pumfResult?.pumf_r5 ?? null;
  const whyR5Moves = pumfResult?.why_r5_moves ?? null;

  const firstAge = Object.values(ageContext)[0];
  const ratesMonth = firstAge?.month ?? "";
  const immMonth = imm.month;
  const genderMonth = genderContext.women.month;

  const ageGroups: AgeGroupOutput[] = [];
  for (const [key, label, short] of AGE_META) {
    const base = ageContext[key];
    if (!base) {
      throw new Error(`Missing age context for ${key}`);
    }
    const population = imm.population_age[key];
    if (!population) {
      throw new Error(`Missing population age context for ${key}`);
    }
    ageGroups.push({
      key,
      label,
      short,
      ...base,
      employment_rate: population.employment,
      participation_rate: population.participation,
      employment_month: immMonth,
    });
  }

  const gender = {
    month: genderMonth,
    age_group: "25_54",
    basis:
      "Seasonally adjusted, ages 25–54; table 14-10-0287-01. Statistics Canada category labels are Women+ and Men+.",
    groups: {
      women: { label: "Women+", ...genderContext.women },
      men: { label: "Men+", ...genderContext.men },
      total: { label: "Total", ...genderContext.total },
    },
  };

  const sources: Array<Record<string, unknown>> = [
    tableSource(
      "rates",
      TABLES.rates,
      "Published R1–R8; age-group R1/R4/R8 trailing 12-month context",
    ),
    tableSource(
      "lfs",
      TABLES.lfs,
      "Women+/Men+ 25–54 seasonally adjusted unemployment, employment and participation",
    ),
    tableSource(
      "imm",
      IMMIGRANT_TABLE,
      "Three-month moving average ending latest month, unadjusted, Canada excluding territories: unemployment by years since landing (25–54); 15+ vs 25–54 context; total-population age employment rates",
    ),
  ];
  if (pumfR5) {
    const pumfSource = pumfR5.source;
    sources.push({
      key: "pumf",
      id: "LFS PUMF",
      doi: pumfSource.doi,
      title: pumfSource.title,
      cadence: "monthly",
      url: pumfSource.doi_url,
      publication_date: pumfSource.publication_date,
      use: "Derived R5 by immigrant status; discouraged searchers, NILF and involuntary part-time counts",
    });
  }

  const immWindowStart = imm.window_start;
  const older = (genderContext.older_55_64 ?? {}) as Partial<
    GenderContext["older_55_64"]
  >;
  const oldSa = older.seasonally_adjusted ?? {};
  const oldUnadj = older.unadjusted ?? {};
  const ageWindowStart = firstAge?.window_start ?? "";
  const notes = [
    `Immigrant unemployment by years since landing is from table 14-10-0471-01: three-month moving average ending ${immMonth} (${immWindowStart} to ${immMonth}), unadjusted, Canada excluding territories, total gender. Ages 25–54 are the primary comparison; 15+ is used only for the age-composition context, not by years since landing.`,
    "R5 by immigrant status is derived by this project from the Labour Force Survey public-use microdata file (PUMF), weighted with FINALWT. It is not an official Statistics Canada series and is indicative only for the immigrant subgroups. The PUMF only separates landed 10 years or less, landed more than 10 years, and non-immigrants; PUMF 'non-immigrant' includes all non-landed persons (including non-permanent residents), not just the Canadian-born, and the PUMF is a single unadjusted month. These categories and window are not comparable to table 14-10-0471-01's <=5 / >5-10 / >10 / born-in-Canada categories and three-month average.",
    `Age-context R1/R4/R8 figures are trailing 12-month averages (${ageWindowStart} to ${ratesMonth}) of unadjusted monthly rates from table 14-10-0077-01. Employment and participation rates by age are from table 14-10-0471-01 (three-month moving average ending ${immMonth}, ${immWindowStart} to ${immMonth}, unadjusted, total population); for comparison, 55–64 employment is ${formatNoteNumber(oldSa.employment_rate)}% seasonally adjusted (${formatNoteNumber(oldUnadj.employment_rate)}% unadjusted) in ${oldSa.month ?? genderMonth} from table 14-10-0287-01. The 55+ employment rate largely reflects the retired 65+ share. Women+/Men+ figures are seasonally adjusted ${genderMonth}, ages 25–54, from table 14-10-0287-01; the 0.2-point unemployment difference is within sampling error.`,
    "Discouraged-searcher and NILF counts are weighted PUMF totals; published R4–R8 comparison values are from table 14-10-0077-01 for the PUMF reference month. R5 adds only discouraged searchers; R8 includes discouraged searchers, the waiting group, and a full-time-equivalent portion of involuntary part-time work, and is a labour-underutilization measure, not a headcount.",
    "Age-standardised 15+ comparisons standardise to the born-in-Canada age mix (15–24, 25–54, 55+) using table 14-10-0471-01 populations and rates. Narrowing by years since landing is cross-sectional (different arrival cohorts at one point in time), not longitudinal; it is consistent with a settlement/Canadian-experience effect, not proof of a first-job filter.",
    "Aggregate outcomes cannot test employer intent or hiring discrimination. Immigrant, gender and age gaps are consistent with several explanations, including age composition, age at arrival, credentials, language, networks, selection, and employer screens such as 'Canadian experience'. Audits, job-ad analysis and hiring-funnel data would be needed to test employer behaviour directly.",
  ];
  if (pumfR5) {
    const keys = ["landed_le_10", "landed_gt_10", "non_immigrant"] as const;
    const s25 = keys
      .map((k) => String(pumfR5.scopes["25_54"].groups[k].sample.discouraged))
      .join(" / ");
    const s15 = keys
      .map((k) => String(pumfR5.scopes["15_plus"].groups[k].sample.discouraged))
      .join(" / ");
    const w25 = (["landed_le_10", "landed_gt_10"] as const)
      .map((k) =>
        formatWithCommas(pumfR5.scopes["25_54"].groups[k].weighted.discouraged),
      )
      .join(" and ");
    const check = pumfR5.published_check;
    notes.splice(
      2,
      0,
      `The PUMF is a single unadjusted month (${pumfR5.month}); table 14-10-0471-01 is a three-month average (ending ${immMonth}) and uses different immigrant categories. Discouraged-searcher cells for the immigrant groups are tiny: ages 25–54 had ${s25} unweighted discouraged searchers (landed ≤10 / landed >10 / non-immigrant), with weighted counts of ${w25} for the two immigrant groups (below StatCan's 1,500 suppression threshold for Canada); ages 15+ had ${s15}. R5-minus-R4 increments for the immigrant groups are under 0.1 point, so do not compare discouragement across groups. Approximate R4 SEs for 25–54 are about ±0.5 pp (≤10 years), ±0.4 pp (>10 years) and ±0.16 pp (non-immigrant). Weighted totals reproduce published ${pumfR5.month} unadjusted R4 ${formatNoteNumber(check.pumf_weighted_r4_3dp)}%→${formatNoteNumber(check.r4)}% and R5 ${formatNoteNumber(check.pumf_weighted_r5_3dp)}%→${formatNoteNumber(check.r5)}%.`,
    );
  }

  const meta = {
    generated_at: generatedAt,
    latest: {
      rates: ratesMonth,
      immigrants: immMonth,
      lfs: genderMonth,
      pumf: pumfR5 ? pumfR5.month : null,
    },
    sources,
    notes,
  };

  return {
    meta,
    immigrant_landing: imm,
    pumf_r5: pumfR5,
    why_r5_moves: whyR5Moves,
    age_context: {
      month: ratesMonth,
      window_start: ageWindowStart,
      window_end: ratesMonth,
      employment_month: immMonth,
      employment_window_start: immWindowStart,
      basis:
        "R1/R4/R8: trailing 12-month average of unadjusted monthly rates (table 14-10-0077-01). Employment and participation: three-month moving average ending latest month, unadjusted, total population (table 14-10-0471-01).",
      groups: ageGroups,
      older_55_64: older as GenderContext["older_55_64"],
    },
    gender_context: gender,
  };
}
