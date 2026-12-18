import { signedPoints } from "./format";
import type { RateCode, RateMode, Series } from "./types";
import { RATE_CODES } from "./types";

export type RateFamily = "duration" | "international" | "official" | "broader";

export interface RateMeta {
  family: RateFamily;
  familyLabel: string;
  short: string;
  sub: string;
  name: string;
  color: string;
  desc: string;
  chips: string[];
}

export const RATE_META: Record<RateCode, RateMeta> = {
  R1: {
    family: "duration",
    familyLabel: "Duration cut · long-term",
    short: "Long-term unemployed",
    sub: "1 year or more",
    name: "Long-term unemployed",
    color: "#b97f17",
    desc: "The share of the labour force that has been out of work for one year or more. It measures how long joblessness lasts, not how many people are jobless overall.",
    chips: [
      "1 year+ without work",
      "Actively looking",
      "Share of the labour force",
    ],
  },
  R2: {
    family: "duration",
    familyLabel: "Duration cut · medium-term",
    short: "Longer-term unemployed",
    sub: "3 months or more",
    name: "Unemployed 3 months or more",
    color: "#b97f17",
    desc: "The share of the labour force that has been out of work for three months or more. It tracks the official rate more closely through the economic cycle than R1 does.",
    chips: [
      "3+ months without work",
      "Actively looking",
      "Share of the labour force",
    ],
  },
  R3: {
    family: "international",
    familyLabel: "U.S. comparison",
    short: "US-comparable rate",
    sub: "adjusted to American definitions",
    name: "Comparable to the U.S. rate",
    color: "#3f6079",
    desc: "Canada’s official rate adjusted to U.S. measurement rules, so the two countries can be compared. It is usually lower than R4 because of how the U.S. counts unemployment — not because Canada is doing better.",
    chips: [
      "U.S.-style definitions",
      "Adjusted Canadian rate",
      "Comparison only",
    ],
  },
  R4: {
    family: "official",
    familyLabel: "Official benchmark",
    short: "Official rate",
    sub: "the headline number",
    name: "The official rate",
    color: "#16705a",
    desc: "The headline unemployment rate: people who had no work, were actively looking for a job, and were available to start. It is the number governments and headlines usually quote.",
    chips: [
      "No work",
      "Actively looking",
      "Available to start",
      "Share of the labour force",
    ],
  },
  R5: {
    family: "broader",
    familyLabel: "Broader measure",
    short: "Official + discouraged",
    sub: "people who stopped looking",
    name: "Plus discouraged searchers",
    color: "#df4f2b",
    desc: "R4 plus discouraged searchers: people who wanted work and were available, but did not look for a job because they believed none was available.",
    chips: ["Everything in R4", "+ discouraged searchers"],
  },
  R6: {
    family: "broader",
    familyLabel: "Broader measure",
    short: "Official + waiting group",
    sub: "recall, replies, future starts",
    name: "Plus the waiting group",
    color: "#df4f2b",
    desc: "R4 plus people on the margin of the labour force who are waiting for work: waiting to be recalled, waiting for replies to applications, or lined up to start a job in five weeks or more.",
    chips: ["Everything in R4", "+ waiting group"],
  },
  R7: {
    family: "broader",
    familyLabel: "Broader measure",
    short: "Official + involuntary part-time",
    sub: "underused hours, in FTEs",
    name: "Plus involuntary part-timers",
    color: "#df4f2b",
    desc: "R4 plus the underused portion of involuntary part-time workers, counted in full-time equivalents. It captures people who want full-time hours but can only get part-time work, adjusted for how much they actually work.",
    chips: [
      "Everything in R4",
      "+ involuntary part-time",
      "Counted in full-time equivalents",
    ],
  },
  R8: {
    family: "broader",
    familyLabel: "Broadest measure",
    short: "The broadest measure",
    sub: "official + all three groups",
    name: "The broadest measure",
    color: "#df4f2b",
    desc: "The most comprehensive rate: R4 plus discouraged searchers, the waiting group, and the underused portion of involuntary part-timers in full-time equivalents. A single measure of labour underutilization.",
    chips: [
      "Everything in R4",
      "+ discouraged searchers",
      "+ waiting group",
      "+ involuntary part-time (FTE portion)",
    ],
  },
};

export const SECTOR_SHORT: Record<string, string> = {
  "11": "Agriculture, forestry & fishing",
  "21": "Mining, oil & gas",
  "22": "Utilities",
  "23": "Construction",
  "31-33": "Manufacturing",
  "41": "Wholesale trade",
  "44-45": "Retail trade",
  "48-49": "Transportation & warehousing",
  "51": "Information & cultural",
  "52": "Finance & insurance",
  "53": "Real estate & rental",
  "54": "Professional & technical",
  "55": "Management of companies",
  "56": "Admin., support & waste",
  "61": "Educational services",
  "62": "Health care & social assistance",
  "71": "Arts & entertainment",
  "72": "Accommodation & food services",
  "81": "Other services (except public)",
  "91": "Public administration",
};

export interface RateValue {
  value: number;
  asOf: string;
}

export interface RelativeNote {
  num: string;
  label: string;
}

export function mean(values: ReadonlyArray<number>): number {
  if (values.length === 0) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function latestPoint(series: Series): RateValue {
  const last = series[series.length - 1];
  if (!last) return { value: 0, asOf: "" };
  return { value: last[1], asOf: last[0] };
}

export function avg12(series: Series): RateValue & { n: number } {
  const recent = series.slice(-12);
  return {
    value: mean(recent.map((point) => point[1])),
    asOf: recent[recent.length - 1]?.[0] ?? "",
    n: recent.length,
  };
}

export function rollingAvg(
  series: Series,
  windowSize = 12,
): Array<[string, number]> {
  const output: Array<[string, number]> = [];
  const size = Math.max(1, windowSize);
  for (let index = size - 1; index < series.length; index += 1) {
    const slice = series.slice(index - size + 1, index + 1);
    if (slice.every((point) => Number.isFinite(point[1]))) {
      output.push([
        series[index]?.[0] ?? "",
        mean(slice.map((point) => point[1])),
      ]);
    }
  }
  return output;
}

export function yearAvg(series: Series, year: number): number | null {
  const prefix = `${year}-`;
  const values = series
    .filter((point) => point[0].startsWith(prefix))
    .map((point) => point[1]);
  return values.length > 0 ? mean(values) : null;
}

export function getRate(series: Series, mode: RateMode): RateValue {
  if (mode === "latest") return latestPoint(series);
  return avg12(series);
}

export function relativeToR4(
  code: RateCode,
  value: number,
  r4: number,
): RelativeNote {
  if (code === "R4") {
    return {
      num: "R4",
      label:
        "is the official benchmark. Every broader measure starts here; R1 and R2 are separate duration cuts.",
    };
  }
  if (code === "R1" || code === "R2") {
    const share = r4 > 0 ? (value / r4) * 100 : 0;
    const period = code === "R1" ? "a year or more" : "3 months or more";
    return {
      num: `${share.toFixed(0)}%`,
      label: `of unemployed workers have been jobless ${period} (${code} ÷ R4). A duration cut, not an addition.`,
    };
  }
  if (code === "R3") {
    return {
      num: signedPoints(value - r4),
      label:
        "versus R4. That is a definitional gap, not a better or worse outcome. R3 is a different yardstick, not an addition.",
    };
  }
  const delta = value - r4;
  if (code === "R8") {
    return {
      num: signedPoints(delta),
      label:
        "above R4 — the full width of what the official headline leaves out.",
    };
  }
  if (code === "R7") {
    return {
      num: signedPoints(delta),
      label:
        "above R4. Adds the underused portion of involuntary part-time work, in full-time equivalents.",
    };
  }
  return {
    num: signedPoints(delta),
    label:
      "above R4. Not a separate headcount: this group is added to the official rate.",
  };
}

export function rateCodes(): readonly RateCode[] {
  return RATE_CODES;
}
