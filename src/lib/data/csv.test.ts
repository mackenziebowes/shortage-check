import { describe, expect, it } from "vitest";
import {
  dictRowsFromAsyncLines,
  dictRowsFromLines,
  fieldsToRow,
  hasOddQuoteCount,
  parseCsv,
  parseCsvLine,
  parseCsvRows,
  parseTable,
} from "./csv";

describe("parseCsvLine", () => {
  it("parses simple, quoted, escaped and empty fields", () => {
    expect(parseCsvLine("a,b,c")).toEqual(["a", "b", "c"]);
    expect(parseCsvLine('"a,b","c""d",')).toEqual(["a,b", 'c"d', ""]);
    expect(parseCsvLine('a,"",c')).toEqual(["a", "", "c"]);
    expect(parseCsvLine("a\tb\tc", "\t")).toEqual(["a", "b", "c"]);
    expect(parseCsvLine("")).toEqual([""]);
    expect(parseCsvLine("a,,c")).toEqual(["a", "", "c"]);
  });

  it("handles mingled unquoted and quoted text", () => {
    expect(parseCsvLine('a"b,c')).toEqual(['a"b', "c"]);
    expect(parseCsvLine('"a"b,c')).toEqual(["ab", "c"]);
  });
});

describe("parseCsv", () => {
  it("parses quoted newlines, CRLF, and strips BOM when asked", () => {
    const text = '\uFEFFa,b\r\n"line1\nline2",2\r\n3,4\r\n';
    expect(parseCsv(text, { stripBom: true })).toEqual([
      ["a", "b"],
      ["line1\nline2", "2"],
      ["3", "4"],
    ]);
    expect(parseCsv(text)[0]?.[0]).toBe("\uFEFFa");
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("handles CR-only line endings and escaped quotes", () => {
    expect(parseCsv('a,b\r"x""y",2')).toEqual([
      ["a", "b"],
      ['x"y', "2"],
    ]);
  });
});

describe("dict row helpers", () => {
  it("maps fields to header keys and fills missing fields", () => {
    expect(fieldsToRow(["a", "b"], ["1"])).toEqual({ a: "1", b: "" });
    expect(parseCsvRows("a,b\n1,2\n\n3,4")).toEqual([
      { a: "1", b: "2" },
      { a: "3", b: "4" },
    ]);
    expect(parseCsvRows("")).toEqual([]);
    expect(parseTable("a,b\n1,2")).toEqual({
      headers: ["a", "b"],
      rows: [{ a: "1", b: "2" }],
    });
    expect(parseCsvRows("a\n")).toEqual([]);
  });

  it("detects odd quote counts", () => {
    expect(hasOddQuoteCount('"a",b')).toBe(false);
    expect(hasOddQuoteCount('"a')).toBe(true);
    expect(hasOddQuoteCount('"a""b"')).toBe(false);
    expect(hasOddQuoteCount("no quotes")).toBe(false);
  });

  it("streams dict rows and joins multiline quoted records", () => {
    const rows = [
      ...dictRowsFromLines(
        ["\uFEFFa,b", '"line1', 'line2",2\r', "3,4", ""],
        ",",
      ),
    ];
    expect(rows).toEqual([
      { a: "line1\nline2", b: "2" },
      { a: "3", b: "4" },
    ]);
    expect([...dictRowsFromLines(["a\tb", "1\t2"], "\t")]).toEqual([
      { a: "1", b: "2" },
    ]);
  });

  it("handles an unterminated quoted record at end of stream", () => {
    expect([...dictRowsFromLines(["a,b", '"unterminated'])]).toEqual([
      { a: "unterminated", b: "" },
    ]);
  });

  it("streams async lines the same way", async () => {
    async function* lines() {
      yield "a,b";
      yield '"x';
      yield 'y",2';
      yield "3,4";
    }
    const rows = [];
    for await (const row of dictRowsFromAsyncLines(lines())) {
      rows.push(row);
    }
    expect(rows).toEqual([
      { a: "x\ny", b: "2" },
      { a: "3", b: "4" },
    ]);
  });
});
