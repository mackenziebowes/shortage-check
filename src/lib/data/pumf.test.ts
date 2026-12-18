import { describe, expect, it } from "vitest";
import type { Row } from "./csv";
import {
  type ParsePumfOptions,
  PUMF_REQUIRED_COLUMNS,
  type PumfMeta,
  parsePumf,
  publishedRatesMap,
} from "./pumf";
import type { RateSeries } from "./statcan";

function pumfRow(overrides: Partial<Row> = {}): Row {
  return {
    LFSSTAT: "1",
    IMMIG: "1",
    AGE_12: "3",
    YNOLOOK: "",
    AVAILABL: "",
    WHYPT: "",
    FINALWT: "1",
    SURVYEAR: "2026",
    SURVMNTH: "11",
    ...overrides,
  };
}

function ratesFixture(): Record<string, RateSeries[]> {
  const months = [
    "2025-10",
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
    "2026-03",
    "2026-04",
    "2026-05",
    "2026-06",
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
    "2026-11",
  ];
  const make = (value: number, last: number): RateSeries[] =>
    months.map((month, index) => [
      month,
      index < 2 ? 1 : index === months.length - 1 ? last : value,
    ]);
  return {
    R4: make(6, 6.5),
    R5: make(7, 7.4),
    R6: make(8, 8),
    R7: make(9, 9),
    R8: make(10, 10),
  };
}

function metaFixture(overrides: Partial<PumfMeta> = {}): PumfMeta {
  return {
    doi: "doi:10.5683/SP4/TEST",
    doi_url: "https://doi.org/10.5683/SP4/TEST",
    title: "Labour Force Survey, November 2026 [Canada]",
    publication_date: "2026-12-10",
    version: 1,
    filename: "LFS_November_2026.tab",
    md5: "abc",
    ...overrides,
  };
}

function successRows(): Row[] {
  return [
    // landed_le_10: 90 employed + 10 unemployed = 100 LF, R4/R5 10%
    pumfRow({ IMMIG: "1", LFSSTAT: "1", FINALWT: "90" }),
    pumfRow({ IMMIG: "1", LFSSTAT: "3", FINALWT: "10" }),
    // landed_gt_10: 95 involuntary part-time employed + 5 unemployed = 100 LF
    pumfRow({ IMMIG: "2", LFSSTAT: "1", FINALWT: "95", WHYPT: "6" }),
    pumfRow({ IMMIG: "2", LFSSTAT: "3", FINALWT: "5" }),
    // non_immigrant: 750 employed + 50 unemployed + 10 discouraged + 5 caring
    pumfRow({ IMMIG: "3", LFSSTAT: "1", FINALWT: "750" }),
    pumfRow({ IMMIG: "3", LFSSTAT: "3", FINALWT: "50" }),
    pumfRow({
      IMMIG: "3",
      LFSSTAT: "4",
      YNOLOOK: "6",
      AVAILABL: "2",
      FINALWT: "10",
    }),
    pumfRow({ IMMIG: "3", LFSSTAT: "4", YNOLOOK: "2", FINALWT: "5" }),
    // 65+ outside the labour force, only in the 15+ scope
    pumfRow({ IMMIG: "3", AGE_12: "12", LFSSTAT: "4", FINALWT: "20" }),
  ];
}

const OPTIONS = { minRows: 0, minPopulation: 0 };

async function parseFixture(
  rows: Row[] = successRows(),
  options: ParsePumfOptions = OPTIONS,
  meta: PumfMeta = metaFixture(),
  rates: Record<string, RateSeries[]> = ratesFixture(),
  headers: string[] = [...PUMF_REQUIRED_COLUMNS],
) {
  return parsePumf(headers, rows, meta, rates, options);
}

describe("publishedRatesMap", () => {
  it("reads the reference month and trailing 12-month averages", () => {
    const rates = ratesFixture();
    const { latest, avg12 } = publishedRatesMap(rates, "2026-11");
    expect(latest).toEqual({ R4: 6.5, R5: 7.4, R6: 8, R7: 9, R8: 10 });
    expect(avg12).toEqual({ R4: 6.04, R5: 7.03, R6: 8, R7: 9, R8: 10 });
  });

  it("uses a shorter window near the start of a series", () => {
    const rates = { R4: [["2020-01", 5] as RateSeries] };
    expect(() => publishedRatesMap(rates, "2020-01")).toThrow(
      "Published R5 is missing reference month 2020-01",
    );
    const full: Record<string, RateSeries[]> = {
      R4: [["2020-01", 5]],
      R5: [["2020-01", 6]],
      R6: [["2020-01", 7]],
      R7: [["2020-01", 8]],
      R8: [["2020-01", 9]],
    };
    expect(publishedRatesMap(full, "2020-01")).toEqual({
      latest: { R4: 5, R5: 6, R6: 7, R7: 8, R8: 9 },
      avg12: { R4: 5, R5: 6, R6: 7, R7: 8, R8: 9 },
    });
  });
});

describe("parsePumf", () => {
  it("computes weighted R4/R5, gaps, counts, and explainer inputs", async () => {
    const { pumf_r5: pumf, why_r5_moves: why } = await parseFixture();
    expect(pumf.month).toBe("2026-11");
    expect(pumf.age_primary).toBe("25_54");
    expect(pumf.source).toEqual({
      doi: "doi:10.5683/SP4/TEST",
      doi_url: "https://doi.org/10.5683/SP4/TEST",
      title: "Labour Force Survey, November 2026 [Canada]",
      publication_date: "2026-12-10",
      version: 1,
      filename: "LFS_November_2026.tab",
      md5: "abc",
    });
    expect(pumf.categories).toEqual([
      { key: "landed_le_10", label: "Landed ≤10 years" },
      { key: "landed_gt_10", label: "Landed >10 years" },
      { key: "non_immigrant", label: "Non-immigrant" },
    ]);
    const s25 = pumf.scopes["25_54"];
    expect(s25.label).toBe("25–54");
    expect(s25.groups.landed_le_10).toEqual({
      r4: 10,
      r5: 10,
      r5_minus_r4: 0,
      weighted: {
        population: 100,
        labour_force: 100,
        unemployed: 10,
        discouraged: 0,
        nilf_wanted_work: 0,
        involuntary_part_time: 0,
      },
      sample: { n: 2, unemployed: 1, discouraged: 0, nilf_wanted_work: 0 },
      gap_r4_vs_non_immigrant: 3.75,
      gap_r5_vs_non_immigrant: 2.59,
      label: "Landed ≤10 years",
    });
    expect(s25.groups.landed_gt_10).toMatchObject({
      r4: 5,
      r5: 5,
      gap_r4_vs_non_immigrant: -1.25,
      gap_r5_vs_non_immigrant: -2.41,
      weighted: { involuntary_part_time: 95 },
    });
    expect(s25.groups.non_immigrant).toMatchObject({
      r4: 6.25,
      r5: 7.41,
      r5_minus_r4: 1.16,
      weighted: {
        population: 815,
        labour_force: 800,
        unemployed: 50,
        discouraged: 10,
        nilf_wanted_work: 15,
        involuntary_part_time: 0,
      },
      sample: { n: 4, unemployed: 1, discouraged: 1, nilf_wanted_work: 2 },
      gap_r4_vs_non_immigrant: 0,
      gap_r5_vs_non_immigrant: 0,
      label: "Non-immigrant",
    });
    expect(s25.all).toEqual({
      r4: 6.5,
      r5: 7.43,
      r5_minus_r4: 0.93,
      weighted: {
        population: 1015,
        labour_force: 1000,
        unemployed: 65,
        discouraged: 10,
        nilf_wanted_work: 15,
        involuntary_part_time: 95,
      },
      sample: { n: 8, unemployed: 3, discouraged: 1, nilf_wanted_work: 2 },
    });
    const s15 = pumf.scopes["15_plus"];
    expect(s15.label).toBe("15+");
    expect(s15.groups.non_immigrant.weighted.population).toBe(835);
    expect(s15.groups.non_immigrant.sample.n).toBe(5);
    expect(s15.all.sample.n).toBe(9);
    expect(s15.all.weighted.population).toBe(1035);
    expect(pumf.published_check).toEqual({
      month: "2026-11",
      r4: 6.5,
      r5: 7.4,
      source_table: "14-10-0077-01",
      pumf_weighted_r4: 6.5,
      pumf_weighted_r5: 7.43,
      pumf_weighted_r4_3dp: 6.5,
      pumf_weighted_r5_3dp: 7.426,
      matches_rounded: true,
    });
    expect(pumf.category_note).toContain("weighted 835 aged 15+");
    expect(pumf.category_note).toContain("not comparable");
    expect(pumf.category_note).toContain("non-permanent residents");

    expect(why).toEqual({
      month: "2026-11",
      published_month: "2026-11",
      window_start: "2025-12",
      window_end: "2026-11",
      discouraged: 10,
      r5_minus_r4_pp: 0.93,
      nilf_wanted_work: 15,
      labour_force: 1000,
      discouraged_share_of_lf: 1,
      discouraged_share_of_nilf_wanted_work: 66.7,
      involuntary_part_time: 95,
      rates_latest: { R4: 6.5, R5: 7.4, R6: 8, R7: 9, R8: 10 },
      rates_avg12: { R4: 6.04, R5: 7.03, R6: 8, R7: 9, R8: 10 },
      nilf_reasons: [
        {
          code: 0,
          label: "Wanted work — other reason",
          weighted: 0,
          sample: 0,
        },
        { code: 1, label: "Own illness or disability", weighted: 0, sample: 0 },
        { code: 2, label: "Caring for children", weighted: 5, sample: 1 },
        {
          code: 3,
          label: "Other personal or family responsibilities",
          weighted: 0,
          sample: 0,
        },
        { code: 4, label: "School", weighted: 0, sample: 0 },
        { code: 5, label: "Awaiting recall or reply", weighted: 0, sample: 0 },
        { code: 6, label: "Discouraged", weighted: 10, sample: 1 },
      ],
      source: "Weighted LFS PUMF; published R4–R8 from table 14-10-0077-01",
    });
  });

  it("returns null shares when no one wanted work and handles optional metadata", async () => {
    const rows = successRows().filter(
      (row) =>
        !(row.LFSSTAT === "4" && row.SURVYEAR === "2026" && row.IMMIG === "3"),
    );
    const rates = ratesFixture();
    rates.R5 = (rates.R5 ?? []).map(([month]) => [month, 6.5] as RateSeries);
    const meta = metaFixture({
      publication_date: undefined,
      version: undefined,
      filename: undefined,
      md5: undefined,
    });
    const { pumf_r5: pumf, why_r5_moves: why } = await parseFixture(
      rows,
      OPTIONS,
      meta,
      rates,
    );
    expect(pumf.source.publication_date).toBeNull();
    expect(pumf.source.version).toBeNull();
    expect(pumf.source.filename).toBeNull();
    expect(pumf.source.md5).toBeNull();
    expect(why.discouraged).toBe(0);
    expect(why.nilf_wanted_work).toBe(0);
    expect(why.discouraged_share_of_nilf_wanted_work).toBeNull();
    expect(pumf.published_check.matches_rounded).toBe(true);
  });

  it("uses the default row and population thresholds", async () => {
    await expect(parseFixture(successRows(), {})).rejects.toThrow(
      "LFS PUMF has unexpectedly few rows: 9",
    );
    await expect(parseFixture(successRows(), { minRows: 0 })).rejects.toThrow(
      "LFS PUMF weighted population is implausibly small",
    );
  });

  it("rejects missing columns and bad core values", async () => {
    await expect(
      parseFixture(successRows(), OPTIONS, metaFixture(), ratesFixture(), [
        "LFSSTAT",
      ]),
    ).rejects.toThrow("LFS PUMF is missing columns:");
    const badCases: Array<[Partial<Row>, string]> = [
      [{ SURVYEAR: "not-a-year" }, "unparseable core field on row 1"],
      [{ SURVMNTH: "" }, "unparseable core field on row 1"],
      [{ LFSSTAT: "1.5" }, "unparseable core field on row 1"],
      [{ AGE_12: "x" }, "unparseable core field on row 1"],
      [{ FINALWT: "" }, "unparseable core field on row 1"],
      [{ FINALWT: "-5" }, "invalid FINALWT on row 1"],
      [{ FINALWT: "Infinity" }, "invalid FINALWT on row 1"],
      [{ LFSSTAT: "5" }, "unexpected LFSSTAT 5 on row 1"],
      [{ IMMIG: "9" }, "unexpected IMMIG '9' on row 1"],
      [{ AGE_12: "0" }, "unexpected AGE_12 0 on row 1"],
      [{ AGE_12: "13" }, "unexpected AGE_12 13 on row 1"],
      [{ SURVMNTH: "13" }, "unexpected SURVMNTH 13 on row 1"],
      [{ SURVMNTH: "0" }, "unexpected SURVMNTH 0 on row 1"],
      [{ YNOLOOK: "9" }, "unexpected YNOLOOK 9 on row 1"],
      [{ AVAILABL: "3" }, "unexpected AVAILABL 3 on row 1"],
      [{ WHYPT: "8" }, "unexpected WHYPT 8 on row 1"],
      [{ WHYPT: "-1" }, "unexpected WHYPT -1 on row 1"],
      [{ YNOLOOK: "x" }, "invalid YNOLOOK on row 1"],
      [{ AVAILABL: "x" }, "invalid AVAILABL on row 1"],
      [{ WHYPT: "x" }, "invalid WHYPT on row 1"],
    ];
    for (const [override, message] of badCases) {
      const rows = successRows();
      rows[0] = { ...(rows[0] as Row), ...override } as Row;
      await expect(parseFixture(rows)).rejects.toThrow(message);
    }
  });

  it("rejects mixed months, too-small populations, empty groups, and published mismatches", async () => {
    const mixed = [...successRows(), pumfRow({ SURVMNTH: "10" })];
    await expect(parseFixture(mixed)).rejects.toThrow(
      "LFS PUMF should cover one reference month, found ['2026-10', '2026-11']",
    );
    await expect(parseFixture([])).rejects.toThrow(
      "LFS PUMF should cover one reference month, found []",
    );

    const noLabourForce = successRows().map((row) =>
      row.IMMIG === "2" && (row.LFSSTAT === "1" || row.LFSSTAT === "3")
        ? { ...row, LFSSTAT: "4", YNOLOOK: "0" }
        : row,
    );
    await expect(parseFixture(noLabourForce)).rejects.toThrow(
      "LFS PUMF group has no labour force",
    );

    const rates = ratesFixture();
    rates.R4 = (rates.R4 ?? []).map(([month]) => [month, 9] as RateSeries);
    await expect(
      parseFixture(successRows(), OPTIONS, metaFixture(), rates),
    ).rejects.toThrow("do not match published");

    const ratesR5 = ratesFixture();
    ratesR5.R5 = (ratesR5.R5 ?? []).map(([month]) => [month, 9] as RateSeries);
    await expect(
      parseFixture(successRows(), OPTIONS, metaFixture(), ratesR5),
    ).rejects.toThrow("do not match published");
  });
});
