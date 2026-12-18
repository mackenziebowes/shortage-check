export type RateCode = "R1" | "R2" | "R3" | "R4" | "R5" | "R6" | "R7" | "R8";
export const RATE_CODES: readonly RateCode[] = [
  "R1",
  "R2",
  "R3",
  "R4",
  "R5",
  "R6",
  "R7",
  "R8",
];

export type MonthValue = readonly [date: string, value: number];
export type Series = ReadonlyArray<MonthValue>;

/** [month, ratio, unemployed people, vacancies, unemployment rate, vacancy rate] */
export type RatioPoint = readonly [
  date: string,
  ratio: number,
  unemployed: number,
  vacancies: number,
  unemploymentRate: number | null,
  vacancyRate: number | null,
];

export type RateMode = "avg12" | "latest";

export interface SourceMeta {
  key: string;
  id: string;
  pid: string;
  title: string;
  cadence: string;
  url: string;
  csv: string;
}

export interface LabourMeta {
  generated_at: string;
  latest: { lfs: string; rates: string; jv: string; sectors: string };
  sources: SourceMeta[];
  notes: string[];
}

export interface SectorTotal {
  industry: string;
  vacancy_rate: number;
  vacancies: number;
  wage: number;
}

export interface SectorRow extends SectorTotal {
  industry: string;
  symbol?: string;
}

export interface SectorsData {
  quarter: string;
  total: SectorTotal;
  industries: SectorRow[];
}

export interface LabourData {
  meta: LabourMeta;
  geographies: string[];
  rates: Record<string, Record<RateCode, Series>>;
  lfs: Record<string, { unemployment: Series; unemployment_rate: Series }>;
  jv: Record<string, { vacancies: Series; vacancy_rate: Series }>;
  ratio: Record<string, RatioPoint[]>;
  sectors: SectorsData;
}

export interface LandingRates {
  unemployment: number;
  employment: number;
  participation: number;
}

export interface LandingGroup {
  key: string;
  label: string;
  short: string;
  rates: { "25_54": LandingRates };
}

export interface LandingAggregate {
  key: string;
  population_15_15?: number;
  population_15_plus: number;
  rates: { "25_54": LandingRates; "15_plus": LandingRates };
}

export interface ImmigrantLanding {
  month: string;
  window_start: string;
  window_end: string;
  basis: string;
  age_primary: string;
  groups: LandingGroup[];
  aggregates: { landed_all: LandingAggregate; born_canada: LandingAggregate };
  population_age: Record<string, LandingRates & { label: string }>;
  age_shares_15_plus: Record<string, Record<string, number>>;
  standardized_15_plus: {
    basis: string;
    landed_all: {
      unemployment: number;
      employment: number;
      participation: number;
    };
    born_canada: {
      unemployment: number;
      employment: number;
      participation: number;
    };
  };
  outside_comparison_groups: {
    population_15_plus: number;
    share_15_plus: number;
  };
}

export interface PumfGroup {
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
  gap_r4_vs_non_immigrant: number;
  gap_r5_vs_non_immigrant: number;
  label: string;
}

export interface PumfScope {
  label: string;
  groups: Record<string, PumfGroup>;
  all: PumfGroup;
}

export interface QuestionsData {
  meta: {
    generated_at: string;
    latest: Record<string, string>;
    sources: SourceMeta[];
    notes: string[];
  };
  immigrant_landing: ImmigrantLanding;
  pumf_r5: {
    month: string;
    basis: string;
    source: {
      doi: string;
      doi_url: string;
      title: string;
      [key: string]: unknown;
    };
    categories: Array<{ key: string; label: string }>;
    scopes: { "25_54": PumfScope; "15_plus": PumfScope };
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
  } | null;
  why_r5_moves: {
    month: string;
    window_start: string;
    window_end: string;
    discouraged: number;
    r5_minus_r4_pp: number;
    nilf_wanted_work: number;
    labour_force: number;
    discouraged_share_of_lf: number;
    discouraged_share_of_nilf_wanted_work: number;
    involuntary_part_time: number;
    rates_latest: Record<"R4" | "R5" | "R6" | "R7" | "R8", number>;
    rates_avg12: Record<"R4" | "R5" | "R6" | "R7" | "R8", number>;
    nilf_reasons: Array<{
      code: number;
      label: string;
      weighted: number;
      sample: number;
    }>;
    source: string;
  } | null;
  age_context: {
    month: string;
    window_start: string;
    window_end: string;
    employment_month: string;
    employment_window_start: string;
    basis: string;
    groups: Array<{
      key: string;
      label: string;
      short: string;
      r1_avg12: number;
      r4_avg12: number;
      r8_avg12: number;
      employment_rate: number;
      participation_rate: number;
    }>;
    older_55_64: {
      age_group: string;
      basis: string;
      seasonally_adjusted: {
        month: string;
        employment_rate: number;
        participation_rate: number;
        unemployment_rate: number;
      };
      unadjusted: {
        month: string;
        employment_rate: number;
        participation_rate: number;
        unemployment_rate: number;
      };
    };
  };
  gender_context: {
    month: string;
    age_group: string;
    basis: string;
    groups: Record<
      "women" | "men" | "total",
      {
        label: string;
        month: string;
        unemployment_rate: number;
        employment_rate: number;
        participation_rate: number;
      }
    >;
  };
}
