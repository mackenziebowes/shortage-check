import { describe, expect, it } from "vitest";
import {
  avg12,
  getRate,
  latestPoint,
  mean,
  RATE_META,
  rateCodes,
  relativeToR4,
  rollingAvg,
  yearAvg,
} from "./rates";
import type { Series } from "./types";

const series: Series = [
  ["2025-01", 1],
  ["2025-02", 2],
  ["2025-03", 3],
];

describe("rate helpers", () => {
  it("computes means and handles empty input", () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([])).toBe(0);
  });

  it("returns the latest point and a safe fallback", () => {
    expect(latestPoint(series)).toEqual({ value: 3, asOf: "2025-03" });
    expect(latestPoint([])).toEqual({ value: 0, asOf: "" });
  });

  it("averages the trailing 12 values and falls back to available points", () => {
    expect(avg12(series)).toEqual({ value: 2, asOf: "2025-03", n: 3 });
    expect(avg12([])).toEqual({ value: 0, asOf: "", n: 0 });
  });

  it("computes rolling averages once a full window exists", () => {
    expect(rollingAvg(series, 2)).toEqual([
      ["2025-02", 1.5],
      ["2025-03", 2.5],
    ]);
    expect(rollingAvg(series, 1)).toHaveLength(3);
    expect(rollingAvg([], 3)).toEqual([]);
  });

  it("computes a calendar-year average when values exist", () => {
    expect(yearAvg(series, 2025)).toBe(2);
    expect(yearAvg(series, 2024)).toBeNull();
  });

  it("returns latest or trailing average based on mode", () => {
    expect(getRate(series, "latest")).toEqual({ value: 3, asOf: "2025-03" });
    expect(getRate(series, "avg12")).toEqual({ value: 2, asOf: "2025-03", n: 3 });
  });

  it("explains each rate relative to R4", () => {
    expect(relativeToR4("R4", 6, 6)).toMatchObject({ num: "R4" });
    expect(relativeToR4("R1", 0.9, 6.6)).toMatchObject({ num: "14%" });
    expect(relativeToR4("R1", 0.9, 6.6).label).toContain("a year or more");
    expect(relativeToR4("R2", 2.6, 6.6)).toMatchObject({ num: "39%" });
    expect(relativeToR4("R2", 2.6, 6.6).label).toContain("3 months or more");
    expect(relativeToR4("R3", 5.4, 6.6)).toMatchObject({ num: "−1.2 pts" });
    expect(relativeToR4("R5", 6.7, 6.6)).toMatchObject({ num: "+0.1 pts" });
    expect(relativeToR4("R7", 8, 6.6)).toMatchObject({ num: "+1.4 pts" });
    expect(relativeToR4("R8", 8.9, 6.6)).toMatchObject({ num: "+2.3 pts" });
    expect(relativeToR4("R1", 0, 0).num).toBe("0%");
  });

  it("exposes all eight rate definitions and codes", () => {
    expect(rateCodes()).toHaveLength(8);
    for (const code of rateCodes()) {
      expect(RATE_META[code].name.length).toBeGreaterThan(0);
      expect(RATE_META[code].chips.length).toBeGreaterThan(0);
    }
  });
});
