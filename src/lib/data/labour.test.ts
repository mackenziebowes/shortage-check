import { describe, expect, it } from "vitest";
import { GEOS, RATE_CODES, TABLES } from "./constants";
import type { ImmigrantLanding } from "./immigrants";
import {
  buildLabourDataset,
  buildQuestionsDataset,
  computeRatio,
  pickPreviousPumf,
  tableSource,
} from "./labour";
import type { PumfResult } from "./pumf";
import type {
  AgeContext,
  GenderContext,
  JvByGeo,
  LfsByGeo,
  RatesByGeo,
  SectorsResult,
} from "./statcan";

function emptyRates(): RatesByGeo {
  const result: RatesByGeo = {};
  for (const geo of GEOS) {
    result[geo] = {};
    for (const code of RATE_CODES) {
      (result[geo] as Record<string, Array<[string, number]>>)[code] = [];
    }
  }
  return result;
}

function emptyLfs(): LfsByGeo {
  const result: LfsByGeo = {};
  for (const geo of GEOS) {
    result[geo] = { unemployment: [], unemployment_rate: [] };
  }
  return result;
}

function emptyJv(): JvByGeo {
  const result: JvByGeo = {};
  for (const geo of GEOS) {
    result[geo] = { vacancies: [], vacancy_rate: [] };
  }
  return result;
}

function ageContextFixture(): AgeContext {
  const entry = (month: string, base: number) => ({
    month,
    r1_avg12: base,
    r1_latest: base + 0.1,
    r4_avg12: base + 1,
    r4_latest: base + 1.1,
    r8_avg12: base + 2,
    r8_latest: base + 2.1,
    window_start: "2025-12",
    window_end: month,
  });
  return {
    "15_24": entry("2026-11", 10),
    "25_54": entry("2026-11", 5),
    "55_plus": entry("2026-11", 3),
  };
}

function genderContextFixture(): GenderContext {
  const group = (u: number, e: number, p: number) => ({
    month: "2026-11",
    unemployment_rate: u,
    employment_rate: e,
    participation_rate: p,
  });
  return {
    women: group(4, 70, 73),
    men: group(4.2, 75, 78),
    total: group(4.1, 72.5, 75.6),
    older_55_64: {
      age_group: "55–64",
      basis: "Total gender; table 14-10-0287-01",
      seasonally_adjusted: {
        month: "2026-11",
        employment_rate: 63.8,
        participation_rate: 65,
        unemployment_rate: 4,
      },
      unadjusted: {
        month: "2026-11",
        employment_rate: 64,
        participation_rate: 65,
        unemployment_rate: 4,
      },
    },
  };
}

function immigrantLandingFixture(): ImmigrantLanding {
  const rate = { unemployment: 5, employment: 60, participation: 65 };
  return {
    month: "2026-11",
    window_start: "2026-09",
    window_end: "2026-11",
    basis: "basis",
    age_primary: "25_54",
    groups: [
      {
        key: "landed_le_5",
        label: "Landed ≤5 years",
        short: "≤5 yrs",
        rates: { "25_54": rate },
      },
      {
        key: "landed_5_10",
        label: "Landed >5–10 years",
        short: ">5–10 yrs",
        rates: { "25_54": rate },
      },
      {
        key: "landed_gt_10",
        label: "Landed >10 years",
        short: ">10 yrs",
        rates: { "25_54": rate },
      },
      {
        key: "born_canada",
        label: "Born in Canada",
        short: "Born in Canada",
        rates: { "25_54": rate },
      },
    ],
    aggregates: {
      landed_all: { key: "landed_all", population_15_plus: 5000000, rates: {} },
      born_canada: {
        key: "born_canada",
        population_15_plus: 20000000,
        rates: {},
      },
    },
    population_age: {
      "15_24": {
        label: "15–24",
        unemployment: 10,
        employment: 55,
        participation: 61,
      },
      "25_54": {
        label: "25–54",
        unemployment: 5,
        employment: 75,
        participation: 79,
      },
      "55_plus": {
        label: "55+",
        unemployment: 3,
        employment: 40,
        participation: 42,
      },
    },
    age_shares_15_plus: {},
    standardized_15_plus: {
      basis: "basis",
      landed_all: rate,
      born_canada: rate,
    },
    outside_comparison_groups: {
      population_15_plus: 1000000,
      share_15_plus: 5,
    },
  };
}

function pumfFixture(): PumfResult {
  const group = (
    r4: number,
    r5: number,
    discouragedWeighted: number,
    discouragedSample: number,
  ) => ({
    r4,
    r5,
    r5_minus_r4: Number((r5 - r4).toFixed(2)),
    weighted: {
      population: 1000,
      labour_force: 500,
      unemployed: 30,
      discouraged: discouragedWeighted,
      nilf_wanted_work: 40,
      involuntary_part_time: 7,
    },
    sample: {
      n: 100,
      unemployed: 5,
      discouraged: discouragedSample,
      nilf_wanted_work: 6,
    },
    gap_r4_vs_non_immigrant: 0,
    gap_r5_vs_non_immigrant: 0,
    label: "x",
  });
  const scope = (label: string, samples: number[] = [2, 4, 47]) => ({
    label,
    groups: {
      landed_le_10: group(6.75, 6.8, 1057, samples[0] ?? 0),
      landed_gt_10: group(5.54, 5.6, 1736, samples[1] ?? 0),
      non_immigrant: group(4.44, 4.57, 14281, samples[2] ?? 0),
    },
    all: {
      r4: 4.94,
      r5: 5.05,
      r5_minus_r4: 0.11,
      weighted: {
        population: 34913208,
        labour_force: 22465081,
        unemployed: 1342125,
        discouraged: 29431,
        nilf_wanted_work: 442725,
        involuntary_part_time: 692214,
      },
      sample: {
        n: 111956,
        unemployed: 4073,
        discouraged: 97,
        nilf_wanted_work: 1413,
      },
    },
  });
  return {
    pumf_r5: {
      month: "2026-11",
      age_primary: "25_54",
      basis: "basis",
      source: {
        doi: "doi:10.5683/SP4/FMPFXN",
        doi_url: "https://doi.org/10.5683/SP4/FMPFXN",
        title: "Labour Force Survey, November 2026 [Canada]",
        publication_date: "2026-12-10",
        version: 1,
        filename: "LFS_November_2026.tab",
        md5: "abc",
      },
      categories: [
        { key: "landed_le_10", label: "Landed ≤10 years" },
        { key: "landed_gt_10", label: "Landed >10 years" },
        { key: "non_immigrant", label: "Non-immigrant" },
      ],
      scopes: {
        "25_54": scope("25–54"),
        "15_plus": scope("15+", [4, 11, 82]),
      },
      published_check: {
        month: "2026-11",
        r4: 6,
        r5: 6.1,
        source_table: "14-10-0077-01",
        pumf_weighted_r4: 5.97,
        pumf_weighted_r5: 6.1,
        pumf_weighted_r4_3dp: 5.974,
        pumf_weighted_r5_3dp: 6.097,
        matches_rounded: true,
      },
      category_note: "not comparable non-permanent residents",
    },
    why_r5_moves: {
      month: "2026-11",
      published_month: "2026-11",
      window_start: "2025-12",
      window_end: "2026-11",
      discouraged: 29431,
      r5_minus_r4_pp: 0.12,
      nilf_wanted_work: 442725,
      labour_force: 22465081,
      discouraged_share_of_lf: 0.13,
      discouraged_share_of_nilf_wanted_work: 6.6,
      involuntary_part_time: 692214,
      rates_latest: { R4: 6, R5: 6.1, R6: 7, R7: 7.5, R8: 8 },
      rates_avg12: { R4: 6, R5: 6.2, R6: 7, R7: 7.5, R8: 8 },
      nilf_reasons: [],
      source: "Weighted LFS PUMF; published R4–R8 from table 14-10-0077-01",
    },
  };
}

describe("computeRatio", () => {
  it("matches months, skips zero vacancies, and rounds counts", () => {
    const lfs = emptyLfs();
    lfs.Canada = {
      unemployment: [
        ["2025-01", 100],
        ["2025-02", 200],
        ["2025-03", 300],
      ],
      unemployment_rate: [
        ["2025-01", 5],
        ["2025-02", 5.5],
      ],
    };
    const jv = emptyJv();
    jv.Canada = {
      vacancies: [
        ["2025-01", 50],
        ["2025-02", 0],
        ["2025-03", 400],
      ],
      vacancy_rate: [
        ["2025-01", 2],
        ["2025-03", 3],
      ],
    };
    const ratio = computeRatio(lfs, jv);
    expect(ratio.Canada).toEqual([
      ["2025-01", 2000, 100000, 50, 5, 2],
      ["2025-03", 750, 300000, 400, null, 3],
    ]);
    expect(ratio.Ontario).toEqual([]);
    expect(Object.keys(ratio)).toEqual([...GEOS]);
  });

  it("rounds values to three decimals with Python rounding", () => {
    const lfs = emptyLfs();
    lfs.Canada = {
      unemployment: [["2025-01", 1]],
      unemployment_rate: [],
    };
    const jv = emptyJv();
    jv.Canada = { vacancies: [["2025-01", 3]], vacancy_rate: [] };
    const ratio = computeRatio(lfs, jv);
    expect(ratio.Canada?.[0]).toEqual([
      "2025-01",
      333.333,
      1000,
      3,
      null,
      null,
    ]);
  });
});

describe("tableSource", () => {
  it("builds StatCan source entries with optional use text", () => {
    expect(tableSource("rates", TABLES.rates, "use text")).toEqual({
      key: "rates",
      id: "14100077",
      pid: "1410007701",
      title: TABLES.rates.title,
      cadence: "monthly",
      url: "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410007701",
      csv: "https://www150.statcan.gc.ca/n1/tbl/csv/14100077-eng.zip",
      use: "use text",
    });
    const withoutUse = tableSource("rates", TABLES.rates);
    expect("use" in withoutUse).toBe(false);
  });
});

describe("buildLabourDataset", () => {
  it("assembles metadata, sources, notes and ratio", () => {
    const rates = emptyRates();
    rates.Canada = { ...rates.Canada, R4: [["2026-11", 6]] };
    const lfs = emptyLfs();
    lfs.Canada = {
      unemployment: [["2026-11", 1000]],
      unemployment_rate: [["2026-11", 6.1]],
    };
    const jv = emptyJv();
    jv.Canada = {
      vacancies: [["2026-09", 500]],
      vacancy_rate: [["2026-09", 2.5]],
    };
    const sectors: SectorsResult = {
      quarter: "2026-07",
      total: {
        industry: "Total, all industries",
        vacancy_rate: 3,
        vacancies: 100,
        wage: 25,
      },
      industries: [],
    };
    const data = buildLabourDataset(
      rates,
      ageContextFixture(),
      lfs,
      jv,
      sectors,
      "2026-12-18T20:10:36+00:00",
    );
    expect(data.meta.generated_at).toBe("2026-12-18T20:10:36+00:00");
    expect(data.meta.latest).toEqual({
      lfs: "2026-11",
      rates: "2026-11",
      jv: "2026-09",
      sectors: "2026-07",
    });
    expect(data.meta.sources.map((source) => source.key)).toEqual([
      "rates",
      "lfs",
      "jv",
      "sectors",
    ]);
    expect(data.meta.sources[0]).toEqual({
      key: "rates",
      id: "14100077",
      pid: "1410007701",
      title: TABLES.rates.title,
      cadence: "monthly",
      url: "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410007701",
      csv: "https://www150.statcan.gc.ca/n1/tbl/csv/14100077-eng.zip",
    });
    expect(data.meta.notes).toHaveLength(6);
    expect(data.geographies).toEqual([...GEOS]);
    expect(data.rates).toBe(rates);
    expect(data.lfs).toBe(lfs);
    expect(data.jv).toBe(jv);
    expect(data.sectors).toBe(sectors);
    expect(data.ratio.Canada).toEqual([]);
  });

  it("uses fallback empty latest months when series are missing", () => {
    const rates = emptyRates();
    const lfs = emptyLfs();
    const jv = emptyJv();
    const data = buildLabourDataset(
      rates,
      ageContextFixture(),
      lfs,
      jv,
      { quarter: null, total: null, industries: [] },
      "2026-12-18T20:10:36+00:00",
    );
    expect(data.meta.latest).toEqual({
      lfs: "",
      rates: "",
      jv: "",
      sectors: null,
    });
  });
});

describe("buildQuestionsDataset", () => {
  it("builds the dataset without PUMF data", () => {
    const data = buildQuestionsDataset(
      emptyRates(),
      ageContextFixture(),
      genderContextFixture(),
      immigrantLandingFixture(),
      null,
      "2026-12-18T21:20:04+00:00",
    );
    expect(data.meta.latest).toEqual({
      rates: "2026-11",
      immigrants: "2026-11",
      lfs: "2026-11",
      pumf: null,
    });
    expect(data.meta.sources.map((source) => source.key)).toEqual([
      "rates",
      "lfs",
      "imm",
    ]);
    expect(data.meta.sources[2]).toMatchObject({
      key: "imm",
      id: "14100471",
      pid: "1410047101",
      use: "Three-month moving average ending latest month, unadjusted, Canada excluding territories: unemployment by years since landing (25–54); 15+ vs 25–54 context; total-population age employment rates",
    });
    expect(data.pumf_r5).toBeNull();
    expect(data.why_r5_moves).toBeNull();
    expect(data.meta.notes).toHaveLength(6);
    expect(data.meta.notes[2]).toContain("64.0% unadjusted");
    expect(data.age_context).toMatchObject({
      month: "2026-11",
      window_start: "2025-12",
      window_end: "2026-11",
      employment_month: "2026-11",
      employment_window_start: "2026-09",
    });
    expect(data.age_context.groups[0]).toMatchObject({
      key: "15_24",
      label: "15–24",
      short: "Youth",
      month: "2026-11",
      employment_rate: 55,
      employment_month: "2026-11",
    });
    expect(data.age_context.older_55_64).toEqual(
      genderContextFixture().older_55_64,
    );
    expect(data.gender_context).toEqual({
      month: "2026-11",
      age_group: "25_54",
      basis:
        "Seasonally adjusted, ages 25–54; table 14-10-0287-01. Statistics Canada category labels are Women+ and Men+.",
      groups: {
        women: { label: "Women+", ...genderContextFixture().women },
        men: { label: "Men+", ...genderContextFixture().men },
        total: { label: "Total", ...genderContextFixture().total },
      },
    });
  });

  it("adds PUMF sources and the PUMF explainer note when available", () => {
    const data = buildQuestionsDataset(
      emptyRates(),
      ageContextFixture(),
      genderContextFixture(),
      immigrantLandingFixture(),
      pumfFixture(),
      "2026-12-18T21:20:04+00:00",
    );
    expect(data.meta.latest.pumf).toBe("2026-11");
    expect(data.meta.sources).toHaveLength(4);
    expect(data.meta.sources[3]).toEqual({
      key: "pumf",
      id: "LFS PUMF",
      doi: "doi:10.5683/SP4/FMPFXN",
      title: "Labour Force Survey, November 2026 [Canada]",
      cadence: "monthly",
      url: "https://doi.org/10.5683/SP4/FMPFXN",
      publication_date: "2026-12-10",
      use: "Derived R5 by immigrant status; discouraged searchers, NILF and involuntary part-time counts",
    });
    expect(data.meta.notes).toHaveLength(7);
    expect(data.meta.notes[2]).toContain("2 / 4 / 47");
    expect(data.meta.notes[2]).toContain("4 / 11 / 82");
    expect(data.meta.notes[2]).toContain("1,057 and 1,736");
    expect(data.meta.notes[2]).toContain("5.974%→6.0% and R5 6.097%→6.1%");
    expect(data.pumf_r5?.month).toBe("2026-11");
    expect(data.why_r5_moves?.month).toBe("2026-11");
  });

  it("handles missing older context and missing age entries", () => {
    const gender = genderContextFixture();
    const withoutOlder = {
      ...gender,
      older_55_64: undefined,
    } as unknown as GenderContext;
    const data = buildQuestionsDataset(
      emptyRates(),
      ageContextFixture(),
      withoutOlder,
      immigrantLandingFixture(),
      null,
      "2026-12-18T21:20:04+00:00",
    );
    expect(data.age_context.older_55_64).toEqual({});
    expect(data.meta.notes[2]).toContain("None% seasonally adjusted");

    const missingAge = ageContextFixture();
    delete missingAge["15_24"];
    expect(() =>
      buildQuestionsDataset(
        emptyRates(),
        missingAge,
        genderContextFixture(),
        immigrantLandingFixture(),
        null,
        "x",
      ),
    ).toThrow("Missing age context for 15_24");

    const missingPopulation = immigrantLandingFixture();
    delete missingPopulation.population_age["15_24"];
    expect(() =>
      buildQuestionsDataset(
        emptyRates(),
        ageContextFixture(),
        genderContextFixture(),
        missingPopulation,
        null,
        "x",
      ),
    ).toThrow("Missing population age context for 15_24");
  });
});

describe("pickPreviousPumf", () => {
  it("returns null unless both PUMF sections exist", () => {
    expect(pickPreviousPumf(null)).toBeNull();
    expect(pickPreviousPumf({})).toBeNull();
    expect(pickPreviousPumf({ pumf_r5: { month: "2026-11" } })).toBeNull();
    expect(pickPreviousPumf({ why_r5_moves: { month: "2026-11" } })).toBeNull();
  });

  it("deep-clones the previous PUMF sections", () => {
    const previous = {
      pumf_r5: { month: "2026-11", nested: { value: 1 } },
      why_r5_moves: { month: "2026-11" },
    };
    const picked = pickPreviousPumf(previous);
    expect(picked).toEqual({
      pumf_r5: previous.pumf_r5,
      why_r5_moves: previous.why_r5_moves,
    });
    if (!picked) {
      throw new Error("expected previous PUMF data");
    }
    (picked.pumf_r5 as unknown as { nested: { value: number } }).nested.value =
      2;
    expect((previous.pumf_r5.nested as { value: number }).value).toBe(1);
  });
});
