import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { LabourData, RatioPoint, Series } from "../types";
import {
  buildProvinceModels,
  type ProvinceModel,
  provinceOrder,
} from "./provinces";
import { buildSiteSummary } from "./summary";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;
const summary = buildSiteSummary(data);

function ratioPoint(
  date: string,
  ratio: number,
  unemployed = 100,
  vacancies = 50,
): RatioPoint {
  return [date, ratio, unemployed, vacancies, 5, 2];
}

function provinceModel(
  geo: string,
  ratio: number,
  isCanada = false,
): ProvinceModel {
  return {
    geo,
    isCanada,
    ratio,
    ratioMonthShort: "Sep 2026",
    ratioMonthLong: "September 2026",
    compareLead: "",
    compareTail: "",
    r4: { value: 0, monthShort: "" },
    r8: { avg: 0, avgAsOfShort: "", latest: 0, latestMonthShort: "" },
    jv: { rate: 0, monthShort: "" },
    low: { value: 0, monthShort: "" },
    monthsBelow: 0,
    series: [],
  };
}

function customProvinceData(
  nationalRatio: number,
  provinces: Array<{
    geo: string;
    ratioSeries: RatioPoint[];
    r8Series?: Series;
    lfsSeries?: Series;
    jvSeries?: Series;
  }>,
): LabourData {
  const clone = structuredClone(data);
  clone.geographies = ["Canada", ...provinces.map((item) => item.geo)];
  clone.ratio.Canada = [ratioPoint("2026-09", nationalRatio)];
  const canadaRates = clone.rates.Canada;
  if (!canadaRates) throw new Error("fixture missing Canada rates");
  for (const item of provinces) {
    clone.ratio[item.geo] = item.ratioSeries;
    clone.lfs[item.geo] = {
      unemployment: [["2026-11", 100]],
      unemployment_rate: item.lfsSeries
        ? [...item.lfsSeries]
        : [["2026-11", 5.5]],
    };
    clone.rates[item.geo] = {
      ...canadaRates,
      R8: item.r8Series ? [...item.r8Series] : [["2026-11", 6.2]],
    };
    clone.jv[item.geo] = {
      vacancies: [["2026-09", 10]],
      vacancy_rate: item.jvSeries ? [...item.jvSeries] : [["2026-09", 2.5]],
    };
  }
  return clone;
}

describe("buildProvinceModels", () => {
  it("builds complete real-data models for every geography", () => {
    const models = buildProvinceModels(data, summary);
    expect(models.map((model) => model.geo)).toEqual(data.geographies);

    const canada = models.find((model) => model.geo === "Canada");
    if (!canada) throw new Error("missing Canada model");
    const { series: canadaSeries, ...canadaRest } = canada;
    expect(canadaRest).toEqual({
      geo: "Canada",
      isCanada: true,
      ratio: 2.793,
      ratioMonthShort: "Sep 2026",
      ratioMonthLong: "September 2026",
      compareLead: "National benchmark.",
      compareTail:
        "Every province sits above the 1.0 line today. Manitoba is lowest at 1.81; Newfoundland and Labrador is highest at 4.24.",
      r4: { value: 6.4, monthShort: "Nov 2026" },
      r8: {
        avg: 8.883333333333333,
        avgAsOfShort: "Nov 2026",
        latest: 8.1,
        latestMonthShort: "Nov 2026",
      },
      jv: { rate: 2.9, monthShort: "Sep 2026" },
      low: { value: 1.024, monthShort: "Jul 2022" },
      monthsBelow: 0,
    });
    expect(canadaSeries).toEqual(data.ratio.Canada);

    const expected = [
      {
        geo: "Newfoundland and Labrador",
        ratio: 4.241,
        compareLead: "1.45 above",
        r4: 9.1,
        r8Avg: 12.425,
        r8Latest: 11.9,
        jvRate: 2.8,
        low: 2.878,
        lowMonth: "Jul 2023",
        monthsBelow: 0,
      },
      {
        geo: "Prince Edward Island",
        ratio: 4.108,
        compareLead: "1.31 above",
        r4: 7.3,
        r8Avg: 10.15,
        r8Latest: 10.2,
        jvRate: 2.5,
        low: 1.264,
        lowMonth: "Aug 2022",
        monthsBelow: 0,
      },
      {
        geo: "Nova Scotia",
        ratio: 2.377,
        compareLead: "0.42 below",
        r4: 5.9,
        r8Avg: 8.925,
        r8Latest: 8.2,
        jvRate: 3.2,
        low: 1.361,
        lowMonth: "Nov 2022",
        monthsBelow: 0,
      },
      {
        geo: "New Brunswick",
        ratio: 3.345,
        compareLead: "0.55 above",
        r4: 6.7,
        r8Avg: 9.433333333333334,
        r8Latest: 8,
        jvRate: 2.8,
        low: 1.756,
        lowMonth: "Aug 2022",
        monthsBelow: 0,
      },
      {
        geo: "Quebec",
        ratio: 2.375,
        compareLead: "0.42 below",
        r4: 5.3,
        r8Avg: 7,
        r8Latest: 6.1,
        jvRate: 3,
        low: 0.754,
        lowMonth: "Jul 2022",
        monthsBelow: 16,
      },
      {
        geo: "Ontario",
        ratio: 3.513,
        compareLead: "0.72 above",
        r4: 7.2,
        r8Avg: 9.908333333333333,
        r8Latest: 9.2,
        jvRate: 2.6,
        low: 1.127,
        lowMonth: "Jul 2022",
        monthsBelow: 0,
      },
      {
        geo: "Manitoba",
        ratio: 1.809,
        compareLead: "0.98 below",
        r4: 4.6,
        r8Avg: 7.316666666666666,
        r8Latest: 6,
        jvRate: 3.4,
        low: 0.863,
        lowMonth: "Jul 2022",
        monthsBelow: 1,
      },
      {
        geo: "Saskatchewan",
        ratio: 2.203,
        compareLead: "0.59 below",
        r4: 5.9,
        r8Avg: 8.083333333333334,
        r8Latest: 7.9,
        jvRate: 3,
        low: 0.965,
        lowMonth: "Jun 2022",
        monthsBelow: 2,
      },
      {
        geo: "Alberta",
        ratio: 2.466,
        compareLead: "0.33 below",
        r4: 6.9,
        r8Avg: 9.091666666666667,
        r8Latest: 8.5,
        jvRate: 3.3,
        low: 1.138,
        lowMonth: "Jul 2022",
        monthsBelow: 0,
      },
      {
        geo: "British Columbia",
        ratio: 2.477,
        compareLead: "0.32 below",
        r4: 5.9,
        r8Avg: 8.850000000000001,
        r8Latest: 7.8,
        jvRate: 3.2,
        low: 0.815,
        lowMonth: "Jun 2022",
        monthsBelow: 13,
      },
    ];

    for (const row of expected) {
      const model = models.find((item) => item.geo === row.geo);
      if (!model) throw new Error(`missing ${row.geo}`);
      expect(model.isCanada).toBe(false);
      expect(model.ratio).toBe(row.ratio);
      expect(model.ratioMonthShort).toBe("Sep 2026");
      expect(model.ratioMonthLong).toBe("September 2026");
      expect(model.compareLead).toBe(row.compareLead);
      expect(model.compareTail).toBe("the national ratio of 2.79.");
      expect(model.r4).toEqual({ value: row.r4, monthShort: "Nov 2026" });
      expect(model.r8.avg).toBeCloseTo(row.r8Avg, 10);
      expect(model.r8.avgAsOfShort).toBe("Nov 2026");
      expect(model.r8.latest).toBe(row.r8Latest);
      expect(model.r8.latestMonthShort).toBe("Nov 2026");
      expect(model.jv).toEqual({ rate: row.jvRate, monthShort: "Sep 2026" });
      expect(model.low).toEqual({
        value: row.low,
        monthShort: row.lowMonth,
      });
      expect(model.monthsBelow).toBe(row.monthsBelow);
      expect(model.series).toEqual(data.ratio[row.geo]);
    }
  });

  it("chooses the first tied low point, excludes ratio 1.0 from months below, and maps distinct months", () => {
    const custom = customProvinceData(2.79, [
      {
        geo: "Ontario",
        ratioSeries: [
          ratioPoint("2024-01", 0.8),
          ratioPoint("2024-02", 0.8),
          ratioPoint("2024-03", 1.0),
          ratioPoint("2026-09", 2.79),
        ],
        r8Series: Array.from({ length: 13 }, (_, index) => [
          index < 12 ? `2025-${String(index + 1).padStart(2, "0")}` : "2026-01",
          index + 1,
        ]),
        lfsSeries: [
          ["2024-12", 4.2],
          ["2026-02", 6.7],
        ],
        jvSeries: [
          ["2025-11", 1.1],
          ["2026-03", 3.9],
        ],
      },
    ]);
    const models = buildProvinceModels(custom, summary);
    const ontario = models.find((model) => model.geo === "Ontario");
    if (!ontario) throw new Error("missing Ontario model");
    expect(ontario.low).toEqual({ value: 0.8, monthShort: "Jan 2024" });
    expect(ontario.monthsBelow).toBe(2);
    expect(ontario.compareLead).toBe("level with");
    expect(ontario.compareTail).toBe("the national ratio of 2.79.");
    expect(ontario.r4).toEqual({ value: 6.7, monthShort: "Feb 2026" });
    expect(ontario.r8.avg).toBe(7.5);
    expect(ontario.r8.avgAsOfShort).toBe("Jan 2026");
    expect(ontario.r8.latest).toBe(13);
    expect(ontario.r8.latestMonthShort).toBe("Jan 2026");
    expect(ontario.jv).toEqual({ rate: 3.9, monthShort: "Mar 2026" });
  });

  it.each([
    [0.001, 0.006, "0.01 above", 0.005, "0.005"],
    [0.006, 0.001, "0.01 below", 0.005, "0.001"],
    [0.001, 0.005, "level with", 0.004, "0.005"],
    [0.006, 0.002, "level with", 0.004, "0.002"],
  ])(
    "compares a national ratio of %d with a province ratio of %d",
    (nationalRatio, provinceRatio, lead, _delta, _latest) => {
      const custom = customProvinceData(nationalRatio, [
        {
          geo: "Ontario",
          ratioSeries: [ratioPoint("2026-09", provinceRatio)],
        },
      ]);
      const ontario = buildProvinceModels(custom, summary).find(
        (model) => model.geo === "Ontario",
      );
      if (!ontario) throw new Error("missing Ontario model");
      expect(ontario.compareLead).toBe(lead);
      expect(ontario.compareTail).toBe(
        `the national ratio of ${nationalRatio.toFixed(2)}.`,
      );
    },
  );

  it.each([
    [
      "missing Canada ratio",
      (d: LabourData) => {
        delete (d.ratio as Record<string, unknown>).Canada;
      },
      "Missing Canada ratio series",
    ],
    [
      "empty Canada ratio",
      (d: LabourData) => {
        d.ratio.Canada = [];
      },
      "Missing Canada ratio series",
    ],
    [
      "missing province ratio",
      (d: LabourData) => {
        delete (d.ratio as Record<string, unknown>).Ontario;
      },
      "Missing ratio Ontario",
    ],
    [
      "empty province ratio",
      (d: LabourData) => {
        d.ratio.Ontario = [];
      },
      "Missing ratio Ontario",
    ],
    [
      "missing LFS entry",
      (d: LabourData) => {
        delete (d.lfs as Record<string, unknown>).Ontario;
      },
      "Missing unemployment Ontario",
    ],
    [
      "missing LFS rate",
      (d: LabourData) => {
        const lfs = d.lfs.Ontario;
        if (lfs) delete (lfs as Record<string, unknown>).unemployment_rate;
      },
      "Missing unemployment Ontario",
    ],
    [
      "missing rates entry",
      (d: LabourData) => {
        delete (d.rates as Record<string, unknown>).Ontario;
      },
      "Missing R8 Ontario",
    ],
    [
      "missing R8 series",
      (d: LabourData) => {
        const rates = d.rates.Ontario;
        if (rates) delete (rates as Record<string, unknown>).R8;
      },
      "Missing R8 Ontario",
    ],
    [
      "missing JV entry",
      (d: LabourData) => {
        delete (d.jv as Record<string, unknown>).Ontario;
      },
      "Missing vacancy rate Ontario",
    ],
    [
      "missing JV vacancy rate",
      (d: LabourData) => {
        const jv = d.jv.Ontario;
        if (jv) delete (jv as Record<string, unknown>).vacancy_rate;
      },
      "Missing vacancy rate Ontario",
    ],
  ])("throws for %s", (_label, mutate, message) => {
    const clone = structuredClone(data);
    clone.geographies = ["Canada", "Ontario"];
    mutate(clone);
    expect(() => buildProvinceModels(clone, summary)).toThrow(message);
  });
});

describe("provinceOrder", () => {
  it("puts Canada first and sorts provinces by ascending ratio without mutating input", () => {
    const input = [
      provinceModel("B", 3),
      provinceModel("Canada", 9, true),
      provinceModel("A", 1),
      provinceModel("C", 2),
    ];
    const ordered = provinceOrder(input);
    expect(ordered.map((model) => model.geo)).toEqual([
      "Canada",
      "A",
      "C",
      "B",
    ]);
    expect(input.map((model) => model.geo)).toEqual(["B", "Canada", "A", "C"]);
  });

  it("returns sorted provinces when Canada is absent", () => {
    const input = [
      provinceModel("B", 3),
      provinceModel("A", 1),
      provinceModel("C", 2),
    ];
    expect(provinceOrder(input).map((model) => model.geo)).toEqual([
      "A",
      "C",
      "B",
    ]);
    expect(provinceOrder([])).toEqual([]);
  });
});
