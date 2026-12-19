import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  adjacentRateCodes,
  basisNote,
  industryWageComparison,
  LADDER_MAX_SCALE,
  ladderSparkValues,
  monthsBelowLabel,
  periodLabel,
  provinceSparkEndMonth,
  provinceStatus,
  rateBarWidth,
  rateStatus,
} from "./explorers";
import {
  buildIndustryModel,
  buildProvinceModels,
  buildSiteSummary,
} from "./site";
import type { LabourData, Series } from "./types";

const labour = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;
const summary = buildSiteSummary(labour);
const provinces = buildProvinceModels(labour, summary);
const industry = buildIndustryModel(labour);
const canadaRates = labour.rates.Canada;
if (!canadaRates) throw new Error("fixture missing Canada rates");

describe("ladder helpers", () => {
  it.each([
    ["2026-11", "avg12", "12-month average to November 2026 · unadjusted"],
    ["2026-11", "latest", "Latest month · November 2026 · raw, unadjusted"],
    ["2024-01", "latest", "Latest month · January 2024 · raw, unadjusted"],
  ] as const)("periodLabel(%s, %s) = %s", (asOf, mode, expected) => {
    expect(periodLabel(asOf, mode)).toBe(expected);
    expect(LADDER_MAX_SCALE).toBe(10);
  });

  it.each([
    [
      "R1",
      "avg12",
      "R1, Long-term unemployed: 0.9 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R2",
      "avg12",
      "R2, Unemployed 3 months or more: 2.6 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R3",
      "avg12",
      "R3, Comparable to the U.S. rate: 5.4 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R4",
      "avg12",
      "R4, The official rate: 6.6 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R5",
      "avg12",
      "R5, Plus discouraged searchers: 6.7 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R6",
      "avg12",
      "R6, Plus the waiting group: 7.2 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R7",
      "avg12",
      "R7, Plus involuntary part-timers: 8.0 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R8",
      "avg12",
      "R8, The broadest measure: 8.9 percent, 12-month average to November 2026 · unadjusted.",
    ],
    [
      "R1",
      "latest",
      "R1, Long-term unemployed: 0.9 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R2",
      "latest",
      "R2, Unemployed 3 months or more: 2.5 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R3",
      "latest",
      "R3, Comparable to the U.S. rate: 5.1 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R4",
      "latest",
      "R4, The official rate: 6.0 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R5",
      "latest",
      "R5, Plus discouraged searchers: 6.1 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R6",
      "latest",
      "R6, Plus the waiting group: 6.4 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R7",
      "latest",
      "R7, Plus involuntary part-timers: 7.3 percent, latest month · November 2026 · raw, unadjusted.",
    ],
    [
      "R8",
      "latest",
      "R8, The broadest measure: 8.1 percent, latest month · November 2026 · raw, unadjusted.",
    ],
  ] as const)(
    "rateStatus(%s, %s) speaks the full status",
    (code, mode, expected) => {
      expect(rateStatus(code, mode, canadaRates)).toBe(expected);
    },
  );

  it("builds the exact basis note for both rate modes", () => {
    expect(basisNote("avg12", "Nov 2026", 6.4, "Nov 2026")).toBe(
      "Trailing 12-month average to Nov 2026. R1–R8 are published without seasonal adjustment, so averaging 12 months compares like with like. These values are unadjusted and differ from the scoreboard’s seasonally adjusted R4 of 6.4% (Nov 2026).",
    );
    expect(basisNote("latest", "Nov 2026", 6.4, "Nov 2026")).toBe(
      "Latest month: Nov 2026 — raw and not seasonally adjusted. Seasonal swings can move one month by several tenths; switch to the 12-month average for trend. The scoreboard’s R4 is 6.4% (Nov 2026, seasonally adjusted).",
    );
    expect(basisNote("latest", "Jan 2025", 7, "Dec 2024")).toBe(
      "Latest month: Jan 2025 — raw and not seasonally adjusted. Seasonal swings can move one month by several tenths; switch to the 12-month average for trend. The scoreboard’s R4 is 7.0% (Dec 2024, seasonally adjusted).",
    );
  });

  it("maps ladder spark values for average and latest modes", () => {
    const avg = ladderSparkValues(canadaRates.R4, "avg12");
    expect(avg).toHaveLength(360);
    expect(avg[0]).toBeCloseTo(9.608333333333333, 10);
    expect(avg.at(-1)).toBeCloseTo(6.591666666666668, 10);
    const latest = ladderSparkValues(canadaRates.R4, "latest");
    expect(latest).toHaveLength(371);
    expect(latest[0]).toBe(10.3);
    expect(latest.at(-1)).toBe(6);

    const short: Series = [
      ["2026-01", 1.5],
      ["2026-02", 2.5],
    ];
    expect(ladderSparkValues(short, "latest")).toEqual([1.5, 2.5]);
    expect(ladderSparkValues(short, "avg12")).toEqual([]);
    const thirteen: Series = Array.from({ length: 13 }, (_, index) => [
      `2025-${String((index % 12) + 1).padStart(2, "0")}`,
      index + 1,
    ]);
    expect(ladderSparkValues(thirteen, "avg12")).toEqual([6.5, 7.5]);
  });

  it.each([
    ["R1", "R8", "R2"],
    ["R2", "R1", "R3"],
    ["R3", "R2", "R4"],
    ["R4", "R3", "R5"],
    ["R5", "R4", "R6"],
    ["R6", "R5", "R7"],
    ["R7", "R6", "R8"],
    ["R8", "R7", "R1"],
  ] as const)("adjacentRateCodes(%s) = %s / %s", (code, prev, next) => {
    expect(adjacentRateCodes(code)).toEqual({ prev, next });
  });

  it.each([
    [-2, 0],
    [0, 0],
    [2.5, 25],
    [5, 50],
    [7.5, 75],
    [10, 100],
    [15, 100],
  ])("rateBarWidth(%d) clamps to %d", (value, expected) => {
    expect(rateBarWidth(value)).toBe(expected);
  });
});

describe("province helpers", () => {
  it("builds exact province status strings", () => {
    const canada = provinces.find((model) => model.geo === "Canada");
    const ontario = provinces.find((model) => model.geo === "Ontario");
    const manitoba = provinces.find((model) => model.geo === "Manitoba");
    if (!canada || !ontario || !manitoba) throw new Error("missing fixtures");
    expect(provinceStatus(canada)).toBe(
      "Canada: 2.79 unemployed people per open job, Sep 2026. Official rate 6.4 percent, R8 12-month average 8.9 percent, vacancy rate 2.9 percent.",
    );
    expect(provinceStatus(ontario)).toBe(
      "Ontario: 3.51 unemployed people per open job, Sep 2026. Official rate 7.2 percent, R8 12-month average 9.9 percent, vacancy rate 2.6 percent.",
    );
    expect(provinceStatus(manitoba)).toBe(
      "Manitoba: 1.81 unemployed people per open job, Sep 2026. Official rate 4.6 percent, R8 12-month average 7.3 percent, vacancy rate 3.4 percent.",
    );
  });

  it("labels months below the shortage line", () => {
    expect(monthsBelowLabel(0)).toBe("none");
    expect(monthsBelowLabel(1)).toBe("1 month");
    expect(monthsBelowLabel(2)).toBe("2 months");
    expect(monthsBelowLabel(16)).toBe("16 months");
  });

  it("formats the final spark month and empty-series fallback", () => {
    const canada = provinces.find((model) => model.geo === "Canada");
    if (!canada) throw new Error("missing Canada");
    expect(provinceSparkEndMonth(canada)).toBe("Sep 2026");
    expect(
      provinceSparkEndMonth({
        ...canada,
        series: [["2024-03", 1, 2, 1, null, null]],
      }),
    ).toBe("Mar 2024");
    expect(provinceSparkEndMonth({ ...canada, series: [] })).toBe("Jan 0");
  });
});

describe("industryWageComparison", () => {
  it("describes wages below, equal to and above the all-industries average", () => {
    expect(industryWageComparison(industry)).toBe(
      "below the all-industries average of $29.10/h",
    );
    expect(
      industryWageComparison({
        ...industry,
        top: { ...industry.top, wage: industry.totalWage },
      }),
    ).toBe("against an all-industries average of $29.10/h");
    expect(
      industryWageComparison({
        ...industry,
        top: { ...industry.top, wage: industry.totalWage + 1 },
        totalWage: 28.5,
      }),
    ).toBe("against an all-industries average of $28.50/h");
  });
});
