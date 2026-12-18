import { describe, expect, it } from "vitest";
import {
  decideWrite,
  deepEqualJson,
  formatGeneratedAt,
  sameDatasetContent,
  withoutGeneratedAt,
} from "./compare";

describe("withoutGeneratedAt", () => {
  it("removes only meta.generated_at", () => {
    const input = {
      meta: { generated_at: "old", latest: { a: "2026-11" } },
      other: 1,
    };
    expect(withoutGeneratedAt(input)).toEqual({
      meta: { latest: { a: "2026-11" } },
      other: 1,
    });
    expect("generated_at" in (input.meta as Record<string, unknown>)).toBe(
      true,
    );
    expect(withoutGeneratedAt("scalar")).toBe("scalar");
    expect(withoutGeneratedAt({ meta: "not-object" })).toEqual({
      meta: "not-object",
    });
    expect(withoutGeneratedAt({ meta: { generated_at: "x" } })).toEqual({
      meta: {},
    });
  });
});

describe("deepEqualJson", () => {
  it("compares primitives, arrays, and objects", () => {
    expect(deepEqualJson(1, 1)).toBe(true);
    expect(deepEqualJson(1, 2)).toBe(false);
    expect(deepEqualJson(1, "1")).toBe(false);
    expect(deepEqualJson(null, null)).toBe(true);
    expect(deepEqualJson([1, 2], [1, 2])).toBe(true);
    expect(deepEqualJson([1, 2], [1, 2, 3])).toBe(false);
    expect(deepEqualJson([1, 2], [2, 1])).toBe(false);
    expect(deepEqualJson([1], { 0: 1 })).toBe(false);
    expect(deepEqualJson({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(deepEqualJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(deepEqualJson({ a: 1 }, { b: 1 })).toBe(false);
    expect(deepEqualJson({ a: { b: [1] } }, { a: { b: [1] } })).toBe(true);
    expect(deepEqualJson({ a: { b: [1] } }, { a: { b: [2] } })).toBe(false);
  });
});

describe("sameDatasetContent", () => {
  it("ignores meta.generated_at only", () => {
    expect(
      sameDatasetContent(
        { meta: { generated_at: "old", latest: "2026-11" }, value: 1 },
        { meta: { generated_at: "new", latest: "2026-11" }, value: 1 },
      ),
    ).toBe(true);
    expect(
      sameDatasetContent(
        { meta: { generated_at: "old", latest: "2026-10" }, value: 1 },
        { meta: { generated_at: "new", latest: "2026-11" }, value: 1 },
      ),
    ).toBe(false);
  });
});

describe("decideWrite", () => {
  it("writes when there is no valid previous content", () => {
    const next = { meta: { generated_at: "new" }, value: 1 };
    expect(decideWrite(null, next)).toEqual({
      write: true,
      text: JSON.stringify(next),
      unchanged: false,
    });
    expect(decideWrite("{not json", next)).toEqual({
      write: true,
      text: JSON.stringify(next),
      unchanged: false,
    });
  });

  it("preserves the existing text when only generated_at differs", () => {
    const previousText = '{"meta":{"generated_at":"old"},"value":1.0}';
    const next = { meta: { generated_at: "new" }, value: 1 };
    expect(decideWrite(previousText, next)).toEqual({
      write: false,
      text: previousText,
      unchanged: true,
    });
  });

  it("writes the new data when content changed", () => {
    const previousText = '{"meta":{"generated_at":"old"},"value":1}';
    const next = { meta: { generated_at: "new" }, value: 2 };
    expect(decideWrite(previousText, next)).toEqual({
      write: true,
      text: JSON.stringify(next),
      unchanged: false,
    });
  });
});

describe("formatGeneratedAt", () => {
  it("formats UTC with +00:00 and no microseconds", () => {
    expect(formatGeneratedAt(new Date("2026-12-18T20:10:36.789Z"))).toBe(
      "2026-12-18T20:10:36+00:00",
    );
  });
});
