import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { LabourData } from "../types";
import { buildHistoryModel } from "./history";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;

describe("site history model", () => {
  it("builds aligned 12-month history points and yearly rows", () => {
    const model = buildHistoryModel(data);
    expect(model.points).toHaveLength(347);
    expect(model.points[0]?.date).toBe("1998-01");
    expect(model.points[0]?.r8).toBeCloseTo(13.100000000000001, 10);
    expect(model.points[0]?.r4).toBeCloseTo(9.05, 10);
    expect(model.points[0]?.r1).toBeCloseTo(1.4083333333333334, 10);
    expect(model.points.at(-1)?.date).toBe("2026-11");
    expect(model.points.at(-1)?.r8).toBeCloseTo(8.883333333333333, 10);
    expect(model.rows).toHaveLength(29);
    expect(model.rows[0]?.label).toBe("1998");
    expect(model.rows[0]?.r8).toBeCloseTo(12.502777777777778, 10);
    expect(model.rows[0]?.gap).toBeCloseTo(3.884722222222223, 10);
    expect(model.rows.at(-1)?.label).toBe("2026 YTD");
    expect(model.rows.at(-1)?.r4).toBeCloseTo(6.715151515151516, 10);
  });

  it("throws when Canada rates are missing", () => {
    const clone = structuredClone(data);
    delete (clone.rates as Record<string, unknown>).Canada;
    expect(() => buildHistoryModel(clone)).toThrow(
      "Missing Canada rates series",
    );
  });
});
