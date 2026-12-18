import { describe, expect, it } from "vitest";
import {
  formatNoteNumber,
  formatPythonFloat,
  formatWithCommas,
} from "./format";

describe("formatPythonFloat", () => {
  it("keeps .0 for integer-valued floats", () => {
    expect(formatPythonFloat(6)).toBe("6.0");
    expect(formatPythonFloat(64)).toBe("64.0");
    expect(formatPythonFloat(0)).toBe("0.0");
  });

  it("prints non-integers normally", () => {
    expect(formatPythonFloat(6.1)).toBe("6.1");
    expect(formatPythonFloat(5.974)).toBe("5.974");
  });
});

describe("formatNoteNumber", () => {
  it("prints Python None for missing values and floats otherwise", () => {
    expect(formatNoteNumber(6)).toBe("6.0");
    expect(formatNoteNumber(6.25)).toBe("6.25");
    expect(formatNoteNumber(null)).toBe("None");
    expect(formatNoteNumber(undefined)).toBe("None");
  });
});

describe("formatWithCommas", () => {
  it("adds thousands separators", () => {
    expect(formatWithCommas(0)).toBe("0");
    expect(formatWithCommas(123)).toBe("123");
    expect(formatWithCommas(1057)).toBe("1,057");
    expect(formatWithCommas(1234567)).toBe("1,234,567");
    expect(formatWithCommas(1234.9)).toBe("1,234");
  });
});
