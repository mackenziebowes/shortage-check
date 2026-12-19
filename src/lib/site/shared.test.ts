import { describe, expect, it } from "vitest";
import { lastOf, requireValue } from "./shared";

describe("site model helpers", () => {
  it.each([
    ["zero", 0],
    ["empty string", ""],
    ["false", false],
    ["empty array", []],
  ])("requireValue keeps a valid %s value", (_label, value) => {
    expect(requireValue(value, "value")).toBe(value);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
  ])("requireValue throws for %s", (_label, value) => {
    expect(() => requireValue(value, "Canada ratio series")).toThrow(
      "Missing Canada ratio series",
    );
  });

  it("lastOf returns the final item and rejects missing or empty arrays", () => {
    expect(lastOf([1, 2, 3], "items")).toBe(3);
    expect(lastOf(["only"], "items")).toBe("only");
    expect(() => lastOf(undefined, "items")).toThrow("Missing items");
    expect(() => lastOf([], "items")).toThrow("Missing items");
  });
});
