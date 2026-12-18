export { Sparkline, type SparklineProps, seriesValues } from "./Sparkline";

export const componentMeta = {
  name: "Sparkline",
  tier: "atom",
  useWhen:
    "Showing the shape of a short time series next to a metric without axes.",
  avoidWhen:
    "Reading exact monthly values or comparing several series precisely.",
  example: '<Sparkline values={[1, 2, 3]} color="#16705a" />',
} as const;
