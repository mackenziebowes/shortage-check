import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { LabourData, RateCode } from "../types";
import { RATE_CODES } from "../types";
import { buildSiteSummary, compactMillions } from "./summary";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;

describe("compactMillions", () => {
  it.each([
    [0, "0.00M"],
    [999, "1.00M"],
    [1451, "1.45M"],
    [1234567, "1234.57M"],
  ])("formats %d thousands as %s", (thousands, expected) => {
    expect(compactMillions(thousands)).toBe(expected);
  });
});

describe("buildSiteSummary", () => {
  it("builds the complete headline summary from Canada data", () => {
    const summary = buildSiteSummary(data);
    expect(summary.generatedLabel).toBe("18 Dec 2026");
    expect(summary.latestLine).toBe("Jobs Nov 2026 · Vacancies Sep 2026");
    expect(summary.ratio).toEqual({
      date: "2026-09",
      monthLong: "September 2026",
      monthShort: "Sep 2026",
      value: 2.793,
      exact: "2.79",
      rounded: "2.8",
      people: 1474900,
      jobs: 528115,
      peopleLabel: "1,474,900",
      jobsLabel: "528,115",
    });
    expect(summary.lfs).toEqual({
      rate: 6.4,
      monthShort: "Nov 2026",
      unemploymentThousands: 1451,
      countLabel: "1.45M",
      r4Sa: 6.4,
    });
    expect(summary.rates.monthShort).toBe("Nov 2026");
    expect(Object.keys(summary.rates.avg)).toEqual([...RATE_CODES]);
    expect(Object.keys(summary.rates.latest)).toEqual([...RATE_CODES]);

    const expectedAvg: Record<RateCode, number> = {
      R1: 0.8750000000000001,
      R2: 2.65,
      R3: 5.441666666666666,
      R4: 6.591666666666668,
      R5: 6.741666666666666,
      R6: 7.175000000000001,
      R7: 7.974999999999999,
      R8: 8.883333333333333,
    };
    const expectedLatest: Record<RateCode, number> = {
      R1: 0.9,
      R2: 2.5,
      R3: 5.1,
      R4: 6,
      R5: 6.1,
      R6: 6.4,
      R7: 7.3,
      R8: 8.1,
    };
    for (const code of RATE_CODES) {
      expect(summary.rates.avg[code]?.value).toBeCloseTo(expectedAvg[code], 10);
      expect(summary.rates.avg[code]?.asOf).toBe("2026-11");
      expect((summary.rates.avg[code] as unknown as { n: number }).n).toBe(12);
      expect(summary.rates.latest[code]).toEqual({
        value: expectedLatest[code],
        asOf: "2026-11",
      });
    }
    expect(summary.rates.r8Avg).toBeCloseTo(8.883333333333333, 10);
    expect(summary.rates.r8Latest).toBe(8.1);
    expect(summary.rates.r1Avg).toBeCloseTo(0.8750000000000001, 10);
    expect(summary.rates.r4Avg).toBeCloseTo(6.591666666666668, 10);
    expect(summary.rates.r1SharePct).toBe(13);
    expect(summary.rates.r8GapAvg).toBeCloseTo(2.291666666666665, 10);
    expect(summary.rates.r8GapLatest).toBeCloseTo(2.0999999999999996, 10);
    expect(summary.rates.r1Vs2019).toBeCloseTo(1.875, 10);
    expect(summary.rates.r4Vs2019).toBeCloseTo(1.1598240469208214, 10);
    expect(summary.rates.r8Vs2019).toBeCloseTo(1.108108108108108, 10);

    expect(summary.jv).toEqual({
      vacancies: 528115,
      vacanciesLabel: "528,115",
      rate: 2.9,
      monthShort: "Sep 2026",
    });
    expect(summary.provinces.lowest).toEqual({
      geo: "Manitoba",
      ratio: 1.809,
    });
    expect(summary.provinces.highest).toEqual({
      geo: "Newfoundland and Labrador",
      ratio: 4.241,
    });
    expect(summary.provinces.list).toEqual([
      { geo: "Manitoba", ratio: 1.809 },
      { geo: "Saskatchewan", ratio: 2.203 },
      { geo: "Quebec", ratio: 2.375 },
      { geo: "Nova Scotia", ratio: 2.377 },
      { geo: "Alberta", ratio: 2.466 },
      { geo: "British Columbia", ratio: 2.477 },
      { geo: "New Brunswick", ratio: 3.345 },
      { geo: "Ontario", ratio: 3.513 },
      { geo: "Prince Edward Island", ratio: 4.108 },
      { geo: "Newfoundland and Labrador", ratio: 4.241 },
    ]);
    expect(summary.sectors).toEqual({
      totalRate: 2.9,
      quarterLabel: "Q3 2026",
    });
  });

  it.each([
    [
      "missing ratio series",
      (d: LabourData) => {
        delete (d.ratio as Record<string, unknown>).Canada;
      },
      "Missing Canada ratio series",
    ],
    [
      "empty ratio series",
      (d: LabourData) => {
        d.ratio.Canada = [];
      },
      "Missing Canada ratio series",
    ],
    [
      "missing LFS Canada",
      (d: LabourData) => {
        delete (d.lfs as Record<string, unknown>).Canada;
      },
      "Missing Canada unemployment rate",
    ],
    [
      "missing LFS rate",
      (d: LabourData) => {
        const canada = d.lfs.Canada;
        if (canada)
          delete (canada as Record<string, unknown>).unemployment_rate;
      },
      "Missing Canada unemployment rate",
    ],
    [
      "missing LFS level",
      (d: LabourData) => {
        const canada = d.lfs.Canada;
        if (canada) delete (canada as Record<string, unknown>).unemployment;
      },
      "Missing Canada unemployment level",
    ],
    [
      "missing JV Canada",
      (d: LabourData) => {
        delete (d.jv as Record<string, unknown>).Canada;
      },
      "Missing Canada vacancies",
    ],
    [
      "missing JV vacancies",
      (d: LabourData) => {
        const canada = d.jv.Canada;
        if (canada) delete (canada as Record<string, unknown>).vacancies;
      },
      "Missing Canada vacancies",
    ],
    [
      "missing JV vacancy rate",
      (d: LabourData) => {
        const canada = d.jv.Canada;
        if (canada) delete (canada as Record<string, unknown>).vacancy_rate;
      },
      "Missing Canada vacancy rate",
    ],
    [
      "missing Canada rates",
      (d: LabourData) => {
        delete (d.rates as Record<string, unknown>).Canada;
      },
      "Missing Canada rates series",
    ],
    [
      "no provinces",
      (d: LabourData) => {
        d.geographies = ["Canada"];
      },
      "Missing province list",
    ],
    [
      "missing province ratio",
      (d: LabourData) => {
        d.geographies = ["Canada", "Ontario"];
        delete (d.ratio as Record<string, unknown>).Ontario;
      },
      "Missing ratio Ontario",
    ],
    [
      "empty province ratio",
      (d: LabourData) => {
        d.geographies = ["Canada", "Ontario"];
        d.ratio.Ontario = [];
      },
      "Missing ratio Ontario",
    ],
  ])("throws for %s", (_label, mutate, message) => {
    const clone = structuredClone(data);
    mutate(clone);
    expect(() => buildSiteSummary(clone)).toThrow(message);
  });

  it.each(RATE_CODES)("throws when Canada %s is missing", (code) => {
    const clone = structuredClone(data);
    const canada = clone.rates.Canada;
    if (canada) delete (canada as Record<string, unknown>)[code];
    expect(() => buildSiteSummary(clone)).toThrow(
      `Missing Canada ${code} series`,
    );
  });

  it.each(["R1", "R4", "R8"] as const)(
    "zeroes only the %s 2019 comparison when its 2019 baseline is absent",
    (code) => {
      const clone = structuredClone(data);
      const canada = clone.rates.Canada;
      if (!canada) throw new Error("fixture missing Canada rates");
      canada[code] = canada[code].filter(
        (point) => !point[0].startsWith("2019"),
      );
      const summary = buildSiteSummary(clone);
      const field = `${code.toLowerCase()}Vs2019` as
        | "r1Vs2019"
        | "r4Vs2019"
        | "r8Vs2019";
      expect(summary.rates[field]).toBe(0);
      for (const other of ["r1Vs2019", "r4Vs2019", "r8Vs2019"] as const) {
        if (other !== field) expect(summary.rates[other]).toBeGreaterThan(0);
      }
    },
  );
});
