import { buildProvinceSparkGeometry } from "@/lib/charts";
import { hexToRgba, monthShort } from "@/lib/format";
import type { RatioPoint } from "@/lib/types";

export function ProvinceSpark({
  series,
  color = "#f08a68",
}: {
  series: RatioPoint[];
  color?: string;
}) {
  const geometry = buildProvinceSparkGeometry(series);
  const lastDate = series[series.length - 1]?.[0] ?? "";
  const label = `Unemployed people per open job in this province, 2015 to ${monthShort(lastDate)}`;
  return (
    <svg viewBox="0 0 400 112" role="img" aria-label={label} focusable="false">
      <path d={geometry.area} fill={hexToRgba(color, 0.16)} />
      <line
        x1="2"
        y1={geometry.shortageLineY.toFixed(1)}
        x2="398"
        y2={geometry.shortageLineY.toFixed(1)}
        stroke="rgba(247,242,231,0.46)"
        strokeWidth="1"
        strokeDasharray="4 4"
      />
      <text
        x="398"
        y={(geometry.shortageLineY - 4).toFixed(1)}
        textAnchor="end"
        fill="#b8d0c4"
        style={{
          fontFamily: "var(--mono)",
          fontSize: 8,
          letterSpacing: ".04em",
        }}
      >
        shortage line 1.0
      </text>
      <path
        d={geometry.line}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={geometry.lastX.toFixed(1)}
        cy={geometry.lastY.toFixed(1)}
        r="3.4"
        fill={color}
        stroke="#0e4b3a"
        strokeWidth="2"
      />
    </svg>
  );
}
