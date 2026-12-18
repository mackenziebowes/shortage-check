import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildReceiptText, copyText, validateReceipt } from "./receipt";
import { buildSiteSummary } from "./site";
import type { LabourData } from "./types";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;
const summary = buildSiteSummary(data);
const receipt = buildReceiptText(summary);

describe("receipt", () => {
  it("includes the headline numbers, basis and sources", () => {
    expect(receipt).toContain("2.79 unemployed people per open job");
    expect(receipt).toContain("September 2026");
    expect(receipt).toContain("1,474,900 unemployed");
    expect(receipt).toContain("Official unemployment (R4): 6.4%");
    expect(receipt).toContain("Broadest measure (R8): 8.9%");
    expect(receipt).toContain("latest month 8.1%");
    expect(receipt).toContain("R4 12-month average: 6.6%");
    expect(receipt).toContain("Statistics Canada tables 14-10-0077-01, 14-10-0287-01 and 14-10-0432-01");
    expect(receipt).not.toContain("R9");
  });

  it("validates that a receipt has usable values", () => {
    expect(validateReceipt(summary)).toEqual([]);
    const broken = {
      ...summary,
      ratio: { ...summary.ratio, monthLong: "", people: 0 },
      lfs: { ...summary.lfs, rate: 0 },
      rates: { ...summary.rates, r8Avg: 0 },
    };
    expect(validateReceipt(broken)).toEqual([
      "ratio month missing",
      "unemployed count missing",
      "official rate missing",
      "broad rate missing",
    ]);
  });

  it("writes to the clipboard through the async API", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    await expect(copyText("hello")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
  });

  it("returns false when the clipboard write rejects", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    await expect(copyText("hello")).resolves.toBe(false);
  });
});
