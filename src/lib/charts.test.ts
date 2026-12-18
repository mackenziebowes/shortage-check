import { describe, expect, it } from "vitest";
import {
  buildHistoryRows,
  buildHistorySeries,
  buildProvinceSparkGeometry,
  buildRatioRows,
  buildSparkGeometry,
  type HistoryPoint,
  nearestIndex,
  tooltipPosition,
} from "./charts";
import type { RateCode, RatioPoint, Series } from "./types";

const points: HistoryPoint[] = [
  { date: "2025-01", r8: 9, r4: 6, r1: 1 },
  { date: "2025-02", r8: 10, r4: 7, r1: 2 },
  { date: "2026-01", r8: 8, r4: 6, r1: 1 },
];

describe("chart geometry and tables", () => {
  it("builds a sparkline path and baseline", () => {
    const geometry = buildSparkGeometry([1, 2, 3]);
    expect(geometry.line.startsWith("M2.0")).toBe(true);
    expect(geometry.area.endsWith("Z")).toBe(true);
    expect(geometry.baselineY).toBe(102);
    expect(geometry.firstX).toBe(2);
    expect(geometry.lastX).toBe(398);
  });

  it("handles flat series and tiny series safely", () => {
    const flat = buildSparkGeometry([5, 5], {
      width: 100,
      height: 40,
      padTop: 5,
      padBottom: 5,
      minRange: 1,
    });
    expect(flat.line).toBe("M2.0 20.0 L98.0 20.0");
    expect(flat.area).toBe("M2.0 20.0 L98.0 20.0 L98.0 35 L2.0 35 Z");
    expect(flat.lastY).toBe(20);
    const empty = buildSparkGeometry([1]);
    expect(empty).toEqual({
      line: "",
      area: "",
      lastX: 2,
      lastY: 8,
      firstX: 2,
      baselineY: 102,
    });
  });

  it("uses the actual min and max and respects an explicit zero minRange", () => {
    expect(buildSparkGeometry([3, 1, 2]).line).toBe(
      "M2.0 8.0 L200.0 102.0 L398.0 55.0",
    );
    expect(buildSparkGeometry([1, 2], { minRange: 1 }).line).toBe(
      "M2.0 102.0 L398.0 8.0",
    );
    expect(buildSparkGeometry([1, 1.05], { minRange: 0 }).line).toBe(
      "M2.0 102.0 L398.0 8.0",
    );
    expect(buildSparkGeometry([5, 5]).lastY).toBe(55);
    expect(buildSparkGeometry([5, 5], { minRange: 2 }).line).toContain("L");
  });

  it("builds province spark geometry with a shortage line at 1.0", () => {
    const series: RatioPoint[] = [
      ["2025-01", 2, 10, 5, 5, 2],
      ["2025-02", 3, 10, 3, 5, 2],
      ["2026-01", 4, 10, 2.5, 5, 2],
    ];
    const geometry = buildProvinceSparkGeometry(series);
    expect(geometry.max).toBe(4.5);
    expect(geometry.line).toBe("M2.0 60.2 L200.0 39.3 L398.0 18.4");
    expect(geometry.area).toBe(
      "M2.0 60.2 L200.0 39.3 L398.0 18.4 L398.0 102 L2.0 102 Z",
    );
    expect(geometry.shortageLineY).toBeCloseTo(81.11, 2);
    expect(geometry.lastY).toBeCloseTo(18.44, 2);
    expect(buildProvinceSparkGeometry([]).max).toBe(1.2);
  });

  it("skips history dates missing from any paired series", () => {
    const make = (values: number[]): Series =>
      values.map((value, index) => [
        `${1996 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`,
        value,
      ]);
    const values = Array.from({ length: 40 }, (_, index) => 5 + index * 0.1);
    const full = make(values);
    const r4 = full.filter((point) => point[0] !== "1998-03");
    const r1 = full.filter((point) => point[0] !== "1998-05");
    const history = buildHistorySeries({
      R1: r1,
      R4: r4,
      R8: full,
    } as unknown as Record<RateCode, Series>);
    expect(history.map((point) => point.date)).not.toContain("1998-03");
    expect(history.map((point) => point.date)).not.toContain("1998-05");
    expect(history[0]?.date).toBe("1998-01");
  });

  it("aligns history series from 1998 onward and groups yearly rows", () => {
    const make = (values: number[]): Series =>
      values.map((value, index) => [
        `${1996 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`,
        value,
      ]);
    const values = Array.from({ length: 40 }, (_, index) => 5 + index * 0.1);
    const rates = {
      R1: make(values.map((value) => value / 10)),
      R4: make(values),
      R8: make(values.map((value) => value + 2)),
    } as unknown as Record<RateCode, Series>;
    const history = buildHistorySeries(rates);
    expect(history[0]?.date).toBe("1998-01");
    const rows = buildHistoryRows(history);
    expect(rows.at(-1)?.label).toBe("1999 YTD");
    expect(rows[0]?.gap).toBeCloseTo(2, 5);
  });

  it("groups ratio rows with low, high and averages", () => {
    const series: RatioPoint[] = [
      ["2025-01", 2, 100, 50, 5, 2],
      ["2025-02", 3, 300, 100, 5, 2],
      ["2026-01", 4, 400, 100, 5, 2],
    ];
    const rows = buildRatioRows(series);
    expect(rows).toEqual([
      {
        label: "2025",
        average: 2.5,
        low: 2,
        high: 3,
        unemployed: 200,
        vacancies: 75,
      },
      {
        label: "2026 YTD",
        average: 4,
        low: 4,
        high: 4,
        unemployed: 400,
        vacancies: 100,
      },
    ]);
    expect(buildRatioRows([])).toEqual([]);
  });

  it("positions tooltips inside chart bounds and flips near edges", () => {
    expect(tooltipPosition(100, 100, 400, 300, 80, 40)).toEqual({
      left: 116,
      top: 46,
    });
    expect(tooltipPosition(380, 100, 400, 300, 80, 40)).toEqual({
      left: 284,
      top: 46,
    });
    expect(tooltipPosition(100, 5, 400, 300, 80, 40)).toEqual({
      left: 116,
      top: 21,
    });
    expect(tooltipPosition(100, 100, 202, 300, 80, 40)).toEqual({
      left: 116,
      top: 46,
    });
    expect(tooltipPosition(100, 60, 400, 300, 80, 40)).toEqual({
      left: 116,
      top: 6,
    });
    expect(tooltipPosition(10, 10, 60, 50, 80, 40)).toEqual({
      left: 6,
      top: 6,
    });
  });

  it("maps pointer x to nearest index and clamps", () => {
    expect(nearestIndex(50, 0, 100, 3)).toBe(1);
    expect(nearestIndex(-20, 0, 100, 3)).toBe(0);
    expect(nearestIndex(200, 0, 100, 3)).toBe(2);
    expect(nearestIndex(10, 0, 0, 5)).toBe(0);
    expect(nearestIndex(10, 0, 10, 1)).toBe(0);
  });
});
