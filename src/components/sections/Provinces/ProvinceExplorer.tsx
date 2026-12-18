import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { ProvinceSpark } from "@/components/charts/ProvinceSpark/ProvinceSpark";
import { clamp, monthShort } from "@/lib/format";
import { type ProvinceModel, provinceOrder } from "@/lib/site";

export interface ProvinceExplorerProps {
  provinces: ProvinceModel[];
  initialGeo?: string;
}

const PROVINCE_MAX = 4.6;

function statusFor(model: ProvinceModel): string {
  return `${model.isCanada ? "Canada" : model.geo}: ${model.ratio.toFixed(2)} unemployed people per open job, ${model.ratioMonthShort}. Official rate ${model.r4.value.toFixed(1)} percent, R8 12-month average ${model.r8.avg.toFixed(1)} percent, vacancy rate ${model.jv.rate.toFixed(1)} percent.`;
}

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

export function ProvinceExplorer({
  provinces,
  initialGeo = "Canada",
}: ProvinceExplorerProps) {
  const ordered = provinceOrder(provinces);
  const initialModel =
    provinces.find((model) => model.geo === initialGeo) ?? provinces[0];
  const [selected, setSelected] = useState(initialModel?.geo ?? "Canada");
  const [status, setStatus] = useState(() =>
    initialModel ? statusFor(initialModel) : "",
  );
  const [pendingFocus, setPendingFocus] = useState<
    { kind: "row"; geo: string } | { kind: "step"; step: number } | null
  >(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const current =
    provinces.find((model) => model.geo === selected) ?? initialModel;
  const currentIndex = ordered.findIndex((model) => model.geo === selected);
  const prevModel =
    ordered[(currentIndex - 1 + ordered.length) % ordered.length];
  const nextModel = ordered[(currentIndex + 1) % ordered.length];

  useEffect(() => {
    if (!pendingFocus) return;
    if (pendingFocus.kind === "row") {
      rowRefs.current[pendingFocus.geo]?.focus({ preventScroll: true });
    } else {
      detailRef.current
        ?.querySelector<HTMLButtonElement>(
          `[data-prov-step="${pendingFocus.step}"]`,
        )
        ?.focus({ preventScroll: true });
    }
    setPendingFocus(null);
  }, [pendingFocus]);

  function select(
    geo: string,
    options: {
      scroll?: boolean;
      focusDetail?: boolean;
      focusStep?: number;
    } = {},
  ) {
    const model = provinces.find((item) => item.geo === geo);
    if (!model) return;
    setSelected(geo);
    setStatus(statusFor(model));
    if (options.focusStep !== undefined)
      setPendingFocus({ kind: "step", step: options.focusStep });
    if (options.scroll && isNarrowViewport()) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
        if (options.focusDetail)
          detailRef.current?.focus({ preventScroll: true });
      }, 30);
    }
  }

  function handleRowClick(event: MouseEvent<HTMLButtonElement>, geo: string) {
    select(geo, { scroll: true, focusDetail: event.detail === 0 });
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    geo: string,
  ) {
    const index = ordered.findIndex((model) => model.geo === geo);
    let nextIndex: number | null = null;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft")
      nextIndex = (index - 1 + ordered.length) % ordered.length;
    if (event.key === "ArrowDown" || event.key === "ArrowRight")
      nextIndex = (index + 1) % ordered.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = ordered.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextModel = ordered[nextIndex];
    if (!nextModel) return;
    select(nextModel.geo);
    setPendingFocus({ kind: "row", geo: nextModel.geo });
  }

  function backToList() {
    listRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
    rowRefs.current[selected]?.focus({ preventScroll: true });
  }

  function step(delta: number) {
    const target = delta < 0 ? prevModel : nextModel;
    if (!target) return;
    select(target.geo, { focusStep: delta });
  }

  if (!current) return null;
  const belowText =
    current.monthsBelow === 0
      ? "none"
      : `${current.monthsBelow} month${current.monthsBelow === 1 ? "" : "s"}`;

  return (
    <>
      <div className="province-grid">
        <div className="province-list-card">
          <div className="list-head">
            <span>Unemployed people per open job</span>
            <span className="list-head-date">{current.ratioMonthShort}</span>
          </div>
          <div
            className="province-list"
            id="province-list"
            role="radiogroup"
            aria-label="Provinces ranked by unemployed people per open job"
            ref={listRef}
          >
            {ordered.map((model) => {
              const active = model.geo === selected;
              const width = clamp((model.ratio / PROVINCE_MAX) * 100, 0, 100);
              return (
                <button
                  key={model.geo}
                  ref={(node) => {
                    rowRefs.current[model.geo] = node;
                  }}
                  type="button"
                  className={`prov-row${active ? " is-active" : ""}`}
                  data-geo={model.geo}
                  role="radio"
                  aria-checked={active}
                  tabIndex={active ? 0 : -1}
                  onClick={(event) => handleRowClick(event, model.geo)}
                  onKeyDown={(event) => handleRowKeyDown(event, model.geo)}
                >
                  <span className="prov-row-name">{model.geo}</span>
                  <span className="prov-track">
                    <span
                      className="prov-bar"
                      style={{ width: `${width.toFixed(1)}%` }}
                    />
                    <span
                      className="prov-track-line"
                      style={{
                        left: `${((1 / PROVINCE_MAX) * 100).toFixed(2)}%`,
                      }}
                    />
                  </span>
                  <span className="prov-value">{model.ratio.toFixed(2)}</span>
                </button>
              );
            })}
          </div>
          <p className="list-foot">
            <span className="mini-line-sample" aria-hidden="true" /> Dashed mark
            = 1.0, where open jobs equal unemployed people. Prince Edward
            Island’s monthly estimates are small and volatile.
          </p>
        </div>

        <aside
          className="province-detail"
          id="province-detail"
          tabIndex={-1}
          aria-label="Selected province details"
          data-selected-province={current.geo}
          ref={detailRef}
        >
          <div className="detail-nav" aria-label="Browse provinces">
            <button
              type="button"
              className="detail-nav-btn"
              data-prov-step="-1"
              aria-label={`Previous: ${prevModel?.geo ?? ""}`}
              onClick={() => step(-1)}
            >
              ← Previous
            </button>
            <button
              type="button"
              className="detail-nav-btn detail-nav-back"
              data-prov-back=""
              aria-label="Back to all provinces"
              onClick={backToList}
            >
              All provinces
            </button>
            <button
              type="button"
              className="detail-nav-btn"
              data-prov-step="1"
              aria-label={`Next: ${nextModel?.geo ?? ""}`}
              onClick={() => step(1)}
            >
              Next →
            </button>
          </div>
          <div className="prov-kicker">
            <span>
              {current.isCanada
                ? "Canada · national benchmark"
                : "Province · selected"}
            </span>
            <span className="tag">{current.ratioMonthShort}</span>
          </div>
          <h3 className="prov-name">{current.geo}</h3>
          <div className="prov-ratio-line">
            <span className="prov-ratio">{current.ratio.toFixed(2)}</span>
            <span className="prov-ratio-unit">
              unemployed people
              <br />
              per open job
            </span>
          </div>
          <p className="prov-compare">
            <strong>{current.compareLead}</strong> {current.compareTail}
          </p>
          <div className="prov-stats">
            <div className="prov-stat">
              <span className="prov-stat-value">
                {current.r4.value.toFixed(1)}%
              </span>
              <span className="prov-stat-label">
                R4 official
                <br />
                {current.r4.monthShort} · seasonally adjusted
              </span>
            </div>
            <div className="prov-stat">
              <span className="prov-stat-value">
                {current.r8.avg.toFixed(1)}%
              </span>
              <span className="prov-stat-label">
                R8 broadest
                <br />
                12-mo avg to {current.r8.avgAsOfShort}
              </span>
            </div>
            <div className="prov-stat">
              <span className="prov-stat-value">
                {current.jv.rate.toFixed(1)}%
              </span>
              <span className="prov-stat-label">
                Vacancy rate
                <br />
                {current.jv.monthShort} · SA
              </span>
            </div>
          </div>
          <div className="prov-spark">
            <ProvinceSpark series={current.series} />
            <div className="prov-spark-label">
              <span>Unemployed per open job</span>
              <span>
                2015 –{" "}
                {monthShort(
                  current.series[current.series.length - 1]?.[0] ?? "",
                )}{" "}
                · dashed = 1.0
              </span>
            </div>
          </div>
          <p className="prov-record">
            Lowest since 2015: <strong>{current.low.value.toFixed(2)}</strong> (
            {current.low.monthShort}) · Months below 1.0:{" "}
            <strong>{belowText}</strong> · R8 latest month:{" "}
            <strong>{current.r8.latest.toFixed(1)}%</strong>
          </p>
        </aside>
      </div>
      <p
        className="sr-only"
        id="province-status"
        role="status"
        aria-live="polite"
      >
        {status}
      </p>
    </>
  );
}
