import { formatInt } from "./format";
import type { SiteSummary } from "./site";

export function buildReceiptText(summary: SiteSummary): string {
  const { ratio, lfs, rates } = summary;
  return [
    "Canada’s labour market, in three numbers:",
    `• ${ratio.exact} unemployed people per open job (${ratio.monthLong}, seasonally adjusted; ${formatInt(ratio.people)} unemployed, ${formatInt(ratio.jobs)} open jobs).`,
    `• Official unemployment (R4): ${lfs.rate.toFixed(1)}% (${lfs.monthShort}, seasonally adjusted).`,
    `• Broadest measure (R8): ${rates.r8Avg.toFixed(1)}% (unadjusted 12-month average to ${rates.monthShort}; latest month ${rates.r8Latest.toFixed(1)}%).`,
    `• R4 12-month average: ${rates.r4Avg.toFixed(1)}% (unadjusted). A real aggregate shortage would put the ratio below 1.0; it has never happened nationally since April 2015.`,
    "Source: Statistics Canada tables 14-10-0077-01, 14-10-0287-01 and 14-10-0432-01.",
  ].join("\n");
}

export function validateReceipt(summary: SiteSummary): string[] {
  const errors: string[] = [];
  if (!summary.ratio.monthLong) errors.push("ratio month missing");
  if (summary.ratio.people <= 0) errors.push("unemployed count missing");
  if (summary.ratio.jobs <= 0) errors.push("vacancy count missing");
  if (summary.lfs.rate <= 0) errors.push("official rate missing");
  if (summary.rates.r8Avg <= 0) errors.push("broad rate missing");
  return errors;
}
