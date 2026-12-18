import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Sparkline } from "@/components/charts/Sparkline";
import { LiveStatus } from "@/components/ui/LiveStatus";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { RATE_META } from "@/content/rates";
import { clamp, monthLong, monthShort } from "@/lib/format";
import { getRate, relativeToR4, rollingAvg } from "@/lib/rates";
import type { RateCode, RateMode, Series } from "@/lib/types";
import { RATE_CODES } from "@/lib/types";

export interface LadderExplorerProps {
  rates: Record<RateCode, Series>;
  ratesMonthShort: string;
  scoreboardR4: number;
  lfsMonthShort: string;
}

type PendingFocus =
  { kind: "row"; code: RateCode } | { kind: "step"; step: number } | null;

const MAX_SCALE = 10;
const MODE_OPTIONS: ReadonlyArray<{ value: RateMode; label: string }> = [
  { value: "avg12", label: "12-month average" },
  { value: "latest", label: "Latest month" },
];

function isNarrowViewport(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 1000px)").matches
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function periodLabel(asOf: string, mode: RateMode): string {
  return mode === "avg12"
    ? `12-month average to ${monthLong(asOf)} · unadjusted`
    : `Latest month · ${monthLong(asOf)} · raw, unadjusted`;
}

function statusFor(
  code: RateCode,
  mode: RateMode,
  rates: Record<RateCode, Series>,
): string {
  const meta = RATE_META[code];
  const { value, asOf } = getRate(rates[code], mode);
  const spokenPeriod = periodLabel(asOf, mode);
  return `${code}, ${meta.name}: ${value.toFixed(1)} percent, ${spokenPeriod.charAt(0).toLowerCase()}${spokenPeriod.slice(1)}.`;
}

function basisNote(
  mode: RateMode,
  ratesMonthShort: string,
  scoreboardR4: number,
  lfsMonthShort: string,
): string {
  const sa = `${scoreboardR4.toFixed(1)}%`;
  if (mode === "avg12") {
    return `Trailing 12-month average to ${ratesMonthShort}. R1–R8 are published without seasonal adjustment, so averaging 12 months compares like with like. These values are unadjusted and differ from the scoreboard’s seasonally adjusted R4 of ${sa} (${lfsMonthShort}).`;
  }
  return `Latest month: ${ratesMonthShort} — raw and not seasonally adjusted. Seasonal swings can move one month by several tenths; switch to the 12-month average for trend. The scoreboard’s R4 is ${sa} (${lfsMonthShort}, seasonally adjusted).`;
}

export function LadderExplorer({
  rates,
  ratesMonthShort,
  scoreboardR4,
  lfsMonthShort,
}: LadderExplorerProps) {
  const [mode, setMode] = useState<RateMode>("avg12");
  const [selected, setSelected] = useState<RateCode>("R4");
  const [status, setStatus] = useState(() => statusFor("R4", "avg12", rates));
  const [pendingFocus, setPendingFocus] = useState<PendingFocus>(null);
  const detailRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Partial<Record<RateCode, HTMLButtonElement | null>>>(
    {},
  );

  useEffect(() => {
    if (!pendingFocus) return;
    if (pendingFocus.kind === "row") {
      rowRefs.current[pendingFocus.code]?.focus({ preventScroll: true });
    } else {
      detailRef.current
        ?.querySelector<HTMLButtonElement>(
          `[data-rate-step="${pendingFocus.step}"]`,
        )
        ?.focus({ preventScroll: true });
    }
    setPendingFocus(null);
  }, [pendingFocus]);

  function scrollToDetail(focusDetail: boolean) {
    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
      if (focusDetail) detailRef.current?.focus({ preventScroll: true });
    }, 30);
  }

  function selectRate(code: RateCode, nextMode: RateMode = mode) {
    setSelected(code);
    setStatus(statusFor(code, nextMode, rates));
  }

  function handleRowClick(
    event: MouseEvent<HTMLButtonElement>,
    code: RateCode,
  ) {
    const keyboard = event.detail === 0;
    selectRate(code);
    if (isNarrowViewport()) scrollToDetail(keyboard);
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    code: RateCode,
  ) {
    const current = RATE_CODES.indexOf(code);
    if (current < 0) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft")
      nextIndex = (current - 1 + RATE_CODES.length) % RATE_CODES.length;
    if (event.key === "ArrowDown" || event.key === "ArrowRight")
      nextIndex = (current + 1) % RATE_CODES.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = RATE_CODES.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextCode = RATE_CODES[nextIndex];
    if (!nextCode) return;
    selectRate(nextCode);
    setPendingFocus({ kind: "row", code: nextCode });
  }

  function handleModeChange(nextMode: RateMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    setStatus(statusFor(selected, nextMode, rates));
  }

  function stepRate(step: number) {
    const index = RATE_CODES.indexOf(selected);
    const nextCode =
      RATE_CODES[(index + step + RATE_CODES.length) % RATE_CODES.length];
    if (!nextCode) return;
    selectRate(nextCode);
    setPendingFocus({ kind: "step", step });
  }

  function backToList() {
    const list = listRef.current;
    if (!list) return;
    list.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
    rowRefs.current[selected]?.focus({ preventScroll: true });
  }

  const meta = RATE_META[selected];
  const current = getRate(rates[selected], mode);
  const r4 = getRate(rates.R4, mode).value;
  const relative = relativeToR4(selected, current.value, r4);
  const raw = rates[selected];
  const sparkValues = (mode === "avg12" ? rollingAvg(raw) : raw).map(
    (point) => point[1],
  );
  const period = periodLabel(current.asOf, mode);
  const selectedIndex = RATE_CODES.indexOf(selected);
  const prevCode =
    RATE_CODES[(selectedIndex - 1 + RATE_CODES.length) % RATE_CODES.length] ??
    "R8";
  const nextCode = RATE_CODES[(selectedIndex + 1) % RATE_CODES.length] ?? "R1";
  const lastDate = raw[raw.length - 1]?.[0] ?? "";

  return (
    <>
      <div className="ladder-toolbar">
        <SegmentedToggle
          value={mode}
          options={MODE_OPTIONS}
          onChange={handleModeChange}
          ariaLabel="Choose time basis for the rates"
        />
        <p className="toolbar-note" id="rate-basis-note">
          {basisNote(mode, ratesMonthShort, scoreboardR4, lfsMonthShort)}
        </p>
      </div>

      <div className="ladder-grid">
        <div
          className="rate-list"
          id="rate-list"
          role="radiogroup"
          aria-label="Supplementary unemployment rates R1 through R8"
          ref={listRef}
        >
          {RATE_CODES.map((code) => {
            const rateMeta = RATE_META[code];
            const { value } = getRate(rates[code], mode);
            const width = clamp((value / MAX_SCALE) * 100, 0, 100);
            const active = code === selected;
            return (
              <button
                key={code}
                ref={(node) => {
                  rowRefs.current[code] = node;
                }}
                type="button"
                className={`rate-row${active ? " is-active" : ""}`}
                data-code={code}
                data-family={rateMeta.family}
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                style={{ "--bar-color": rateMeta.color } as CSSProperties}
                onClick={(event) => handleRowClick(event, code)}
                onKeyDown={(event) => handleRowKeyDown(event, code)}
              >
                <span className="rate-code">{code}</span>
                <span className="rate-main">
                  <span className="rate-name">{rateMeta.short}</span>
                  <span className="rate-sub">{rateMeta.sub}</span>
                  <span className="rate-track">
                    <span
                      className="rate-bar"
                      style={{ width: `${width.toFixed(1)}%` }}
                    />
                  </span>
                </span>
                <span className="rate-value">
                  {value.toFixed(1)}
                  <small>%</small>
                </span>
              </button>
            );
          })}
        </div>

        <aside
          className="rate-detail"
          id="rate-detail"
          tabIndex={-1}
          aria-label="Selected rate details"
          data-family={meta.family}
          data-selected-rate={selected}
          ref={detailRef}
        >
          <div className="detail-nav" aria-label="Browse rungs">
            <button
              type="button"
              className="detail-nav-btn"
              data-rate-step="-1"
              aria-label={`Previous rung, ${prevCode}`}
              onClick={() => stepRate(-1)}
            >
              ← {prevCode}
            </button>
            <button
              type="button"
              className="detail-nav-btn detail-nav-back"
              data-rate-back=""
              aria-label="Back to all rungs"
              onClick={backToList}
            >
              All rungs
            </button>
            <button
              type="button"
              className="detail-nav-btn"
              data-rate-step="1"
              aria-label={`Next rung, ${nextCode}`}
              onClick={() => stepRate(1)}
            >
              {nextCode} →
            </button>
          </div>
          <div className="detail-kicker">
            <span className="detail-code">{selected}</span>
            <span className="detail-family">{meta.familyLabel}</span>
          </div>
          <div className="detail-value">
            {current.value.toFixed(1)}
            <small>%</small>
          </div>
          <div className="detail-period">{period}</div>
          <h3 className="detail-name">{meta.name}</h3>
          <p className="detail-desc">{meta.desc}</p>
          <div className="detail-chips">
            {meta.chips.map((chip) => (
              <span key={chip} className="detail-chip">
                {chip}
              </span>
            ))}
          </div>
          <div className="detail-relative">
            <span className="relative-num">{relative.num}</span>
            <span className="relative-label">{relative.label}</span>
          </div>
          <div className="detail-spark">
            <Sparkline
              values={sparkValues}
              color={meta.color}
              width={400}
              height={110}
              padTop={9}
              padBottom={7}
              strokeWidth={2.2}
              dotStroke="#14201a"
              fillOpacity={0.17}
              minRange={0.3}
              preserveAspectRatio="xMidYMid meet"
            />
            <div className="detail-spark-label">
              <span>
                {mode === "avg12" ? "12-month average" : "Raw monthly"}
              </span>
              <span>1997 – {monthShort(lastDate)}</span>
            </div>
          </div>
        </aside>
      </div>
      <LiveStatus id="rate-status" message={status} />
    </>
  );
}
