export const GEOS = [
  "Canada",
  "Newfoundland and Labrador",
  "Prince Edward Island",
  "Nova Scotia",
  "New Brunswick",
  "Quebec",
  "Ontario",
  "Manitoba",
  "Saskatchewan",
  "Alberta",
  "British Columbia",
] as const;

export const RATE_CODES = [
  "R1",
  "R2",
  "R3",
  "R4",
  "R5",
  "R6",
  "R7",
  "R8",
] as const;
export type RateCode = (typeof RATE_CODES)[number];

export interface TableSpec {
  key: string;
  id: string;
  pid: string;
  title: string;
  cadence: string;
}

export const TABLES = {
  rates: {
    key: "rates",
    id: "14100077",
    pid: "1410007701",
    title:
      "Supplementary unemployment rates, monthly, unadjusted for seasonality",
    cadence: "monthly",
  },
  lfs: {
    key: "lfs",
    id: "14100287",
    pid: "1410028701",
    title:
      "Labour force characteristics, monthly, seasonally adjusted and trend-cycle",
    cadence: "monthly",
  },
  jv: {
    key: "jv",
    id: "14100432",
    pid: "1410043201",
    title:
      "Job vacancies, payroll employees, and job vacancy rate by provinces and territories, monthly, adjusted for seasonality",
    cadence: "monthly",
  },
  sectors: {
    key: "sectors",
    id: "14100442",
    pid: "1410044201",
    title:
      "Job vacancies, payroll employees, job vacancy rate, and average offered hourly wage by industry sub-sector, quarterly, unadjusted for seasonality",
    cadence: "quarterly",
  },
} as const satisfies Record<string, TableSpec>;

export type TableKey = keyof typeof TABLES;

// Used only by the "questions" dataset; kept separate so labour.json keeps its shape.
export const IMMIGRANT_TABLE: TableSpec = {
  key: "imm",
  id: "14100471",
  pid: "1410047101",
  title:
    "Labour force characteristics of immigrants, three-month moving average, unadjusted for seasonality",
  cadence: "monthly",
};

export const BOREALIS_API = "https://borealisdata.ca/api";

export const USER_AGENT = "ShortageCheck/1.0 (independent public-data project)";

export const IMMIGRANT_GROUPS = [
  [
    "landed_le_5",
    "Immigrants, landed 5 or less years earlier",
    "Landed ≤5 years",
    "≤5 yrs",
  ],
  [
    "landed_5_10",
    "Immigrants, landed more than 5 to 10 years earlier",
    "Landed >5–10 years",
    ">5–10 yrs",
  ],
  [
    "landed_gt_10",
    "Immigrants, landed more than 10 years earlier",
    "Landed >10 years",
    ">10 yrs",
  ],
  ["born_canada", "Born in Canada", "Born in Canada", "Born in Canada"],
] as const;

export const IMMIGRANT_AGES: Record<string, string> = {
  "25 to 54 years": "25_54",
  "15 years and over": "15_plus",
  "15 to 24 years": "15_24",
  "55 years and over": "55_plus",
};

export const IMMIGRANT_INDICATORS: Record<string, string> = {
  "Unemployment rate": "unemployment",
  "Employment rate": "employment",
  "Participation rate": "participation",
  Population: "population",
};

export const AGE_META = [
  ["15_24", "15–24", "Youth"],
  ["25_54", "25–54", "Prime age"],
  ["55_plus", "55+", "Older workers"],
] as const;

export const PUMF_GROUPS = [
  ["landed_le_10", "1", "Landed ≤10 years"],
  ["landed_gt_10", "2", "Landed >10 years"],
  ["non_immigrant", "3", "Non-immigrant"],
] as const;

export type PumfGroupKey = (typeof PUMF_GROUPS)[number][0];

export const NILF_REASON_LABELS: ReadonlyArray<readonly [number, string]> = [
  [0, "Wanted work — other reason"],
  [1, "Own illness or disability"],
  [2, "Caring for children"],
  [3, "Other personal or family responsibilities"],
  [4, "School"],
  [5, "Awaiting recall or reply"],
  [6, "Discouraged"],
];

export const NILF_REASON_SET = new Set(
  NILF_REASON_LABELS.map(([code]) => code),
);
