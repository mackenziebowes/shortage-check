export { HistoryChart, type HistoryChartProps } from "./HistoryChart";

export const componentMeta = {
  name: "HistoryChart",
  tier: "chart",
  useWhen:
    "Comparing R8, R4 and R1 over nearly three decades on 12-month averages.",
  avoidWhen: "Single-month comparisons or a small headline sparkline.",
  example:
    "<HistoryChart client:idle points={historyPoints} rows={historyRows} />",
} as const;
