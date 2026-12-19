import {
  buildHistoryRows,
  buildHistorySeries,
  type HistoryPoint,
  type HistoryRow,
} from "../charts";
import type { LabourData } from "../types";
import { requireValue } from "./shared";

export interface HistoryModel {
  points: HistoryPoint[];
  rows: HistoryRow[];
}

export function buildHistoryModel(data: LabourData): HistoryModel {
  const canada = requireValue(data.rates.Canada, "Canada rates series");
  const points = buildHistorySeries(canada);
  return { points, rows: buildHistoryRows(points) };
}
