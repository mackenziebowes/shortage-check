import { signedPoints } from "./format";
import type { RateCode, RateMode, Series } from "./types";
import { RATE_CODES } from "./types";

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
      const last = series[index] as [string, number];
      output.push([last[0], mean(slice.map((point) => point[1]))]);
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
