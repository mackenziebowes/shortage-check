import { RATE_META } from "@/content/rates";
import { clamp, formatWage, monthLong, monthShort } from "./format";
import { getRate, rollingAvg } from "./rates";
import type { IndustryModel } from "./site/industries";
import type { ProvinceModel } from "./site/provinces";
import type { RateCode, RateMode, Series } from "./types";
import { RATE_CODES } from "./types";

export const LADDER_MAX_SCALE = 10;

export function periodLabel(asOf: string, mode: RateMode): string {
  return mode === "avg12"
    ? `12-month average to ${monthLong(asOf)} · unadjusted`
    : `Latest month · ${monthLong(asOf)} · raw, unadjusted`;
}

export function rateStatus(
  code: RateCode,
  mode: RateMode,
  rates: Record<RateCode, Series>,
): string {
  const meta = RATE_META[code];
  const { value, asOf } = getRate(rates[code], mode);
  const spokenPeriod = periodLabel(asOf, mode);
  return `${code}, ${meta.name}: ${value.toFixed(1)} percent, ${spokenPeriod.charAt(0).toLowerCase()}${spokenPeriod.slice(1)}.`;
}

export function basisNote(
  mode: RateMode,
  ratesMonthShort: string,
  scoreboardR4: number,
  lfsMonthShort: string,
): string {
  const sa = `${scoreboardR4.toFixed(1)}%`;
  if (mode === "avg12") {
    return `Trailing 12-month average to ${ratesMonthShort}. R1–R8 are published without seasonal adjustment, so averaging 12 months compares like with like. These values are unadjusted and differ from the scoreboard’s seasonally adjusted R4 of ${sa} (${lfsMonthShort}).`;
  }
  return `Latest month: ${ratesMonthShort} — raw and not seasonally adjusted. Seasonal swings can move one month by several tenths; switch to the 12-month average for trend. The scoreboard’s R4 is ${sa} (${lfsMonthShort}, seasonally adjusted).`;
}

export function ladderSparkValues(series: Series, mode: RateMode): number[] {
  return (mode === "avg12" ? rollingAvg(series) : series).map(
    (point) => point[1],
  );
}

export function adjacentRateCodes(selected: RateCode): {
  prev: RateCode;
  next: RateCode;
} {
  const index = RATE_CODES.indexOf(selected);
  const length = RATE_CODES.length;
  return {
    prev: RATE_CODES[(index - 1 + length) % length] as RateCode,
    next: RATE_CODES[(index + 1) % length] as RateCode,
  };
}

export function rateBarWidth(value: number): number {
  return clamp((value / LADDER_MAX_SCALE) * 100, 0, 100);
}

export function provinceStatus(model: ProvinceModel): string {
  return `${model.isCanada ? "Canada" : model.geo}: ${model.ratio.toFixed(2)} unemployed people per open job, ${model.ratioMonthShort}. Official rate ${model.r4.value.toFixed(1)} percent, R8 12-month average ${model.r8.avg.toFixed(1)} percent, vacancy rate ${model.jv.rate.toFixed(1)} percent.`;
}

export function monthsBelowLabel(count: number): string {
  if (count === 0) return "none";
  return `${count} month${count === 1 ? "" : "s"}`;
}

export function provinceSparkEndMonth(model: ProvinceModel): string {
  return monthShort(model.series[model.series.length - 1]?.[0] ?? "");
}

export function industryWageComparison(model: IndustryModel): string {
  return model.top.wage < model.totalWage
    ? `below the all-industries average of ${formatWage(model.totalWage)}`
    : `against an all-industries average of ${formatWage(model.totalWage)}`;
}
