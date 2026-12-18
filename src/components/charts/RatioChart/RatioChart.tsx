import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { LiveStatus } from "@/components/ui/LiveStatus";
import { buildRatioRows, nearestIndex, tooltipPosition } from "@/lib/charts";
import { clamp, formatInt, monthLong, monthShort } from "@/lib/format";
import type { RatioPoint } from "@/lib/types";

export interface RatioChartProps {
  series: RatioPoint[];
}

const MAX_Y = 4.5;

export function RatioChart({ series }: RatioChartProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const toolRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(900);
  const [active, setActive] = useState<number | null>(null);
  const [toolStyle, setToolStyle] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const next = Math.round(host.clientWidth);
      if (next > 0) setWidth(next);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const W = Math.max(290, width);
  const narrow = W < 620;
  const H = narrow ? 300 : 392;
  const m = {
    top: 28,
    right: narrow ? 12 : 28,
    bottom: 34,
    left: narrow ? 34 : 44,
  };
  const innerW = W - m.left - m.right;
  const innerH = H - m.top - m.bottom;
  const n = series.length;
  const xScale = (index: number) =>
    m.left + (index / Math.max(1, n - 1)) * innerW;
  const yScale = (value: number) => m.top + innerH - (value / MAX_Y) * innerH;
  const baselineY = yScale(1);
  const bottomY = yScale(0);

  const linePath = series
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${xScale(index).toFixed(1)} ${yScale(point[1]).toFixed(1)}`,
    )
    .join(" ");
  const hatchArea = `${linePath} L${xScale(n - 1).toFixed(1)} ${baselineY.toFixed(1)} L${xScale(0).toFixed(1)} ${baselineY.toFixed(1)} Z`;
  const yTicks = [0, 1, 2, 3, 4];
  const grid = yTicks.map((tick) => {
    const label =
      tick === 0 ? null : (
        <text
          x={m.left - 7}
          y={(yScale(tick) + 3.5).toFixed(1)}
          textAnchor="end"
          className="axis-label"
        >
          {tick}×
        </text>
      );
    return (
      <g key={tick}>
        <line
          x1={m.left}
          y1={yScale(tick).toFixed(1)}
          x2={W - m.right}
          y2={yScale(tick).toFixed(1)}
          className="grid-line"
        />
        {label}
      </g>
    );
  });
  const tickYears = narrow
    ? [2017, 2019, 2021, 2023, 2025]
    : [2016, 2018, 2020, 2022, 2024, 2026];
  const xTicks = tickYears.map((year) => {
    const idx = series.findIndex((point) => point[0] >= `${year}-01`);
    if (idx < 0) return null;
    const x = xScale(idx);
    return (
      <g key={year}>
        <line
          x1={x.toFixed(1)}
          y1={H - m.bottom}
          x2={x.toFixed(1)}
          y2={H - m.bottom + 5}
          className="axis-base"
        />
        <text
          x={x.toFixed(1)}
          y={H - 12}
          textAnchor="middle"
          className="axis-label"
        >
          {year}
        </text>
      </g>
    );
  });

  const minIdx = series.reduce(
    (best, point, index) =>
      point[1] < (series[best]?.[1] ?? Number.POSITIVE_INFINITY) ? index : best,
    0,
  );
  const minPoint = series[minIdx] ?? ["", 0, 0, 0, null, null];
  const minX = xScale(minIdx);
  const minY = yScale(minPoint[1]);
  const minLabel = narrow
    ? `${minPoint[1].toFixed(2)} · ${monthShort(minPoint[0])}`
    : `Closest ever: ${minPoint[1].toFixed(2)} · ${monthLong(minPoint[0])}`;
  const lastPoint = series[n - 1] ?? ["", 0, 0, 0, null, null];
  const lastX = xScale(n - 1);
  const lastY = yScale(lastPoint[1]);
  const activePoint = active !== null ? series[active] : null;

  useEffect(() => {
    if (active === null || narrow) return;
    const tool = toolRef.current;
    const point = series[active];
    if (!tool || !point) return;
    const px = m.left + (active / Math.max(1, n - 1)) * innerW;
    const py = m.top + innerH - (point[1] / MAX_Y) * innerH;
    setToolStyle(
      tooltipPosition(px, py, W, H, tool.offsetWidth, tool.offsetHeight),
    );
  }, [active, narrow, series, W, H, innerW, innerH, n, m.left, m.top]);

  useEffect(() => {
    if (narrow) return;
    const svg = svgRef.current;
    if (!svg) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "touch" && active !== null) {
        const rect = svg.getBoundingClientRect();
        const localX = ((event.clientX - rect.left) / rect.width) * W;
        if (localX < m.left || localX > W - m.right) setActive(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [active, narrow, W, m.left, m.right]);

  function updateFromPointer(event: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const localX = ((event.clientX - rect.left) / rect.width) * W;
    setActive(nearestIndex(localX, m.left, innerW, n));
  }

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === "Escape") {
      setActive(null);
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = active ?? n - 1;
    let next = current;
    if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
    if (event.key === "ArrowRight") next = Math.min(n - 1, current + 1);
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = n - 1;
    setActive(next);
  }

  const status = activePoint
    ? `${monthLong(activePoint[0])}: ${activePoint[1].toFixed(2)} unemployed people per open job. ${formatInt(activePoint[2])} unemployed, ${formatInt(activePoint[3])} open jobs. Official rate ${activePoint[4]?.toFixed(1) ?? "n/a"} percent. Vacancy rate ${activePoint[5]?.toFixed(1) ?? "n/a"} percent.`
    : "";
  const rows = buildRatioRows(series);
  const ariaLabel = `Line chart of unemployed people per open job in Canada from April 2015 to ${monthLong(lastPoint[0])}. It starts near 3, peaks above 4 in 2016, falls to a low of ${minPoint[1].toFixed(2)} in ${monthLong(minPoint[0])}, and is now ${lastPoint[1].toFixed(2)}. The line never goes below 1.0.`;

  return (
    <figure className="chart-card chart-card--dark" id="ratio-figure">
      <figcaption className="chart-caption">
        <div>
          <span className="chart-title">
            Unemployed people per open job, Canada
          </span>
          <span className="chart-sub">
            Monthly · seasonally adjusted · April 2015 –{" "}
            {monthLong(lastPoint[0])}
          </span>
        </div>
        <span className="chart-hint">
          Hover, tap, or use <kbd>←</kbd> <kbd>→</kbd>
        </span>
      </figcaption>
      <p className="sr-only" id="ratio-chart-help">
        Use Left and Right arrow keys to move month by month; Home and End jump
        to the first and last month. Tap or hover the chart to read monthly
        values.
      </p>
      <div className="chart-wrap" id="ratio-chart" ref={hostRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-describedby="ratio-chart-help"
          onPointerMove={updateFromPointer}
          onPointerDown={updateFromPointer}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") setActive(null);
          }}
          onFocus={() => {
            if (active === null) setActive(n - 1);
          }}
          onBlur={() => setActive(null)}
          onKeyDown={handleKeyDown}
        >
          <defs>
            <pattern
              id="ratio-hatch"
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke="#df4f2b"
                strokeWidth="2.6"
                opacity="0.58"
              />
            </pattern>
          </defs>
          {grid}
          <rect
            x={m.left}
            y={baselineY.toFixed(1)}
            width={innerW}
            height={(bottomY - baselineY).toFixed(1)}
            fill="rgba(126,208,182,0.07)"
          />
          <path d={hatchArea} fill="url(#ratio-hatch)" opacity="0.52" />
          <line
            x1={m.left}
            y1={baselineY.toFixed(1)}
            x2={W - m.right}
            y2={baselineY.toFixed(1)}
            stroke="#7ed0b6"
            strokeWidth="1.6"
            strokeDasharray="6 5"
          />
          <text
            x={m.left + 4}
            y={(baselineY - 8).toFixed(1)}
            className="chart-annotation"
            fill="#8fd6bf"
          >
            {narrow ? "Shortage line · 1.0" : "Aggregate shortage line · 1.0"}
          </text>
          <text
            x={W - m.right - 6}
            y={(bottomY - 7).toFixed(1)}
            textAnchor="end"
            className="chart-annotation"
            fill="#7ed0b6"
            opacity="0.72"
            style={{ fontSize: 9, letterSpacing: ".06em" }}
          >
            {narrow ? "SHORTAGE ZONE" : "AGGREGATE SHORTAGE ZONE"}
          </text>
          {xTicks}
          <path
            d={linePath}
            fill="none"
            stroke="#f08a68"
            strokeWidth="2.6"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={minX.toFixed(1)}
            y1={(minY - 7).toFixed(1)}
            x2={minX.toFixed(1)}
            y2={(minY - 19).toFixed(1)}
            stroke="#f08a68"
            strokeWidth="1"
            opacity="0.7"
          />
          <circle
            cx={minX.toFixed(1)}
            cy={minY.toFixed(1)}
            r="4"
            fill="#13221b"
            stroke="#7ed0b6"
            strokeWidth="2"
          />
          <text
            x={minX.toFixed(1)}
            y={(minY - 25).toFixed(1)}
            textAnchor="middle"
            className="chart-annotation annotation-halo"
          >
            {minLabel}
          </text>
          <circle
            cx={lastX.toFixed(1)}
            cy={lastY.toFixed(1)}
            r="8"
            fill="rgba(240,138,104,0.25)"
          />
          <circle
            cx={lastX.toFixed(1)}
            cy={lastY.toFixed(1)}
            r="4.4"
            fill="#f08a68"
            stroke="#13221b"
            strokeWidth="2"
          />
          <text
            x={(lastX - 10).toFixed(1)}
            y={(lastY - (narrow ? 17 : 13)).toFixed(1)}
            textAnchor="end"
            className="chart-annotation annotation-halo"
            style={{ fontWeight: 600 }}
          >
            {lastPoint[1].toFixed(2)} · {monthShort(lastPoint[0])}
          </text>
          <line
            x1={active !== null ? xScale(active).toFixed(1) : m.left}
            y1={m.top}
            x2={active !== null ? xScale(active).toFixed(1) : m.left}
            y2={m.top + innerH}
            stroke="rgba(247,242,231,0.55)"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity={active !== null ? 1 : 0}
          />
          <circle
            cx={active !== null ? xScale(active).toFixed(1) : m.left}
            cy={
              active !== null
                ? yScale(series[active]?.[1] ?? 0).toFixed(1)
                : m.top
            }
            r="5.5"
            fill="#fbf7ee"
            stroke="#13221b"
            strokeWidth="2"
            opacity={active !== null ? 1 : 0}
          />
        </svg>
        {activePoint ? (
          <div
            className="chart-tooltip"
            id="ratio-tooltip"
            ref={toolRef}
            style={
              narrow
                ? undefined
                : {
                    transform: `translate(${toolStyle.left}px, ${toolStyle.top}px)`,
                  }
            }
          >
            <div className="tt-month">{monthLong(activePoint[0])}</div>
            <div className="tt-main">
              <strong>{activePoint[1].toFixed(2)}</strong>
              <span>unemployed people per open job</span>
            </div>
            <div className="tt-row">
              <span>Unemployed</span>
              <strong>{formatInt(activePoint[2])}</strong>
            </div>
            <div className="tt-row">
              <span>Open jobs</span>
              <strong>{formatInt(activePoint[3])}</strong>
            </div>
            <div className="tt-row">
              <span>Official rate (R4, SA)</span>
              <strong className="tt-green">
                {activePoint[4] !== null
                  ? `${activePoint[4].toFixed(1)}%`
                  : "n/a"}
              </strong>
            </div>
            <div className="tt-row">
              <span>Job vacancy rate</span>
              <strong>
                {activePoint[5] !== null
                  ? `${activePoint[5].toFixed(1)}%`
                  : "n/a"}
              </strong>
            </div>
          </div>
        ) : null}
      </div>
      <div className="chart-legend chart-legend--dark">
        <span>
          <i className="legend-line legend-line--red" /> Unemployed people per
          open job
        </span>
        <span>
          <i className="legend-line legend-line--dashed" /> Aggregate shortage
          line (1.0)
        </span>
        <span>
          <i className="legend-swatch legend-swatch--hatch" /> More workers than
          jobs
        </span>
      </div>
      <LiveStatus id="ratio-status" message={status} />
      <details className="data-details data-details--dark">
        <summary>Show yearly ratio numbers</summary>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Yearly ratio table, scroll horizontally for more columns"
        >
          <table>
            <caption className="sr-only">
              Yearly averages of unemployed people per open job in Canada
            </caption>
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col">Avg ratio</th>
                <th scope="col">Low</th>
                <th scope="col">High</th>
                <th scope="col">Avg unemployed</th>
                <th scope="col">Avg open jobs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{row.average.toFixed(2)}</td>
                  <td>{row.low.toFixed(2)}</td>
                  <td>{row.high.toFixed(2)}</td>
                  <td>{formatInt(row.unemployed)}</td>
                  <td>{formatInt(row.vacancies)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
