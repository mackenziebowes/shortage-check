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
    const broken = { ...data, rates: {} } as unknown as LabourData;
    expect(() => buildSiteSummary(broken)).toThrow("Missing Canada rates");
    expect(() => buildScoreSparks(broken)).toThrow("Missing Canada rates");
    expect(() => buildHistoryModel(broken)).toThrow("Missing Canada rates");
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
    expect(provinces.find((model) => model.geo === "Quebec")?.monthsBelow).toBeGreaterThan(0);
    const industry = buildIndustryModel(data);
    expect(industry.rows).toHaveLength(20);
    expect(industry.top.fullName).toBe("Accommodation and food services");
    expect(industry.mostVacancies.fullName).toBe("Health care and social assistance");
    expect(industry.lowest.fullName).toBe("Educational services");
    expect(industry.top.aboveTotal).toBe(true);
    expect(industry.lowest.aboveTotal).toBe(false);
  });

  it("parses sector codes and names", () => {
    expect(sectorCode("Construction [23]")).toBe("23");
    expect(sectorCode("No code")).toBe("");
    expect(sectorFullName("Construction [23]")).toBe("Construction");
    expect(provinceOrder([])).toEqual([]);
  });
});
