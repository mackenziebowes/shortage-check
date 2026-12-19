import { clamp, formatInt, monthLong, monthShort, pct1 } from "./format";
import { mean, rollingAvg } from "./rates";
import type { RateCode, RatioPoint, Series } from "./types";

export interface SparkGeometry {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
  firstX: number;
  baselineY: number;
}

export interface SparkOptions {
  width?: number;
  height?: number;
  padX?: number;
  padTop?: number;
  padBottom?: number;
  minRange?: number;
}

export function buildSparkGeometry(
  values: ReadonlyArray<number>,
  options: SparkOptions = {},
): SparkGeometry {
  const width = options.width ?? 400;
  const height = options.height ?? 110;
  const padX = options.padX ?? 2;
  const padTop = options.padTop ?? 8;
  const padBottom = options.padBottom ?? 8;
  const minRange = options.minRange ?? 0.2;
  const baselineY = height - padBottom;
  if (values.length < 2) {
    return {
      line: "",
      area: "",
      lastX: padX,
      lastY: padTop,
      firstX: padX,
      baselineY,
    };
  }

  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < minRange) {
    const mid = (max + min) / 2;
    min = mid - minRange / 2;
    max = mid + minRange / 2;
  }
  const x = (index: number) =>
    padX + (index / (values.length - 1)) * (width - padX * 2);
  const y = (value: number) =>
    baselineY - ((value - min) / (max - min)) * (height - padTop - padBottom);

  let line = "";
  values.forEach((value, index) => {
    line += `${index === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(value).toFixed(1)} `;
  });
  const lastIndex = values.length - 1;
  const area = `${line}L${x(lastIndex).toFixed(1)} ${baselineY} L${x(0).toFixed(1)} ${baselineY} Z`;
  return {
    line: line.trim(),
    area,
    lastX: x(lastIndex),
    lastY: y(values[lastIndex] ?? 0),
    firstX: x(0),
    baselineY,
  };
}

export interface ProvinceSparkGeometry extends SparkGeometry {
  max: number;
  shortageLineY: number;
}

export function buildProvinceSparkGeometry(
  series: ReadonlyArray<RatioPoint>,
): ProvinceSparkGeometry {
  const values = series.map((point) => point[1]);
  const width = 400;
  const height = 112;
  const padX = 2;
  const padTop = 8;
  const padBottom = 10;
  const baselineY = height - padBottom;
  const max = Math.max(1.2, Math.ceil(Math.max(...values, 0) * 1.05 * 2) / 2);
  const x = (index: number) =>
    padX + (index / Math.max(1, values.length - 1)) * (width - padX * 2);
  const y = (value: number) =>
    baselineY - (value / max) * (height - padTop - padBottom);

  let line = "";
  values.forEach((value, index) => {
    line += `${index === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(value).toFixed(1)} `;
  });
  const lastIndex = values.length - 1;
  const area = `${line}L${x(lastIndex).toFixed(1)} ${baselineY} L${x(0).toFixed(1)} ${baselineY} Z`;
  return {
    line: line.trim(),
    area,
    max,
    lastX: x(lastIndex),
    lastY: y(values[lastIndex] ?? 0),
    firstX: x(0),
    baselineY,
    shortageLineY: y(1),
  };
}

export interface HistoryPoint {
  date: string;
  r1: number;
  r4: number;
  r8: number;
}

export function buildHistorySeries(
  rates: Record<RateCode, Series>,
): HistoryPoint[] {
  const r8 = rollingAvg(rates.R8);
  const r4 = new Map(rollingAvg(rates.R4));
  const r1 = new Map(rollingAvg(rates.R1));
  const points: HistoryPoint[] = [];
  for (const [date, value] of r8) {
    if (date < "1998-01") continue;
    const r4Value = r4.get(date);
    const r1Value = r1.get(date);
    if (r4Value === undefined || r1Value === undefined) continue;
    points.push({ date, r1: r1Value, r4: r4Value, r8: value });
  }
  return points;
}

export interface HistoryRow {
  label: string;
  r8: number;
  r4: number;
  r1: number;
  gap: number;
}

export function buildHistoryRows(
  points: ReadonlyArray<HistoryPoint>,
): HistoryRow[] {
  const byYear = new Map<string, HistoryPoint[]>();
  for (const point of points) {
    const year = point.date.slice(0, 4);
    const list = byYear.get(year) ?? [];
    list.push(point);
    byYear.set(year, list);
  }
  const years = Array.from(byYear.keys());
  const latestYear = years[years.length - 1];
  return years.map((year) => {
    const list = byYear.get(year) as HistoryPoint[];
    const r8 = mean(list.map((point) => point.r8));
    const r4 = mean(list.map((point) => point.r4));
    const r1 = mean(list.map((point) => point.r1));
    return {
      label: year === latestYear ? `${year} YTD` : year,
      r8,
      r4,
      r1,
      gap: r8 - r4,
    };
  });
}

export interface RatioRow {
  label: string;
  average: number;
  low: number;
  high: number;
  unemployed: number;
  vacancies: number;
}

export function buildRatioRows(series: ReadonlyArray<RatioPoint>): RatioRow[] {
  const byYear = new Map<string, RatioPoint[]>();
  for (const point of series) {
    const year = point[0].slice(0, 4);
    const list = byYear.get(year) ?? [];
    list.push(point);
    byYear.set(year, list);
  }
  const years = Array.from(byYear.keys());
  const latestYear = years[years.length - 1];
  return years.map((year) => {
    const list = byYear.get(year) as RatioPoint[];
    const ratios = list.map((point) => point[1]);
    return {
      label: year === latestYear ? `${year} YTD` : year,
      average: mean(ratios),
      low: Math.min(...ratios),
      high: Math.max(...ratios),
      unemployed: mean(list.map((point) => point[2])),
      vacancies: mean(list.map((point) => point[3])),
    };
  });
}

export function tooltipPosition(
  px: number,
  py: number,
  chartWidth: number,
  chartHeight: number,
  toolWidth: number,
  toolHeight: number,
): { left: number; top: number } {
  let left = px + 16;
  if (left + toolWidth > chartWidth - 6) left = px - toolWidth - 16;
  left = clamp(left, 6, Math.max(6, chartWidth - toolWidth - 6));
  let top = py - toolHeight - 14;
  if (top < 6) top = py + 16;
  top = clamp(top, 6, Math.max(6, chartHeight - toolHeight - 6));
  return { left: Math.round(left), top: Math.round(top) };
}

export function nearestIndex(
  localX: number,
  left: number,
  innerWidth: number,
  count: number,
): number {
  if (count <= 1 || innerWidth <= 0) return 0;
  const position = (localX - left) / innerWidth;
  return clamp(Math.round(position * (count - 1)), 0, count - 1);
}

export function stepIndexForKey(
  key: string,
  current: number,
  count: number,
): number | null {
  if (key === "ArrowLeft") return Math.max(0, current - 1);
  if (key === "ArrowRight") return Math.min(count - 1, current + 1);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

const EMPTY_RATIO_POINT: RatioPoint = ["", 0, 0, 0, null, null];

export interface RatioExtremes {
  minIndex: number;
  minPoint: RatioPoint;
  lastPoint: RatioPoint;
}

export function ratioExtremes(
  series: ReadonlyArray<RatioPoint>,
): RatioExtremes {
  const minIndex = series.reduce(
    (best, point, index) =>
      point[1] < (series[best]?.[1] ?? Number.POSITIVE_INFINITY) ? index : best,
    0,
  );
  return {
    minIndex,
    minPoint: series[minIndex] ?? EMPTY_RATIO_POINT,
    lastPoint: series[series.length - 1] ?? EMPTY_RATIO_POINT,
  };
}

export function ratioThresholdLabels(narrow: boolean): {
  line: string;
  zone: string;
} {
  return narrow
    ? { line: "Shortage line · 1.0", zone: "SHORTAGE ZONE" }
    : {
        line: "Aggregate shortage line · 1.0",
        zone: "AGGREGATE SHORTAGE ZONE",
      };
}

export function ratioMinLabel(point: RatioPoint, narrow: boolean): string {
  return narrow
    ? `${point[1].toFixed(2)} · ${monthShort(point[0])}`
    : `Closest ever: ${point[1].toFixed(2)} · ${monthLong(point[0])}`;
}

export function ratioStatus(point: RatioPoint | null | undefined): string {
  if (!point) return "";
  return `${monthLong(point[0])}: ${point[1].toFixed(2)} unemployed people per open job. ${formatInt(point[2])} unemployed, ${formatInt(point[3])} open jobs. Official rate ${point[4]?.toFixed(1) ?? "n/a"} percent. Vacancy rate ${point[5]?.toFixed(1) ?? "n/a"} percent.`;
}

export function ratioAriaLabel(series: ReadonlyArray<RatioPoint>): string {
  const { minPoint, lastPoint } = ratioExtremes(series);
  return `Line chart of unemployed people per open job in Canada from April 2015 to ${monthLong(lastPoint[0])}. It starts near 3, peaks above 4 in 2016, falls to a low of ${minPoint[1].toFixed(2)} in ${monthLong(minPoint[0])}, and is now ${lastPoint[1].toFixed(2)}. The line never goes below 1.0.`;
}

export interface RatioTooltipModel {
  monthLong: string;
  ratioLabel: string;
  unemployedLabel: string;
  jobsLabel: string;
  officialRateLabel: string;
  vacancyRateLabel: string;
}

export function ratioTooltipModel(point: RatioPoint): RatioTooltipModel {
  return {
    monthLong: monthLong(point[0]),
    ratioLabel: point[1].toFixed(2),
    unemployedLabel: formatInt(point[2]),
    jobsLabel: formatInt(point[3]),
    officialRateLabel: point[4] !== null ? `${point[4].toFixed(1)}%` : "n/a",
    vacancyRateLabel: point[5] !== null ? `${point[5].toFixed(1)}%` : "n/a",
  };
}

const EMPTY_HISTORY_POINT: HistoryPoint = { date: "", r1: 0, r4: 0, r8: 0 };

export function historyEndPoint(
  points: ReadonlyArray<HistoryPoint>,
): HistoryPoint {
  return points[points.length - 1] ?? EMPTY_HISTORY_POINT;
}

export function historyMaxY(points: ReadonlyArray<HistoryPoint>): number {
  const maxR8 = Math.max(...points.map((point) => point.r8), 0);
  return Math.ceil((maxR8 * 1.04) / 2) * 2;
}

export function historyGapLabel(point: { r8: number; r4: number }): string {
  return `+${(point.r8 - point.r4).toFixed(1)} pts`;
}

export interface HistoryEndLabel {
  key: "r8" | "r4" | "r1";
  short: string;
  color: string;
  value: number;
  valueLabel: string;
}

export function historyEndLabels(
  point: Pick<HistoryPoint, "r8" | "r4" | "r1">,
): HistoryEndLabel[] {
  return [
    {
      key: "r8" as const,
      short: "R8",
      color: "#df4f2b",
      value: point.r8,
      valueLabel: `${point.r8.toFixed(1)}%`,
    },
    {
      key: "r4" as const,
      short: "R4",
      color: "#16705a",
      value: point.r4,
      valueLabel: `${point.r4.toFixed(1)}%`,
    },
    {
      key: "r1" as const,
      short: "R1",
      color: "#b97f17",
      value: point.r1,
      valueLabel: `${point.r1.toFixed(1)}%`,
    },
  ];
}

export function historyStatus(point: HistoryPoint | null | undefined): string {
  if (!point) return "";
  return `${monthLong(point.date)}, 12-month average: R8 ${point.r8.toFixed(1)} percent, R4 ${point.r4.toFixed(1)} percent, R1 ${point.r1.toFixed(1)} percent, gap ${(point.r8 - point.r4).toFixed(1)} points.`;
}

export function historyAriaLabel(points: ReadonlyArray<HistoryPoint>): string {
  const end = historyEndPoint(points);
  return `Line chart of 12-month average unemployment rates in Canada from 1998 to ${monthShort(end.date)}. R8 broadest is ${end.r8.toFixed(1)} percent, R4 official is ${end.r4.toFixed(1)} percent, and R1 long-term is ${end.r1.toFixed(1)} percent.`;
}

export interface HistoryTooltipModel {
  monthLong: string;
  r8Label: string;
  r4Label: string;
  r1Label: string;
  gapLabel: string;
}

export function historyTooltipModel(point: HistoryPoint): HistoryTooltipModel {
  return {
    monthLong: monthLong(point.date),
    r8Label: pct1(point.r8),
    r4Label: pct1(point.r4),
    r1Label: pct1(point.r1),
    gapLabel: historyGapLabel(point),
  };
}
