import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type HistoryPoint,
  type HistoryRow,
  nearestIndex,
  tooltipPosition,
} from "@/lib/charts";
import { formatDateLabel, monthLong, monthShort, pct1 } from "@/lib/format";

export interface HistoryChartProps {
  points: HistoryPoint[];
  rows: HistoryRow[];
}

function pathFor(
  points: HistoryPoint[],
  x: (i: number) => number,
  y: (v: number) => number,
  key: "r1" | "r4" | "r8",
): string {
  return points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(point[key]).toFixed(1)}`,
    )
    .join(" ");
}

export function HistoryChart({ points, rows }: HistoryChartProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const toolRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(760);
  const [active, setActive] = useState<number | null>(null);
  const [toolStyle, setToolStyle] = useState({ left: 0, top: 0 });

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
  const H = narrow ? 320 : 404;
  const m = {
    top: 24,
    right: narrow ? 64 : 78,
    bottom: 34,
    left: narrow ? 38 : 44,
  };
  const innerW = W - m.left - m.right;
  const innerH = H - m.top - m.bottom;
  const n = points.length;
  const maxR8 = Math.max(...points.map((point) => point.r8), 0);
  const maxY = Math.ceil((maxR8 * 1.04) / 2) * 2;
  const xScale = (index: number) =>
    m.left + (index / Math.max(1, n - 1)) * innerW;
  const yScale = (value: number) => m.top + innerH - (value / maxY) * innerH;
  const p8 = pathFor(points, X, Y, "r8");
  const p4 = pathFor(points, X, Y, "r4");
  const p1 = pathFor(points, X, Y, "r1");
  const gapArea = `${p8} ${points
    .slice()
    .reverse()
    .map(
      (point, ri) =>
        `L${xScale(n - 1 - ri).toFixed(1)} ${yScale(point.r4).toFixed(1)}`,
    )
    .join(" ")} Z`;

  const yTicks: number[] = [];
  for (let tick = 0; tick <= maxY; tick += 2) yTicks.push(tick);
  const grid = yTicks.map((tick) => (
    <g key={tick}>
      <line
        x1={m.left}
        y1={yScale(tick).toFixed(1)}
        x2={W - m.right}
        y2={yScale(tick).toFixed(1)}
        className="grid-line"
      />
      <text
        x={m.left - 7}
        y={(yScale(tick) + 3.5).toFixed(1)}
        textAnchor="end"
        className="axis-label"
      >
        {tick}%
      </text>
    </g>
  ));
  const tickYears = narrow
    ? [2000, 2006, 2012, 2018, 2024]
    : [1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026];
  const xTicks = tickYears.map((year) => {
    const idx = points.findIndex((point) => point.date >= `${year}-01`);
    if (idx < 0) return null;
    return (
      <g key={year}>
        <line
          x1={xScale(idx).toFixed(1)}
          y1={H - m.bottom}
          x2={xScale(idx).toFixed(1)}
          y2={H - m.bottom + 5}
          className="axis-base"
        />
        <text
          x={xScale(idx).toFixed(1)}
          y={H - 12}
          textAnchor="middle"
          className="axis-label"
        >
          {year}
        </text>
      </g>
    );
  });

  const end = points[n - 1] ?? { date: "", r1: 0, r4: 0, r8: 0 };
  const xEnd = xScale(n - 1);
  const labelX = xEnd + 9;
  const endLabels = [
    { key: "r8" as const, short: "R8", color: "#df4f2b", value: end.r8 },
    { key: "r4" as const, short: "R4", color: "#16705a", value: end.r4 },
    { key: "r1" as const, short: "R1", color: "#b97f17", value: end.r1 },
  ];
  const gap = end.r8 - end.r4;
  const activePoint = active !== null ? points[active] : null;

  useEffect(() => {
    if (active === null || narrow) return;
    const tool = toolRef.current;
    const point = points[active];
    if (!tool || !point) return;
    const px = m.left + (active / Math.max(1, n - 1)) * innerW;
    const py = m.top + innerH - (point.r8 / maxY) * innerH;
    setToolStyle(
      tooltipPosition(px, py, W, H, tool.offsetWidth, tool.offsetHeight),
    );
  }, [active, narrow, points, W, H, innerW, innerH, n, maxY, m.left, m.top]);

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
    ? `${monthLong(activePoint.date)}, 12-month average: R8 ${activePoint.r8.toFixed(1)} percent, R4 ${activePoint.r4.toFixed(1)} percent, R1 ${activePoint.r1.toFixed(1)} percent, gap ${(activePoint.r8 - activePoint.r4).toFixed(1)} points.`
    : "";
  const ariaLabel = `Line chart of 12-month average unemployment rates in Canada from 1998 to ${monthShort(end.date)}. R8 broadest is ${end.r8.toFixed(1)} percent, R4 official is ${end.r4.toFixed(1)} percent, and R1 long-term is ${end.r1.toFixed(1)} percent.`;

  return (
    <figure className="chart-card" id="history-figure">
      <figcaption className="chart-caption">
        <div>
          <span className="chart-title">R8, R4, and R1, Canada</span>
          <span className="chart-sub">
            12-month average of unadjusted monthly rates · 1998 –{" "}
            {monthLong(end.date)}
          </span>
        </div>
        <span className="chart-hint">
          Hover, tap, or use <kbd>←</kbd> <kbd>→</kbd>
        </span>
      </figcaption>
      <p className="sr-only" id="history-chart-help">
        Use Left and Right arrow keys to move month by month; Home and End jump
        to the first and last month. Tap or hover the chart to read R8, R4, R1
        and their gap.
      </p>
      <div className="chart-wrap" id="history-chart" ref={hostRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-describedby="history-chart-help"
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
          {grid}
          {xTicks}
          <path d={gapArea} fill="rgba(223,79,43,0.15)" />
          <path
            d={p1}
            fill="none"
            stroke="#b97f17"
            strokeWidth="1.9"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={p4}
            fill="none"
            stroke="#16705a"
            strokeWidth="2.3"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={p8}
            fill="none"
            stroke="#df4f2b"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {endLabels.map((item) => (
            <g key={item.key}>
              <line
                x1={(xEnd + 1).toFixed(1)}
                y1={yScale(item.value).toFixed(1)}
                x2={(labelX - 2).toFixed(1)}
                y2={yScale(item.value).toFixed(1)}
                stroke={item.color}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <text
                x={labelX.toFixed(1)}
                y={(yScale(item.value) + 3.4).toFixed(1)}
                className="chart-annotation"
                style={{ fontWeight: 600, fill: item.color }}
              >
                {narrow ? "" : `${item.short} `}
                {item.value.toFixed(1)}%
              </text>
            </g>
          ))}
          {narrow ? null : (
            <text
              x={(m.left + 8).toFixed(1)}
              y={(m.top + 15).toFixed(1)}
              className="chart-annotation annotation-halo"
              style={{ fill: "var(--red-deep)", fontWeight: 600 }}
            >
              R8 − R4 = +{gap.toFixed(1)} pts
            </text>
          )}
          <line
            x1={active !== null ? xScale(active).toFixed(1) : m.left}
            y1={m.top}
            x2={active !== null ? xScale(active).toFixed(1) : m.left}
            y2={m.top + innerH}
            stroke="rgba(20,32,26,0.5)"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity={active !== null ? 1 : 0}
          />
          {(["r8", "r4", "r1"] as const).map((key) => (
            <circle
              key={key}
              cx={active !== null ? xScale(active).toFixed(1) : m.left}
              cy={
                active !== null
                  ? yScale(points[active]?.[key] ?? 0).toFixed(1)
                  : m.top
              }
              r={key === "r1" ? 4.2 : 4.5}
              fill={
                key === "r8" ? "#df4f2b" : key === "r4" ? "#16705a" : "#b97f17"
              }
              stroke="#fbf7ee"
              strokeWidth="2"
              opacity={active !== null ? 1 : 0}
            />
          ))}
        </svg>
        {activePoint ? (
          <div
            className="chart-tooltip"
            id="history-tooltip"
            ref={toolRef}
            style={
              narrow
                ? undefined
                : {
                    transform: `translate(${toolStyle.left}px, ${toolStyle.top}px)`,
                  }
            }
          >
            <div className="tt-month">
              {monthLong(activePoint.date)} · 12-month average
            </div>
            <div className="tt-row">
              <span>R8 · broadest</span>
              <strong className="tt-red">{pct1(activePoint.r8)}</strong>
            </div>
            <div className="tt-row">
              <span>R4 · official</span>
              <strong className="tt-green">{pct1(activePoint.r4)}</strong>
            </div>
            <div className="tt-row">
              <span>R1 · long-term</span>
              <strong className="tt-gold">{pct1(activePoint.r1)}</strong>
            </div>
            <div className="tt-row">
              <span>Gap (R8 − R4)</span>
              <strong>
                +{(activePoint.r8 - activePoint.r4).toFixed(1)} pts
              </strong>
            </div>
          </div>
        ) : null}
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-line legend-line--red" /> R8 · broadest
        </span>
        <span>
          <i className="legend-line legend-line--green" /> R4 · official
        </span>
        <span>
          <i className="legend-line legend-line--gold" /> R1 · long-term
        </span>
        <span>
          <i className="legend-swatch legend-swatch--gap" /> Gap between R8 and
          R4
        </span>
      </div>
      <p
        className="sr-only"
        id="history-status"
        role="status"
        aria-live="polite"
      >
        {status}
      </p>
      <details className="data-details">
        <summary>Show yearly R8, R4 and R1 numbers</summary>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Yearly R8, R4 and R1 table, scroll horizontally for more columns"
        >
          <table>
            <caption className="sr-only">
              Yearly average R8, R4 and R1 unemployment rates in Canada
            </caption>
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col">R8 · broadest</th>
                <th scope="col">R4 · official</th>
                <th scope="col">R1 · long-term</th>
                <th scope="col">Gap R8−R4</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{pct1(row.r8)}</td>
                  <td>{pct1(row.r4)}</td>
                  <td>{pct1(row.r1)}</td>
                  <td>+{row.gap.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
