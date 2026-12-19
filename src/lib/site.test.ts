import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildHistoryModel,
  buildIndustryModel,
  buildProvinceModels,
  buildScoreSparks,
  buildSiteSummary,
  provinceOrder,
  sectorCode,
  sectorFullName,
} from "./site";
import type { LabourData } from "./types";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;
const summary = buildSiteSummary(data);

describe("site model", () => {
  it("builds the headline summary from Canada data", () => {
    expect(summary.ratio.exact).toBe("2.79");
    expect(summary.ratio.rounded).toBe("2.8");
    expect(summary.ratio.monthLong).toBe("September 2026");
    expect(summary.lfs.rate).toBe(6.4);
    expect(summary.lfs.monthShort).toBe("Nov 2026");
    expect(summary.lfs.countLabel).toBe("1.45M");
    expect(summary.rates.r4Avg).toBeCloseTo(6.59, 1);
    expect(summary.rates.r8Avg).toBeCloseTo(8.88, 1);
    expect(summary.rates.r8Latest).toBe(8.1);
    expect(summary.rates.r1SharePct).toBe(13);
    expect(summary.jv.vacanciesLabel).toBe("528,115");
    expect(summary.latestLine).toBe("Jobs Nov 2026 · Vacancies Sep 2026");
    expect(summary.generatedLabel).toBe("18 Dec 2026");
    expect(summary.provinces.lowest.geo).toBe("Manitoba");
    expect(summary.provinces.highest.geo).toBe("Newfoundland and Labrador");
  });

  it("throws when required Canadian series are missing", () => {
    const clone = () => structuredClone(data);
    const missingRates = clone();
    delete (missingRates.rates as Record<string, unknown>).Canada;
    expect(() => buildSiteSummary(missingRates)).toThrow(
      "Missing Canada rates series",
    );
    expect(() => buildScoreSparks(missingRates)).toThrow(
      "Missing Canada rates series",
    );
    expect(() => buildHistoryModel(missingRates)).toThrow(
      "Missing Canada rates series",
    );

    const missingRatio = clone();
    delete (missingRatio.ratio as Record<string, unknown>).Canada;
    expect(() => buildSiteSummary(missingRatio)).toThrow(
      "Missing Canada ratio series",
    );

    const emptyRatio = clone();
    emptyRatio.ratio.Canada = [];
    expect(() => buildSiteSummary(emptyRatio)).toThrow(
      "Missing Canada ratio series",
    );

    const missingLfs = clone();
    delete (missingLfs.lfs as Record<string, unknown>).Canada;
    expect(() => buildSiteSummary(missingLfs)).toThrow(
      "Missing Canada unemployment rate",
    );

    const missingJv = clone();
    delete (missingJv.jv as Record<string, unknown>).Canada;
    expect(() => buildSiteSummary(missingJv)).toThrow(
      "Missing Canada vacancies",
    );

    const missingCode = clone();
    const canada = missingCode.rates.Canada as unknown as Record<
      string,
      unknown
    >;
    delete canada.R4;
    expect(() => buildSiteSummary(missingCode)).toThrow(
      "Missing Canada R4 series",
    );

    const missingProvince = clone();
    missingProvince.geographies = ["Canada", "Ontario"];
    delete (missingProvince.ratio as Record<string, unknown>).Ontario;
    expect(() => buildSiteSummary(missingProvince)).toThrow(
      "Missing ratio Ontario",
    );

    const missingProvinceR4 = clone();
    missingProvinceR4.geographies = ["Canada", "Ontario"];
    delete (missingProvinceR4.lfs as Record<string, unknown>).Ontario;
    expect(() => buildProvinceModels(missingProvinceR4, summary)).toThrow(
      "Missing unemployment Ontario",
    );

    const missingProvinceR8 = clone();
    missingProvinceR8.geographies = ["Canada", "Ontario"];
    delete (missingProvinceR8.rates as Record<string, unknown>).Ontario;
    expect(() => buildProvinceModels(missingProvinceR8, summary)).toThrow(
      "Missing R8 Ontario",
    );

    const missingProvinceJv = clone();
    missingProvinceJv.geographies = ["Canada", "Ontario"];
    delete (missingProvinceJv.jv as Record<string, unknown>).Ontario;
    expect(() => buildProvinceModels(missingProvinceJv, summary)).toThrow(
      "Missing vacancy rate Ontario",
    );

    const emptySectors = clone();
    emptySectors.sectors.industries = [];
    expect(() => buildIndustryModel(emptySectors)).toThrow(
      "Missing industry rows",
    );
  });

  it("falls back to zero 2019 ratios when baseline years are absent", () => {
    const recentOnly = structuredClone(data);
    const canada = recentOnly.rates.Canada;
    if (!canada) throw new Error("fixture missing Canada rates");
    for (const code of ["R1", "R4", "R8"] as const) {
      canada[code] = canada[code].filter((point) => point[0] >= "2025-01");
    }
    const result = buildSiteSummary(recentOnly);
    expect(result.rates.r1Vs2019).toBe(0);
    expect(result.rates.r4Vs2019).toBe(0);
    expect(result.rates.r8Vs2019).toBe(0);
  });

  it("handles a single industry without a recognised code", () => {
    const custom = structuredClone(data);
    custom.sectors.industries = [
      {
        industry: "Test industry",
        vacancy_rate: 2,
        vacancies: 0,
        wage: 20,
      },
    ];
    const model = buildIndustryModel(custom);
    expect(model.rows[0]?.shortName).toBe("Test industry");
    expect(model.rows[0]?.vacancies).toBe(0);
    expect(model.top.code).toBe("");
    expect(model.mostVacancies.fullName).toBe("Test industry");
  });

  it("builds sparklines, history, provinces and industry models", () => {
    const sparks = buildScoreSparks(data);
    expect(sparks.r4).toHaveLength(60);
    expect(sparks.jobs).toHaveLength(60);
    const history = buildHistoryModel(data);
    expect(history.points[0]?.date).toBe("1998-01");
    expect(history.rows.at(-1)?.label).toBe("2026 YTD");
    const provinces = buildProvinceModels(data, summary);
    expect(provinces).toHaveLength(11);
    const ordered = provinceOrder(provinces);
    expect(ordered[0]?.geo).toBe("Canada");
    expect(ordered[1]?.geo).toBe("Manitoba");
    expect(ordered.at(-1)?.geo).toBe("Newfoundland and Labrador");
    const canada = provinces.find((model) => model.isCanada);
    expect(canada?.compareLead).toBe("National benchmark.");
    const ontario = provinces.find((model) => model.geo === "Ontario");
    expect(ontario?.compareLead).toMatch(/above/);
    expect(ontario?.compareTail.startsWith("the national ratio")).toBe(true);
    expect(ontario?.monthsBelow).toBe(0);
    expect(
      provinces.find((model) => model.geo === "Quebec")?.monthsBelow,
    ).toBeGreaterThan(0);
    const industry = buildIndustryModel(data);
    expect(industry.rows).toHaveLength(20);
    expect(industry.top.fullName).toBe("Accommodation and food services");
    expect(industry.mostVacancies.fullName).toBe(
      "Health care and social assistance",
    );
    expect(industry.lowest.fullName).toBe("Educational services");
    expect(industry.top.aboveTotal).toBe(true);
    expect(industry.lowest.aboveTotal).toBe(false);
  });

  it("parses sector codes and names", () => {
    expect(sectorCode("Construction [23]")).toBe("23");
    expect(sectorCode("Trade [23] and [45]")).toBe("45");
    expect(sectorCode("Prefix [23] suffix")).toBe("");
    expect(sectorCode("Industry[23]")).toBe("23");
    expect(sectorCode("Industry []")).toBe("");
    expect(sectorCode("No code")).toBe("");
    expect(sectorFullName("Construction [23]")).toBe("Construction");
    expect(sectorFullName("Industry[23]")).toBe("Industry");
    expect(sectorFullName("Industry  [23]")).toBe("Industry");
    expect(sectorFullName("Industry [23] extra")).toBe("Industry [23] extra");
    expect(provinceOrder([])).toEqual([]);
  });

  it("handles tied vacancies, equal rate thresholds and trailing industry rows", () => {
    const custom = structuredClone(data);
    custom.sectors.total = {
      industry: "Total",
      vacancy_rate: 2.9,
      vacancies: 999,
      wage: 29.1,
    };
    custom.sectors.industries = [
      {
        industry: "First industry [11]",
        vacancy_rate: 2.9,
        vacancies: 150,
        wage: 20,
      },
      {
        industry: "Second industry [22]",
        vacancy_rate: 3,
        vacancies: 150,
        wage: 21,
      },
      {
        industry: "Third industry [33]",
        vacancy_rate: 2.8,
        vacancies: 50,
        wage: 22,
      },
      {
        industry: "No code",
        vacancy_rate: 3.1,
        vacancies: 100,
        wage: 23,
      },
    ];
    const model = buildIndustryModel(custom);
    expect(model.rows.map((row) => row.code)).toEqual(["11", "22", "33", ""]);
    expect(model.rows.map((row) => row.aboveTotal)).toEqual([
      false,
      true,
      false,
      true,
    ]);
    expect(model.top.code).toBe("11");
    expect(model.mostVacancies.code).toBe("11");
    expect(model.lowest.fullName).toBe("No code");
    expect(model.lowest.shortName).toBe("No code");
  });
});
