import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { LabourData } from "../types";
import { buildScoreSparks } from "./sparks";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;

describe("site score sparks", () => {
  it("builds 60-point trailing spark series from Canada data", () => {
    const sparks = buildScoreSparks(data);
    expect(Object.keys(sparks)).toEqual(["r4", "r8", "r1", "jobs"]);
    for (const series of Object.values(sparks)) {
      expect(series).toHaveLength(60);
    }
    expect(sparks.r4[0]?.[0]).toBe("2021-12");
    expect(sparks.r4[0]?.[1]).toBeCloseTo(7.533333333333334, 10);
    expect(sparks.r4[59]?.[0]).toBe("2026-11");
    expect(sparks.r4[59]?.[1]).toBeCloseTo(6.591666666666668, 10);
    expect(sparks.r8[0]?.[1]).toBeCloseTo(10.258333333333335, 10);
    expect(sparks.r8[59]?.[1]).toBeCloseTo(8.883333333333333, 10);
    expect(sparks.r1[0]?.[1]).toBeCloseTo(1.1583333333333334, 10);
    expect(sparks.r1[59]?.[1]).toBeCloseTo(0.8750000000000001, 10);
    expect(sparks.jobs[0]).toEqual(["2021-10", 931260]);
    expect(sparks.jobs[59]).toEqual(["2026-09", 528115]);
  });

  it.each([
    [
      "Canada rates",
      (d: LabourData) => {
        delete (d.rates as Record<string, unknown>).Canada;
      },
      "Missing Canada rates series",
    ],
    [
      "R4",
      (d: LabourData) => {
        const canada = d.rates.Canada;
        if (canada) delete (canada as Record<string, unknown>).R4;
      },
      "Missing Canada R4",
    ],
    [
      "R8",
      (d: LabourData) => {
        const canada = d.rates.Canada;
        if (canada) delete (canada as Record<string, unknown>).R8;
      },
      "Missing Canada R8",
    ],
    [
      "R1",
      (d: LabourData) => {
        const canada = d.rates.Canada;
        if (canada) delete (canada as Record<string, unknown>).R1;
      },
      "Missing Canada R1",
    ],
    [
      "Canada jv",
      (d: LabourData) => {
        delete (d.jv as Record<string, unknown>).Canada;
      },
      "Missing Canada vacancies",
    ],
    [
      "Canada vacancy series",
      (d: LabourData) => {
        const canada = d.jv.Canada;
        if (canada) delete (canada as Record<string, unknown>).vacancies;
      },
      "Missing Canada vacancies",
    ],
  ])("reports a missing %s series", (_label, mutate, message) => {
    const clone = structuredClone(data);
    mutate(clone);
    expect(() => buildScoreSparks(clone)).toThrow(message);
  });
});
