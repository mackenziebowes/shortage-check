import { describe, expect, it } from "vitest";
import { pySum, pythonRound } from "./rounding";

describe("pythonRound", () => {
  it("uses ties-to-even at the requested decimal place", () => {
    expect(pythonRound(2.5)).toBe(2);
    expect(pythonRound(3.5)).toBe(4);
    expect(pythonRound(-2.5)).toBe(-2);
    expect(pythonRound(-3.5)).toBe(-4);
    expect(pythonRound(0.125, 2)).toBe(0.12);
    expect(pythonRound(0.375, 2)).toBe(0.38);
  });

  it("rounds using the exact binary value like Python", () => {
    expect(pythonRound(2.675, 2)).toBe(2.67);
    expect(pythonRound(1.005, 2)).toBe(1);
    expect(pythonRound(5.974, 2)).toBe(5.97);
    expect(pythonRound(5.974, 3)).toBe(5.974);
    expect(pythonRound(1.2345, 3)).toBe(1.234);
  });

  it("handles zero, negative values, and negative digits", () => {
    expect(pythonRound(0, 2)).toBe(0);
    expect(pythonRound(-0, 2)).toBe(-0);
    expect(pythonRound(-1.25, 1)).toBe(-1.2);
    expect(pythonRound(1234, -2)).toBe(1200);
    expect(pythonRound(1250, -2)).toBe(1200);
    expect(pythonRound(1350, -2)).toBe(1400);
    expect(pythonRound(0.004, 2)).toBe(0);
  });

  it("rejects non-finite values", () => {
    expect(() => pythonRound(Number.NaN)).toThrow(RangeError);
    expect(() => pythonRound(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("pySum", () => {
  it("uses Neumaier compensation like Python 3.12+ sum()", () => {
    expect(
      pySum([6.8, 7.4, 7.8, 7.9, 7.7, 7.2, 6.6, 7.5, 7.7, 6.6, 6.5, 6.4]) / 12,
    ).toBe(7.175);
    expect(pySum([1e16, 1, -1e16])).toBe(1);
    expect(pySum([])).toBe(0);
  });

  it("keeps the same result for ordinary values", () => {
    expect(pySum([1, 2, 3])).toBe(6);
    expect(pySum([0.5, 0.25])).toBe(0.75);
  });
});
