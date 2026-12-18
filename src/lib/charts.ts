import { clamp } from "./format";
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
