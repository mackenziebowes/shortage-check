import { describe, expect, it } from "vitest";
import {
  clamp,
  formatDateLabel,
  formatInt,
  formatWage,
  hexToRgba,
  monthLong,
  monthShort,
  parseMonth,
  pct1,
  pct2,
  pct3,
  quarterLabel,
  rangeLabel,
  signedPoints,
} from "./format";

describe("format helpers", () => {
  it("parses months into year, month and absolute index", () => {
    expect(parseMonth("2026-11")).toEqual({
      year: 2026,
      month: 11,
      index: 2026 * 12 + 10,
    });
    expect(parseMonth("1999-01")).toEqual({
      year: 1999,
      month: 1,
      index: 1999 * 12,
    });
    expect(parseMonth("")).toEqual({ year: 0, month: 1, index: 0 });
    expect(parseMonth("2026")).toEqual({
      year: 2026,
      month: 1,
      index: 2026 * 12,
    });
  });

  it("handles invalid months with empty labels rather than crashing", () => {
    expect(monthShort("2026-13")).toBe(" 2026");
    expect(monthLong("2026-00")).toBe(" 2026");
    expect(formatDateLabel("")).toBe("1 Jan ");
    expect(formatDateLabel("2026-13-99")).toBe("99  2026");
    expect(rangeLabel("2026-13", "2026-14")).toBe("– 2026");
    expect(rangeLabel("2025-13", "2026-14")).toBe(" 2025– 2026");
  });

  it("formats short, long and quarter labels", () => {
    expect(monthShort("2026-09")).toBe("Sep 2026");
    expect(monthLong("2026-12")).toBe("December 2026");
    expect(quarterLabel("2026-07")).toBe("Q3 2026");
    expect(quarterLabel("2026-01")).toBe("Q1 2026");
    expect(quarterLabel("2026-12")).toBe("Q4 2026");
  });

  it("formats ISO dates and day labels", () => {
    expect(formatDateLabel("2026-12-18T20:10:36+00:00")).toBe("18 Dec 2026");
    expect(formatDateLabel("2026-01-05")).toBe("5 Jan 2026");
  });

  it("formats integers and wages", () => {
    expect(formatInt(1_474_900.4)).toBe("1,474,900");
    expect(formatInt(Number.NaN)).toBe("0");
    expect(formatWage(19.1)).toBe("$19.10/h");
    expect(formatWage(null)).toBe("n/a");
    expect(formatWage(undefined)).toBe("n/a");
  });

  it("formats signed point changes with a true minus sign", () => {
    expect(signedPoints(2.31)).toBe("+2.3 pts");
    expect(signedPoints(-1.24)).toBe("−1.2 pts");
    expect(signedPoints(0.04)).toBe("0.0 pts");
    expect(signedPoints(-0.04)).toBe("0.0 pts");
  });

  it("converts hex colours to rgba, including short and invalid forms", () => {
    expect(hexToRgba("#df4f2b", 0.5)).toBe("rgba(223, 79, 43, 0.5)");
    expect(hexToRgba("abc", 1)).toBe("rgba(170, 187, 204, 1)");
    expect(hexToRgba("nothex", 0.2)).toBe("rgba(0, 0, 0, 0.2)");
  });

  it("clamps values", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it("formats percentages and month ranges", () => {
    expect(pct1(6.59)).toBe("6.6%");
    expect(pct2(0.13)).toBe("0.13%");
    expect(pct3(5.974)).toBe("5.974%");
    expect(rangeLabel("2026-09", "2026-11")).toBe("Sep–Nov 2026");
    expect(rangeLabel("2025-12", "2026-11")).toBe("Dec 2025–Nov 2026");
    expect(rangeLabel("", "2026-11")).toBe("");
  });
});
