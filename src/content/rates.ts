import type { RateCode } from "@/lib/types";

// Editorial metadata and copy constants. Kept outside src/lib so mutation testing
// targets logic rather than prose.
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

export const RATE_META = {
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
} satisfies Record<RateCode, RateMeta>;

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
