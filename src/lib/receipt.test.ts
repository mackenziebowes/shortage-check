import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { copyText } from "@/components/ui/CopyReceiptButton/clipboard";
import { buildReceiptText, validateReceipt } from "./receipt";
import { buildSiteSummary } from "./site";
import type { LabourData } from "./types";

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), "public", "data", "labour.json"), "utf8"),
) as LabourData;
const summary = buildSiteSummary(data);
const receipt = buildReceiptText(summary);

describe("receipt", () => {
  it("includes the headline numbers, basis and sources", () => {
    expect(receipt).toBe(
      [
        "Canada’s labour market, in three numbers:",
        "• 2.79 unemployed people per open job (September 2026, seasonally adjusted; 1,474,900 unemployed, 528,115 open jobs).",
        "• Official unemployment (R4): 6.4% (Nov 2026, seasonally adjusted).",
        "• Broadest measure (R8): 8.9% (unadjusted 12-month average to Nov 2026; latest month 8.1%).",
        "• R4 12-month average: 6.6% (unadjusted). A real aggregate shortage would put the ratio below 1.0; it has never happened nationally since April 2015.",
        "Source: Statistics Canada tables 14-10-0077-01, 14-10-0287-01 and 14-10-0432-01.",
      ].join("\n"),
    );
    expect(receipt).not.toContain("R9");
  });

  it("validates that a receipt has usable values", () => {
    expect(validateReceipt(summary)).toEqual([]);
    const broken = {
      ...summary,
      ratio: { ...summary.ratio, monthLong: "", people: 0, jobs: 0 },
      lfs: { ...summary.lfs, rate: 0 },
      rates: { ...summary.rates, r8Avg: 0 },
    };
    expect(validateReceipt(broken)).toEqual([
      "ratio month missing",
      "unemployed count missing",
      "vacancy count missing",
      "official rate missing",
      "broad rate missing",
    ]);
  });

  it("writes to the clipboard through the async API", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    });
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
