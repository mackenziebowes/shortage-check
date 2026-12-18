import { describe, expect, it } from "vitest";
import {
  LabourDatasetSchema,
  MonthSchema,
  PumfGroupSchema,
  PumfSchema,
  QuestionsDatasetSchema,
  RatioPointSchema,
  SeriesPointSchema,
} from "./schemas";

const source = {
  key: "rates",
  id: "14100077",
  pid: "1410007701",
  title: "title",
  cadence: "monthly",
  url: "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410007701",
  csv: "https://www150.statcan.gc.ca/n1/tbl/csv/14100077-eng.zip",
};

const labour = {
  meta: {
    generated_at: "2026-12-18T20:10:36+00:00",
    latest: {
      lfs: "2026-11",
      rates: "2026-11",
      jv: "2026-09",
      sectors: "2026-07",
    },
    sources: [source],
    notes: ["note"],
  },
  geographies: ["Canada"],
  rates: { Canada: { R4: [["2026-11", 6]] } },
  lfs: {
    Canada: {
      unemployment: [["2026-11", 100]],
      unemployment_rate: [["2026-11", 6]],
    },
  },
  jv: {
    Canada: {
      vacancies: [["2026-09", 500]],
      vacancy_rate: [["2026-09", 2.5]],
    },
  },
  ratio: { Canada: [["2026-09", 2, 1000000, 500000, 6, 2.5]] },
  sectors: {
    quarter: "2026-07",
    total: {
      industry: "Total, all industries",
      vacancy_rate: 3,
      vacancies: 100,
      wage: 25,
    },
    industries: [],
  },
};

const pumfGroup = {
  r4: 5,
  r5: 6,
  r5_minus_r4: 1,
  weighted: {
    population: 1000,
    labour_force: 500,
    unemployed: 25,
    discouraged: 0,
    nilf_wanted_work: 10,
    involuntary_part_time: 5,
  },
  sample: { n: 10, unemployed: 1, discouraged: 0, nilf_wanted_work: 1 },
};

const pumf = {
  month: "2026-11",
  age_primary: "25_54",
  basis: "basis",
  source: {
    doi: "doi:10.5683/SP4/TEST",
    doi_url: "https://doi.org/10.5683/SP4/TEST",
    title: "title",
    publication_date: null,
    version: null,
    filename: null,
    md5: null,
  },
  categories: [{ key: "landed_le_10", label: "Landed ≤10 years" }],
  scopes: {
    "25_54": {
      label: "25–54",
      groups: { non_immigrant: pumfGroup },
      all: pumfGroup,
    },
  },
  published_check: {
    month: "2026-11",
    r4: 5,
    r5: 6,
    source_table: "14-10-0077-01",
    pumf_weighted_r4: 5,
    pumf_weighted_r5: 6,
    pumf_weighted_r4_3dp: 5,
    pumf_weighted_r5_3dp: 6,
    matches_rounded: true,
  },
  category_note: "note",
};

const questions = {
  meta: {
    generated_at: "2026-12-18T21:20:04+00:00",
    latest: {
      rates: "2026-11",
      immigrants: "2026-11",
      lfs: "2026-11",
      pumf: "2026-11",
    },
    sources: [{ key: "rates" }],
    notes: ["note"],
  },
  immigrant_landing: {
    month: "2026-11",
    window_start: "2026-09",
    window_end: "2026-11",
    groups: [
      {
        key: "landed_le_5",
        rates: { "25_54": { unemployment: 5 } },
      },
    ],
  },
  pumf_r5: pumf,
  why_r5_moves: { month: "2026-11" },
  age_context: {
    month: "2026-11",
    groups: [{ key: "15_24", r4_avg12: 5 }],
  },
  gender_context: {
    month: "2026-11",
    groups: {
      women: {
        unemployment_rate: 5,
        employment_rate: 60,
        participation_rate: 65,
      },
    },
  },
};

describe("schemas", () => {
  it("accepts valid datasets", () => {
    expect(LabourDatasetSchema.parse(labour)).toEqual(labour);
    expect(QuestionsDatasetSchema.parse(questions)).toEqual(questions);
    expect(PumfSchema.parse(pumf)).toEqual(pumf);
    expect(PumfGroupSchema.parse(pumfGroup)).toEqual(pumfGroup);
  });

  it("rejects invalid months, points, and URLs", () => {
    expect(MonthSchema.safeParse("2026-11").success).toBe(true);
    expect(MonthSchema.safeParse("2026-13").success).toBe(false);
    expect(MonthSchema.safeParse("2026-1").success).toBe(false);
    expect(SeriesPointSchema.safeParse(["2026-11", "6"]).success).toBe(false);
    expect(SeriesPointSchema.safeParse(["2026-11"]).success).toBe(false);
    expect(RatioPointSchema.safeParse(["2026-11", 2, 1, 1]).success).toBe(
      false,
    );
    expect(
      LabourDatasetSchema.safeParse({
        ...labour,
        meta: { ...labour.meta, sources: [{ ...source, url: "not-a-url" }] },
      }).success,
    ).toBe(false);
  });

  it("rejects missing or mistyped nested fields", () => {
    expect(
      LabourDatasetSchema.safeParse({ ...labour, meta: undefined }).success,
    ).toBe(false);
    expect(
      PumfSchema.safeParse({ ...pumf, category_note: undefined }).success,
    ).toBe(false);
    expect(
      PumfSchema.safeParse({
        ...pumf,
        published_check: { ...pumf.published_check, matches_rounded: "yes" },
      }).success,
    ).toBe(false);
    expect(
      QuestionsDatasetSchema.safeParse({
        ...questions,
        gender_context: { month: "2026-11", groups: {} },
      }).success,
    ).toBe(true);
    expect(
      QuestionsDatasetSchema.safeParse({ ...questions, age_context: {} })
        .success,
    ).toBe(false);
  });
});
