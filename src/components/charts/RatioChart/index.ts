export { RatioChart, type RatioChartProps } from "./RatioChart";

export const componentMeta = {
  name: "RatioChart",
  tier: "chart",
  useWhen:
    "Showing unemployed people per open job over time against the 1.0 aggregate shortage line.",
  avoidWhen: "A single headline ratio or a non-time-series comparison.",
  example: "<RatioChart client:idle series={ratioSeries} />",
} as const;
