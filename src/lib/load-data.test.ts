import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLabourData, loadQuestionsData } from "./load-data";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    readFileSync: vi.fn(actual.readFileSync.bind(actual)),
  };
});

afterEach(() => {
  vi.mocked(readFileSync).mockClear();
});

describe("load-data", () => {
  it("loads and validates the committed datasets", () => {
    const labour = loadLabourData();
    expect(labour.rates.Canada?.R4.length).toBeGreaterThan(0);
    expect(labour.sectors.total.industry).toBe("Total, all industries");

    const questions = loadQuestionsData();
    expect(questions.pumf_r5?.source.doi).toContain("10.5683");
    expect(questions.meta.latest.pumf).toBe(questions.pumf_r5?.month);
  });

  it("reports invalid JSON with the data file name", () => {
    vi.mocked(readFileSync).mockReturnValueOnce("{not json");
    expect(() => loadLabourData()).toThrow(
      "Invalid JSON in public/data/labour.json",
    );
  });

  it("reports schema failures with the file name and issue paths", () => {
    vi.mocked(readFileSync).mockReturnValueOnce("{}");
    expect(() => loadLabourData()).toThrow(
      /Invalid public\/data\/labour\.json: meta:/,
    );

    vi.mocked(readFileSync).mockReturnValueOnce("{}");
    expect(() => loadQuestionsData()).toThrow(
      /Invalid public\/data\/questions\.json: meta:/,
    );
  });
});
