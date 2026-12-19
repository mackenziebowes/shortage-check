import { describe, expect, it } from "vitest";
import {
  buildHistoryRows,
  buildHistorySeries,
  buildProvinceSparkGeometry,
  buildRatioRows,
  buildSparkGeometry,
  type HistoryPoint,
  historyAriaLabel,
  historyEndLabels,
  historyEndPoint,
  historyGapLabel,
  historyMaxY,
  historyStatus,
  historyTooltipModel,
  nearestIndex,
  ratioAriaLabel,
  ratioExtremes,
  ratioMinLabel,
  ratioStatus,
  ratioThresholdLabels,
  ratioTooltipModel,
  stepIndexForKey,
  tooltipPosition,
} from "./charts";
import type { RateCode, RatioPoint, Series } from "./types";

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
    expect(rows[0]?.r1).toBeCloseTo(0.74, 5);
    expect(rows.at(-1)?.r1).toBeCloseTo(0.82, 5);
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
    expect(tooltipPosition(370, 100, 400, 300, 20, 40)).toEqual({
      left: 334,
      top: 46,
    });
    expect(tooltipPosition(420, 100, 400, 300, 80, 40)).toEqual({
      left: 314,
      top: 46,
    });
  });

  it("maps pointer x to nearest index and clamps", () => {
    expect(nearestIndex(50, 0, 100, 3)).toBe(1);
    expect(nearestIndex(-20, 0, 100, 3)).toBe(0);
    expect(nearestIndex(200, 0, 100, 3)).toBe(2);
    expect(nearestIndex(10, 0, 0, 5)).toBe(0);
    expect(nearestIndex(10, 0, 10, 1)).toBe(0);
    expect(nearestIndex(30, 100, 200, 5)).toBe(0);
    expect(nearestIndex(0, 30, 10, 2)).toBe(0);
  });
});

describe("chart interaction helpers", () => {
  it.each([
    ["ArrowLeft", 2, 5, 1],
    ["ArrowLeft", 0, 5, 0],
    ["ArrowRight", 2, 5, 3],
    ["ArrowRight", 4, 5, 4],
    ["Home", 3, 5, 0],
    ["End", 1, 5, 4],
    ["Enter", 3, 5, null],
    ["Escape", 3, 5, null],
    ["", 3, 5, null],
  ] as const)(
    "stepIndexForKey(%s, %d, %d) = %s",
    (key, current, count, expected) => {
      expect(stepIndexForKey(key, current, count)).toBe(expected);
    },
  );

  it("finds the first minimum and last point of a ratio series", () => {
    const series: RatioPoint[] = [
      ["2025-01", 2, 10, 5, 5, 2],
      ["2025-02", 1, 20, 6, null, null],
      ["2025-03", 1, 30, 7, 5, 2],
      ["2025-04", 3, 40, 8, 5, 2],
    ];
    expect(ratioExtremes(series)).toEqual({
      minIndex: 1,
      minPoint: series[1],
      lastPoint: series[3],
    });
    expect(ratioExtremes([])).toEqual({
      minIndex: 0,
      minPoint: ["", 0, 0, 0, null, null],
      lastPoint: ["", 0, 0, 0, null, null],
    });
  });

  it("builds ratio labels for narrow and wide charts", () => {
    const point: RatioPoint = ["2022-07", 1.024, 100, 10, 5, 2];
    expect(ratioThresholdLabels(true)).toEqual({
      line: "Shortage line · 1.0",
      zone: "SHORTAGE ZONE",
    });
    expect(ratioThresholdLabels(false)).toEqual({
      line: "Aggregate shortage line · 1.0",
      zone: "AGGREGATE SHORTAGE ZONE",
    });
    expect(ratioMinLabel(point, true)).toBe("1.02 · Jul 2022");
    expect(ratioMinLabel(point, false)).toBe("Closest ever: 1.02 · July 2022");
  });

  it("builds the ratio status and tooltip with numeric and missing rates", () => {
    const full: RatioPoint = ["2026-09", 2.793, 1474900, 528115, 6.4, 2.9];
    const missingRates: RatioPoint = [
      "2026-09",
      2.793,
      1474900,
      528115,
      null,
      null,
    ];
    expect(ratioStatus(full)).toBe(
      "September 2026: 2.79 unemployed people per open job. 1,474,900 unemployed, 528,115 open jobs. Official rate 6.4 percent. Vacancy rate 2.9 percent.",
    );
    expect(ratioStatus(missingRates)).toBe(
      "September 2026: 2.79 unemployed people per open job. 1,474,900 unemployed, 528,115 open jobs. Official rate n/a percent. Vacancy rate n/a percent.",
    );
    expect(ratioStatus(null)).toBe("");
    expect(ratioStatus(undefined)).toBe("");
    expect(ratioTooltipModel(full)).toEqual({
      monthLong: "September 2026",
      ratioLabel: "2.79",
      unemployedLabel: "1,474,900",
      jobsLabel: "528,115",
      officialRateLabel: "6.4%",
      vacancyRateLabel: "2.9%",
    });
    expect(ratioTooltipModel(missingRates)).toEqual({
      monthLong: "September 2026",
      ratioLabel: "2.79",
      unemployedLabel: "1,474,900",
      jobsLabel: "528,115",
      officialRateLabel: "n/a",
      vacancyRateLabel: "n/a",
    });
  });

  it("builds the ratio aria description", () => {
    const series: RatioPoint[] = [
      ["2022-07", 1.2, 10, 5, 5, 2],
      ["2026-09", 2.345, 20, 5, 5, 2],
    ];
    expect(ratioAriaLabel(series)).toBe(
      "Line chart of unemployed people per open job in Canada from April 2015 to September 2026. It starts near 3, peaks above 4 in 2016, falls to a low of 1.20 in July 2022, and is now 2.35. The line never goes below 1.0.",
    );
    expect(ratioAriaLabel([])).toBe(
      "Line chart of unemployed people per open job in Canada from April 2015 to January 0. It starts near 3, peaks above 4 in 2016, falls to a low of 0.00 in January 0, and is now 0.00. The line never goes below 1.0.",
    );
  });

  it("derives history end points, y-axis scale and gap labels", () => {
    const first: HistoryPoint = { date: "2025-01", r1: 1, r4: 5, r8: 7 };
    const last: HistoryPoint = {
      date: "2026-11",
      r1: 0.8750000000000001,
      r4: 6.591666666666668,
      r8: 8.883333333333333,
    };
    expect(historyEndPoint([first, last])).toBe(last);
    expect(historyEndPoint([])).toEqual({
      date: "",
      r1: 0,
      r4: 0,
      r8: 0,
    });
    expect(historyMaxY([])).toBe(0);
    expect(historyMaxY([first])).toBe(8);
    expect(historyMaxY([{ date: "2025-01", r1: 0, r4: 0, r8: 1 }])).toBe(2);
    expect(
      historyMaxY([
        first,
        { date: "2025-02", r1: 0, r4: 0, r8: 10 },
        { date: "2025-03", r1: 0, r4: 0, r8: 20 },
      ]),
    ).toBe(22);
    expect(historyMaxY([{ date: "2025-01", r1: 0, r4: 0, r8: -5 }])).toBe(0);
    expect(historyGapLabel({ r8: 8.9, r4: 6.6 })).toBe("+2.3 pts");
    expect(
      historyGapLabel({ r8: 8.883333333333333, r4: 6.591666666666668 }),
    ).toBe("+2.3 pts");
    expect(historyGapLabel({ r8: 5, r4: 5 })).toBe("+0.0 pts");
  });

  it("builds history end labels, status and tooltips", () => {
    const point: HistoryPoint = {
      date: "2026-11",
      r1: 0.8750000000000001,
      r4: 6.591666666666668,
      r8: 8.883333333333333,
    };
    expect(historyEndLabels(point)).toEqual([
      {
        key: "r8",
        short: "R8",
        color: "#df4f2b",
        value: point.r8,
        valueLabel: "8.9%",
      },
      {
        key: "r4",
        short: "R4",
        color: "#16705a",
        value: point.r4,
        valueLabel: "6.6%",
      },
      {
        key: "r1",
        short: "R1",
        color: "#b97f17",
        value: point.r1,
        valueLabel: "0.9%",
      },
    ]);
    expect(historyStatus(point)).toBe(
      "November 2026, 12-month average: R8 8.9 percent, R4 6.6 percent, R1 0.9 percent, gap 2.3 points.",
    );
    expect(historyStatus(null)).toBe("");
    expect(historyStatus(undefined)).toBe("");
    expect(
      historyStatus({ date: "2024-01", r1: 1.27, r4: 3.14, r8: 5.26 }),
    ).toBe(
      "January 2024, 12-month average: R8 5.3 percent, R4 3.1 percent, R1 1.3 percent, gap 2.1 points.",
    );
    expect(historyTooltipModel(point)).toEqual({
      monthLong: "November 2026",
      r8Label: "8.9%",
      r4Label: "6.6%",
      r1Label: "0.9%",
      gapLabel: "+2.3 pts",
    });
  });

  it("builds the history aria description and empty fallback", () => {
    const points: HistoryPoint[] = [
      { date: "2025-01", r1: 1.04, r4: 5.06, r8: 7.08 },
      {
        date: "2026-11",
        r1: 0.8750000000000001,
        r4: 6.591666666666668,
        r8: 8.883333333333333,
      },
    ];
    expect(historyAriaLabel(points)).toBe(
      "Line chart of 12-month average unemployment rates in Canada from 1998 to Nov 2026. R8 broadest is 8.9 percent, R4 official is 6.6 percent, and R1 long-term is 0.9 percent.",
    );
    expect(historyAriaLabel([])).toBe(
      "Line chart of 12-month average unemployment rates in Canada from 1998 to Jan 0. R8 broadest is 0.0 percent, R4 official is 0.0 percent, and R1 long-term is 0.0 percent.",
    );
  });
});
