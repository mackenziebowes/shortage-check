import { buildSparkGeometry, type SparkOptions } from "@/lib/charts";
import { clamp, hexToRgba } from "@/lib/format";
import type { Series } from "@/lib/types";

export interface SparklineProps extends SparkOptions {
  values: ReadonlyArray<number>;
  color: string;
  strokeWidth?: number;
  fillOpacity?: number;
  dotRadius?: number;
  dotStroke?: string;
  preserveAspectRatio?: string;
  endDot?: boolean;
  ariaHidden?: boolean;
  ariaLabel?: string;
}

export function Sparkline({
  values,
  color,
  width = 400,
  height = 110,
  padX = 2,
  padTop = 8,
  padBottom = 8,
  minRange = 0.2,
  strokeWidth = 2,
  fillOpacity = 0.13,
  dotRadius = 3,
  dotStroke = "#14201a",
  preserveAspectRatio = "none",
  endDot = true,
  ariaHidden = true,
  ariaLabel,
}: SparklineProps) {
  const geometry = buildSparkGeometry(values, {
    width,
    height,
    padX,
    padTop,
    padBottom,
    minRange,
  });
  if (!geometry.line) return null;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={preserveAspectRatio}
      role={ariaHidden ? undefined : "img"}
      aria-hidden={ariaHidden ? "true" : undefined}
      aria-label={ariaHidden ? undefined : ariaLabel}
      focusable="false"
    >
      <path d={geometry.area} fill={hexToRgba(color, fillOpacity)} />
      <path
        d={geometry.line}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {endDot ? (
        <circle
          cx={geometry.lastX.toFixed(1)}
          cy={geometry.lastY.toFixed(1)}
          r={clamp(dotRadius, 0, 10)}
          fill={color}
          stroke={dotStroke}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </svg>
  );
}

export function seriesValues(series: Series, count?: number): number[] {
  const slice = typeof count === "number" ? series.slice(-count) : series;
  return slice.map((point) => point[1]);
}
