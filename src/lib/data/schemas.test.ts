import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LabourDatasetSchema,
  MonthSchema,
  type PumfGroup,
  PumfGroupSchema,
  PumfSchema,
  type QuestionsData,
  QuestionsDatasetSchema,
  RatioPointSchema,
  SeriesPointSchema,
  type WhyR5Moves,
} from "./schemas";

function readJson(filename: string): unknown {
  const path = resolve(process.cwd(), "public", "data", filename);
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

const labourRaw = readJson("labour.json");
const questionsRaw = readJson("questions.json");
const labour = LabourDatasetSchema.parse(labourRaw);
const questions = QuestionsDatasetSchema.parse(questionsRaw);

function clone<T>(value: T): T {
  return structuredClone(value);
}

function setField(target: unknown, key: string, value: unknown): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("Expected an object");
  }
  (target as Record<string, unknown>)[key] = value;
}

function deleteField(target: unknown, key: string): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("Expected an object");
  }
  delete (target as Record<string, unknown>)[key];
}

function pumfGroup(data: QuestionsData): PumfGroup {
  const group = data.pumf_r5?.scopes["25_54"].groups.landed_le_10;
  if (!group) {
    throw new Error("Expected a PUMF group");
  }
  return group;
}

function whyMoves(data: QuestionsData): WhyR5Moves {
  const why = data.why_r5_moves;
  if (!why) {
    throw new Error("Expected why_r5_moves");
  }
  return why;
}

describe("schemas", () => {
  it("parse the committed datasets without changing them", () => {
    expect(labour).toEqual(labourRaw);
    expect(questions).toEqual(questionsRaw);
    expect(PumfSchema.parse(questions.pumf_r5)).toEqual(questions.pumf_r5);
    expect(PumfGroupSchema.parse(pumfGroup(questions))).toEqual(
      pumfGroup(questions),
    );
  });

  it("retains PUMF, explainer, and source fields", () => {
    const pumf = questions.pumf_r5;
    const group = pumfGroup(questions);
    expect(group.gap_r4_vs_non_immigrant).toBeTypeOf("number");
    expect(group.gap_r5_vs_non_immigrant).toBeTypeOf("number");
    expect(group.label).toBe("Landed ≤10 years");
    expect(pumf?.source).toMatchObject({
      doi: "doi:10.5683/SP4/FMPFXN",
      publication_date: "2026-12-10",
      version: 1,
      filename: "LFS_November_2026.tab",
    });
    expect(pumf?.source.md5).toBeTypeOf("string");
    expect(whyMoves(questions).published_month).toBe("2026-11");
    const statcanSource = questions.meta.sources.find(
      (source) => source.key === "rates",
    );
    expect(statcanSource && "use" in statcanSource).toBe(true);
  });

  it("accepts null PUMF sections when all PUMF data is absent", () => {
    const data = clone(questions);
    data.pumf_r5 = null;
    data.why_r5_moves = null;
    data.meta.latest.pumf = null;
    data.meta.sources = data.meta.sources.filter(
      (source) => source.key !== "pumf",
    );
    expect(QuestionsDatasetSchema.parse(data)).toEqual(data);
  });

  it("requires pumf_r5 and why_r5_moves to be null together", () => {
    const withoutPumf = clone(questions);
    withoutPumf.pumf_r5 = null;
    expect(QuestionsDatasetSchema.safeParse(withoutPumf).success).toBe(false);

    const withoutWhy = clone(questions);
    withoutWhy.why_r5_moves = null;
    expect(QuestionsDatasetSchema.safeParse(withoutWhy).success).toBe(false);
  });

  it("rejects invalid months, points, and URLs", () => {
    expect(MonthSchema.safeParse("2026-11").success).toBe(true);
    expect(MonthSchema.safeParse("2026-13").success).toBe(false);
    expect(MonthSchema.safeParse("2026-1").success).toBe(false);
    expect(SeriesPointSchema.safeParse(["2026-11", "6"]).success).toBe(false);
    expect(SeriesPointSchema.safeParse(["2026-11"]).success).toBe(false);
    expect(RatioPointSchema.safeParse(["2026-11", 2, 1, 1]).success).toBe(
      false,
    );

    const badMonth = clone(labour);
    setField(badMonth.meta.latest, "rates", "2026-13");
    expect(LabourDatasetSchema.safeParse(badMonth).success).toBe(false);

    const badSource = clone(labour);
    setField(badSource.meta.sources[0], "url", "not-a-url");
    expect(LabourDatasetSchema.safeParse(badSource).success).toBe(false);

    const badRatePoint = clone(labour);
    setField(badRatePoint.rates.Canada, "R4", [["2026-11", "6"]]);
    expect(LabourDatasetSchema.safeParse(badRatePoint).success).toBe(false);
  });

  it("rejects missing or mistyped previously uncovered fields", () => {
    const cases: Array<[string, (data: QuestionsData) => void]> = [
      [
        "missing group gap",
        (data) => deleteField(pumfGroup(data), "gap_r4_vs_non_immigrant"),
      ],
      ["missing group label", (data) => deleteField(pumfGroup(data), "label")],
      [
        "mistyped group gap",
        (data) => setField(pumfGroup(data), "gap_r5_vs_non_immigrant", "2"),
      ],
      [
        "missing PUMF source field",
        (data) => deleteField(data.pumf_r5?.source, "md5"),
      ],
      [
        "missing why published_month",
        (data) => deleteField(data.why_r5_moves, "published_month"),
      ],
      [
        "missing source use",
        (data) => deleteField(data.meta.sources[0], "use"),
      ],
      [
        "unknown extra key",
        (data) => setField(data.pumf_r5, "unexpected", true),
      ],
      [
        "unknown PUMF group key",
        (data) => {
          const pumf = data.pumf_r5;
          if (!pumf) throw new Error("Expected PUMF data");
          setField(pumf.scopes["25_54"].groups, "extra_group", pumfGroup(data));
        },
      ],
      [
        "extra group key on duration rates",
        (data) => {
          const group = data.immigrant_landing.groups[0];
          if (!group) throw new Error("Expected an immigrant group");
          setField(group, "rates", {
            ...group.rates,
            "15_plus": group.rates["25_54"],
          });
        },
      ],
    ];
    for (const [name, mutate] of cases) {
      const data = clone(questions);
      mutate(data);
      expect(QuestionsDatasetSchema.safeParse(data).success, name).toBe(false);
    }
  });
});
