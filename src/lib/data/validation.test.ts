/* biome-ignore-all lint/style/noNonNullAssertion: test fixtures are valid before targeted mutation */
import { describe, expect, it } from "vitest";
import { GEOS, RATE_CODES } from "./constants";
import type { LabourData, QuestionsData } from "./schemas";
import { validateLabour, validateQuestions } from "./validation";

function series(length: number, value = 1): Array<[string, number]> {
  return Array.from({ length }, (_, index) => [
    `20${String(index % 100).padStart(2, "0")}-01`,
    value,
  ]);
}

function validLabour(): LabourData {
  const rates: Record<string, Record<string, Array<[string, number]>>> = {};
  for (const geo of GEOS) {
    rates[geo] = {};
    for (const code of RATE_CODES) {
      rates[geo][code] = series(100);
    }
  }
  const lfs: Record<
    string,
    {
      unemployment: Array<[string, number]>;
      unemployment_rate: Array<[string, number]>;
    }
  > = {};
  const jv: Record<
    string,
    {
      vacancies: Array<[string, number]>;
      vacancy_rate: Array<[string, number]>;
    }
  > = {};
  const ratio: Record<
    string,
    Array<[string, number, number, number, number | null, number | null]>
  > = {};
  for (const geo of GEOS) {
    lfs[geo] = { unemployment: [], unemployment_rate: series(100) };
    jv[geo] = { vacancies: series(50), vacancy_rate: [] };
    ratio[geo] = Array.from({ length: 50 }, () => [
      "2024-01",
      2,
      1000,
      500,
      5,
      2.5,
    ]);
  }
  return {
    meta: {
      generated_at: "x",
      latest: {
        lfs: "2026-11",
        rates: "2026-11",
        jv: "2026-09",
        sectors: "2026-07",
      },
      sources: [],
      notes: [],
    },
    geographies: [...GEOS],
    rates,
    lfs,
    jv,
    ratio,
    sectors: {
      quarter: "2026-07",
      total: { industry: "Total", vacancy_rate: 3, vacancies: 100, wage: 25 },
      industries: Array.from({ length: 15 }, (_, index) => ({
        industry: `Industry ${index}`,
        vacancy_rate: 1,
        vacancies: 10,
        wage: 20,
      })),
    },
  } as unknown as LabourData;
}

function validQuestions() {
  const rate = { unemployment: 5, employment: 60, participation: 65 };
  const groups = [
    ["landed_le_5", "Landed ≤5 years", "≤5 yrs"],
    ["landed_5_10", "Landed >5–10 years", ">5–10 yrs"],
    ["landed_gt_10", "Landed >10 years", ">10 yrs"],
    ["born_canada", "Born in Canada", "Born in Canada"],
  ].map(([key, label, short]) => ({
    key: key as string,
    label: label as string,
    short: short as string,
    rates: { "25_54": { ...rate } },
  }));
  const pumfGroup = () => ({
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
    gap_r4_vs_non_immigrant: 0,
    gap_r5_vs_non_immigrant: 0,
    label: "x",
  });
  const scope = (label: string) => ({
    label,
    groups: {
      landed_le_10: pumfGroup(),
      landed_gt_10: pumfGroup(),
      non_immigrant: pumfGroup(),
    },
    all: {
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
    },
  });
  return {
    meta: {
      generated_at: "x",
      latest: {
        rates: "2026-11",
        immigrants: "2026-11",
        lfs: "2026-11",
        pumf: "2026-11",
      },
      sources: [{ key: "rates" }],
      notes: [],
    },
    immigrant_landing: {
      month: "2026-11",
      window_start: "2026-09",
      window_end: "2026-11",
      basis: "basis",
      age_primary: "25_54",
      groups,
      aggregates: {
        landed_all: {
          key: "landed_all",
          population_15_plus: 5000000,
          rates: { "25_54": { ...rate }, "15_plus": { ...rate } },
        },
        born_canada: {
          key: "born_canada",
          population_15_plus: 20000000,
          rates: { "25_54": { ...rate }, "15_plus": { ...rate } },
        },
      },
      population_age: {},
      age_shares_15_plus: {},
      standardized_15_plus: {
        basis: "basis",
        landed_all: { ...rate },
        born_canada: { ...rate },
      },
      outside_comparison_groups: {
        population_15_plus: 1000000,
        share_15_plus: 5,
      },
    },
    pumf_r5: {
      month: "2026-11",
      age_primary: "25_54",
      basis: "basis",
      source: {
        doi: "doi:10.5683/SP4/TEST",
        doi_url: "https://doi.org/10.5683/SP4/TEST",
        title: "title",
        publication_date: "2026-12-10",
        version: 1,
        filename: "file.tab",
        md5: "abc",
      },
      categories: [
        { key: "landed_le_10", label: "a" },
        { key: "landed_gt_10", label: "b" },
        { key: "non_immigrant", label: "c" },
      ],
      scopes: { "25_54": scope("25–54"), "15_plus": scope("15+") },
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
      category_note: "not comparable non-permanent residents",
    },
    why_r5_moves: {
      month: "2026-11",
      published_month: "2026-11",
      window_start: "2025-12",
      window_end: "2026-11",
      discouraged: 10,
      r5_minus_r4_pp: 1,
      nilf_wanted_work: 100,
      labour_force: 1000,
      discouraged_share_of_lf: 1,
      discouraged_share_of_nilf_wanted_work: 10,
      involuntary_part_time: 5,
      rates_latest: { R4: 5, R5: 6, R6: 7, R7: 7.5, R8: 8 },
      rates_avg12: { R4: 5, R5: 6, R6: 7, R7: 7.5, R8: 8 },
      nilf_reasons: [],
      source: "source",
    },
    age_context: {
      month: "2026-11",
      window_start: "2025-12",
      window_end: "2026-11",
      employment_month: "2026-11",
      employment_window_start: "2026-09",
      basis: "basis",
      groups: ["15_24", "25_54", "55_plus"].map((key) => ({
        key,
        label: key,
        short: key,
        month: "2026-11",
        r1_avg12: 5,
        r1_latest: 5,
        r4_avg12: 5,
        r4_latest: 5,
        r8_avg12: 6,
        r8_latest: 6,
        window_start: "2025-12",
        window_end: "2026-11",
        employment_rate: 60,
        participation_rate: 65,
        employment_month: "2026-11",
      })),
      older_55_64: {
        age_group: "55–64",
        basis: "basis",
        seasonally_adjusted: {
          month: "2026-11",
          employment_rate: 60,
          participation_rate: 65,
          unemployment_rate: 5,
        },
        unadjusted: {
          month: "2026-11",
          employment_rate: 60,
          participation_rate: 65,
          unemployment_rate: 5,
        },
      },
    },
    gender_context: {
      month: "2026-11",
      age_group: "25_54",
      basis: "basis",
      groups: {
        women: {
          label: "Women+",
          month: "2026-11",
          unemployment_rate: 5,
          employment_rate: 60,
          participation_rate: 65,
        },
        men: {
          label: "Men+",
          month: "2026-11",
          unemployment_rate: 5,
          employment_rate: 60,
          participation_rate: 65,
        },
        total: {
          label: "Total",
          month: "2026-11",
          unemployment_rate: 5,
          employment_rate: 60,
          participation_rate: 65,
        },
      },
    },
  } as unknown as QuestionsData;
}

function q(): ReturnType<typeof validQuestions> {
  return structuredClone(validQuestions());
}

describe("validateLabour", () => {
  it("accepts a valid dataset", () => {
    expect(() => validateLabour(validLabour())).not.toThrow();
  });

  it("rejects short, stale, or incomplete series", () => {
    const cases: Array<[string, (data: LabourData) => void]> = [
      [
        "Short or missing rate series: Canada R1",
        (data) => {
          data.rates.Canada!.R1 = series(99);
        },
      ],
      [
        "Short or missing LFS series: Canada",
        (data) => {
          data.lfs.Canada!.unemployment_rate = series(99);
        },
      ],
      [
        "Short or missing vacancy series: Ontario",
        (data) => {
          data.jv.Ontario!.vacancies = series(49);
        },
      ],
      [
        "Short or missing ratio series: Canada",
        (data) => {
          data.ratio.Canada = series(49).map(([month]) => [
            month,
            2,
            1,
            1,
            5,
            2,
          ]);
        },
      ],
      [
        "Stale ratio series: Canada",
        (data) => {
          data.ratio.Canada = Array.from({ length: 50 }, () => [
            "2023-12",
            2,
            1,
            1,
            5,
            2,
          ]);
        },
      ],
      [
        "Industry table did not contain enough top-level sectors",
        (data) => {
          data.sectors.industries = data.sectors.industries.slice(0, 14);
        },
      ],
      [
        "Industry table is missing the all-industries total",
        (data) => {
          (data.sectors as unknown as { total: unknown }).total = null;
        },
      ],
    ];
    for (const [message, mutate] of cases) {
      const data = validLabour();
      mutate(data);
      expect(() => validateLabour(data)).toThrow(message);
    }
  });
});

describe("validateQuestions", () => {
  it("accepts valid data with and without PUMF sections", () => {
    expect(() => validateQuestions(q())).not.toThrow();
    const data = q();
    (data as unknown as Record<string, unknown>).pumf_r5 = null;
    (data as unknown as Record<string, unknown>).why_r5_moves = null;
    expect(() => validateQuestions(data)).not.toThrow();
  });

  it("validates sources, immigrant landing, and context ranges", () => {
    type Mutator = (data: ReturnType<typeof q>) => void;
    const cases: Array<[string, Mutator]> = [
      [
        "Questions dataset is missing sources",
        (d) => {
          (d.meta as unknown as Record<string, unknown>).sources = [];
        },
      ],
      [
        "Questions dataset is missing sources",
        (d) => {
          (d.meta as unknown as Record<string, unknown>).sources = undefined;
        },
      ],
      [
        "Questions dataset is missing sources",
        (d) => {
          (d as unknown as Record<string, unknown>).meta = undefined;
        },
      ],
      [
        "Immigrant landing data is missing or stale",
        (d) => {
          d.immigrant_landing.month = "2023-12";
        },
      ],
      [
        "Immigrant landing table should have four groups",
        (d) => {
          d.immigrant_landing.groups = d.immigrant_landing.groups.slice(0, 3);
        },
      ],
      [
        "Immigrant landing groups must not expose 15+ rates by duration",
        (d) => {
          (
            d.immigrant_landing.groups[0] as unknown as {
              rates: Record<string, unknown>;
            }
          ).rates["15_plus"] = {
            unemployment: 5,
            employment: 60,
            participation: 65,
          };
        },
      ],
      [
        "Invalid immigrant rate: landed_le_5 25_54 unemployment",
        (d) => {
          (
            d.immigrant_landing.groups[0] as unknown as {
              rates: Record<string, unknown>;
            }
          ).rates["25_54"] = { employment: 60, participation: 65 };
        },
      ],
      [
        "Invalid immigrant rate: landed_le_5 25_54 employment",
        (d) => {
          d.immigrant_landing.groups[0]!.rates["25_54"].employment = 101;
        },
      ],
      [
        "Invalid immigrant rate: landed_le_5 25_54 participation",
        (d) => {
          (
            d.immigrant_landing.groups[0]!.rates["25_54"] as unknown as Record<
              string,
              unknown
            >
          ).participation = "65";
        },
      ],
      [
        "Missing immigrant aggregate landed_all",
        (d) => {
          delete (d.immigrant_landing.aggregates as Record<string, unknown>)
            .landed_all;
        },
      ],
      [
        "Missing immigrant aggregate population landed_all",
        (d) => {
          d.immigrant_landing.aggregates.landed_all!.population_15_plus = 0;
        },
      ],
      [
        "Invalid immigrant aggregate: landed_all 25_54 unemployment",
        (d) => {
          d.immigrant_landing.aggregates.landed_all!.rates[
            "25_54"
          ]!.unemployment = -1;
        },
      ],
      [
        "Invalid immigrant aggregate: landed_all 15_plus participation",
        (d) => {
          (
            d.immigrant_landing.aggregates.landed_all!.rates[
              "15_plus"
            ] as unknown as Record<string, unknown>
          ).participation = 101;
        },
      ],
      [
        "Immigrant age-composition context is missing",
        (d) => {
          delete (d.immigrant_landing as unknown as Record<string, unknown>)
            .standardized_15_plus;
        },
      ],
      [
        "Age context is missing or stale",
        (d) => {
          d.age_context.month = "2023-12";
        },
      ],
      [
        "Age context is missing or stale",
        (d) => {
          d.age_context.groups = d.age_context.groups.slice(0, 2);
        },
      ],
      [
        "55–64 comparison context is missing",
        (d) => {
          (
            d.age_context.older_55_64 as unknown as {
              seasonally_adjusted: unknown;
            }
          ).seasonally_adjusted = {};
        },
      ],
      [
        "Invalid age-context value: 15_24 r1_avg12",
        (d) => {
          d.age_context.groups[0]!.r1_avg12 = 101;
        },
      ],
      [
        "R8 below R4 in age context for 15_24",
        (d) => {
          d.age_context.groups[0]!.r8_avg12 = 4;
          d.age_context.groups[0]!.r4_avg12 = 5;
        },
      ],
      [
        "Gender context is missing or stale",
        (d) => {
          d.gender_context.month = "2023-12";
        },
      ],
      [
        "Invalid gender-context value: women unemployment_rate",
        (d) => {
          (
            d.gender_context.groups.women as unknown as Record<string, unknown>
          ).unemployment_rate = "5";
        },
      ],
      [
        "Invalid gender-context value: men participation_rate",
        (d) => {
          d.gender_context.groups.men.participation_rate = 101;
        },
      ],
    ];
    for (const [message, mutate] of cases) {
      const data = q();
      mutate(data);
      expect(() => validateQuestions(data)).toThrow(message);
    }
  });

  it("validates PUMF sections", () => {
    type Mutator = (data: ReturnType<typeof q>) => void;
    const cases: Array<[string, Mutator]> = [
      [
        "PUMF-derived sections should be present or absent together",
        (d) => {
          (d as unknown as Record<string, unknown>).why_r5_moves = null;
        },
      ],
      [
        "PUMF-derived data is stale",
        (d) => {
          d.pumf_r5!.month = "2023-12";
        },
      ],
      [
        "PUMF category note is missing",
        (d) => {
          d.pumf_r5!.category_note = "";
        },
      ],
      [
        "PUMF should have three immigrant-status categories",
        (d) => {
          d.pumf_r5!.categories = d.pumf_r5!.categories.slice(0, 2);
        },
      ],
      [
        "Missing PUMF scope 15_plus",
        (d) => {
          delete (d.pumf_r5!.scopes as Record<string, unknown>)["15_plus"];
        },
      ],
      [
        "Missing PUMF group 25_54 non_immigrant",
        (d) => {
          delete (
            d.pumf_r5!.scopes["25_54"]!.groups as unknown as Record<
              string,
              unknown
            >
          ).non_immigrant;
        },
      ],
      [
        "Implausible PUMF rate 25_54 landed_le_10",
        (d) => {
          d.pumf_r5!.scopes["25_54"]!.groups.landed_le_10!.r4 = 51;
        },
      ],
      [
        "Implausible PUMF rate 25_54 landed_le_10",
        (d) => {
          (
            d.pumf_r5!.scopes["25_54"]!.groups
              .landed_le_10! as unknown as Record<string, unknown>
          ).r5 = -1;
        },
      ],
      [
        "Inconsistent PUMF delta 25_54 landed_le_10",
        (d) => {
          d.pumf_r5!.scopes["25_54"]!.groups.landed_le_10!.r5_minus_r4 = 5;
        },
      ],
      [
        "Negative discouraged count",
        (d) => {
          d.pumf_r5!.scopes["25_54"]!.groups
            .landed_le_10!.weighted.discouraged = -1;
        },
      ],
      [
        "Missing PUMF all for 25_54",
        (d) => {
          delete (
            d.pumf_r5!.scopes["25_54"] as unknown as Record<string, unknown>
          ).all;
        },
      ],
      [
        "PUMF R5 below R4 for 25_54",
        (d) => {
          d.pumf_r5!.scopes["25_54"]!.all.r5 = 4;
        },
      ],
      [
        "PUMF published validation is missing",
        (d) => {
          d.pumf_r5!.published_check.source_table = "wrong";
        },
      ],
      [
        "Inconsistent discouraged/NILF/labour-force counts",
        (d) => {
          d.why_r5_moves!.discouraged = 0;
        },
      ],
      [
        "Inconsistent discouraged/NILF/labour-force counts",
        (d) => {
          d.why_r5_moves!.discouraged = 101;
        },
      ],
      [
        "Inconsistent discouraged/NILF/labour-force counts",
        (d) => {
          d.why_r5_moves!.nilf_wanted_work = 1001;
        },
      ],
      [
        "Missing published rate R4 in why_r5_moves",
        (d) => {
          delete (d.why_r5_moves!.rates_latest as Record<string, unknown>).R4;
        },
      ],
      [
        "Missing published rate R8 in why_r5_moves",
        (d) => {
          delete (d.why_r5_moves!.rates_avg12 as Record<string, unknown>).R8;
        },
      ],
      [
        "R8 should exceed R4",
        (d) => {
          d.why_r5_moves!.rates_latest.R8 = 5;
          d.why_r5_moves!.rates_latest.R4 = 5;
        },
      ],
    ];
    for (const [message, mutate] of cases) {
      const data = q();
      mutate(data);
      expect(() => validateQuestions(data)).toThrow(message);
    }
  });

  it("logs a warning when rounded PUMF totals differ but stays within tolerance", () => {
    const data = q();
    data.pumf_r5!.published_check.matches_rounded = false;
    const messages: string[] = [];
    expect(() =>
      validateQuestions(data, (message) => messages.push(message)),
    ).not.toThrow();
    expect(messages).toEqual([
      "  WARNING: PUMF totals do not round to published R4/R5 exactly; within tolerance.",
    ]);
  });

  it("uses a default no-op logger", () => {
    const data = q();
    data.pumf_r5!.published_check.matches_rounded = false;
    expect(() => validateQuestions(data)).not.toThrow();
  });
});
