export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export type MonthParts = { year: number; month: number; index: number };

const INT_FORMAT = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });

export function parseMonth(value: string): MonthParts {
  const [yearText = "0", monthText = "1"] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  return { year, month, index: year * 12 + (month - 1) };
}

export function monthShort(value: string): string {
  const { year, month } = parseMonth(value);
  return `${MONTHS_SHORT[month - 1] ?? ""} ${year}`;
}

export function monthLong(value: string): string {
  const { year, month } = parseMonth(value);
  return `${MONTHS[month - 1] ?? ""} ${year}`;
}

export function quarterLabel(value: string): string {
  const { year, month } = parseMonth(value);
  return `Q${Math.floor((month - 1) / 3) + 1} ${year}`;
}

export function formatDateLabel(isoValue: string): string {
  const [year = "0", month = "1", day = "1"] = isoValue.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS_SHORT[Number(month) - 1] ?? ""} ${year}`;
}

export function formatInt(value: number): string {
  return INT_FORMAT.format(Math.round(Number.isFinite(value) ? value : 0));
}

export function formatWage(value: number | null | undefined): string {
  return typeof value === "number" ? `$${value.toFixed(2)}/h` : "n/a";
}

export function signedPoints(delta: number): string {
  const rounded = Math.round(delta * 10) / 10;
  if (Math.abs(rounded) < 0.05) return "0.0 pts";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)} pts`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : clean;
  const parsed = Number.parseInt(full, 16);
  if (!Number.isFinite(parsed)) return `rgba(0, 0, 0, ${alpha})`;
  return `rgba(${(parsed >> 16) & 255}, ${(parsed >> 8) & 255}, ${parsed & 255}, ${alpha})`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function pct1(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function pct2(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function pct3(value: number): string {
  return `${value.toFixed(3)}%`;
}

export function rangeLabel(start: string, end: string): string {
  if (!start || !end) return "";
  const a = parseMonth(start);
  const b = parseMonth(end);
  if (a.year === b.year) {
    return `${MONTHS_SHORT[a.month - 1] ?? ""}–${MONTHS_SHORT[b.month - 1] ?? ""} ${b.year}`;
  }
  return `${MONTHS_SHORT[a.month - 1] ?? ""} ${a.year}–${MONTHS_SHORT[b.month - 1] ?? ""} ${b.year}`;
}
