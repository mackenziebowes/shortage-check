import { type KeyboardEvent, useRef, useState } from "react";
import { clamp, formatInt, formatWage, signedPoints } from "@/lib/format";
import type { IndustryModel, SectorView } from "@/lib/site";

export interface IndustryExplorerProps {
  model: IndustryModel;
  quarter: string;
}

const MAX_SCALE = 6;
const ARROW_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

export function IndustryExplorer({ model, quarter }: IndustryExplorerProps) {
  const [selectedCode, setSelectedCode] = useState(model.rows[0]?.code ?? "");
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const selected =
    model.rows.find((row) => row.code === selectedCode) ?? model.rows[0];

  function select(code: string, focus = false) {
    setSelectedCode(code);
    if (focus) rowRefs.current[code]?.focus({ preventScroll: true });
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    code: string,
  ) {
    if (!ARROW_KEYS.has(event.key)) return;
    const index = model.rows.findIndex((row) => row.code === code);
    if (index < 0) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft")
      nextIndex = (index - 1 + model.rows.length) % model.rows.length;
    if (event.key === "ArrowDown" || event.key === "ArrowRight")
      nextIndex = (index + 1) % model.rows.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = model.rows.length - 1;
    const next = model.rows[nextIndex];
    if (next) select(next.code, true);
  }

  const lineLeft = `${((model.totalRate / MAX_SCALE) * 100).toFixed(2)}%`;

  function pctWidth(rate: number): string {
    return `${clamp((rate / MAX_SCALE) * 100, 0, 100).toFixed(1)}%`;
  }

  function callout(
    card: SectorView,
    kicker: string,
    body: string,
    red = false,
  ) {
    return (
      <div className={`callout-card${red ? " callout-card--red" : ""}`}>
        <span className="callout-kicker">{kicker}</span>
        <h3>{card.fullName}</h3>
        <div className="callout-big">
          {kicker === "Most open jobs"
            ? formatInt(card.vacancies)
            : card.vacancyRate.toFixed(1)}
          {kicker === "Most open jobs" ? null : <span>%</span>}
        </div>
        <p>{body}</p>
      </div>
    );
  }

  const topWageComparison =
    model.top.wage < model.totalWage
      ? `below the all-industries average of ${formatWage(model.totalWage)}`
      : `against an all-industries average of ${formatWage(model.totalWage)}`;

  return (
    <div className="industry-grid">
      <div className="industry-chart-card">
        <div className="list-head">
          <span>Job vacancy rate by industry</span>
          <span className="list-head-date">{quarter} · Canada</span>
        </div>
        <div
          className="industry-list"
          id="sector-list"
          role="radiogroup"
          aria-label="Job vacancy rate by industry, highest to lowest"
        >
          {model.rows.map((row) => {
            const active = row.code === selectedCode;
            return (
              <button
                key={row.code}
                ref={(node) => {
                  rowRefs.current[row.code] = node;
                }}
                type="button"
                className={`sector-row${row.aboveTotal ? " is-above" : ""}${active ? " is-selected" : ""}`}
                data-code={row.code}
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                onClick={() => select(row.code)}
                onKeyDown={(event) => handleKeyDown(event, row.code)}
              >
                <span className="sector-name">{row.shortName}</span>
                <span className="sector-track">
                  <span
                    className="sector-bar"
                    style={{ width: pctWidth(row.vacancyRate) }}
                  />
                  <span className="sector-line" style={{ left: lineLeft }} />
                </span>
                <span className="sector-value">
                  {row.vacancyRate.toFixed(1)}%
                </span>
              </button>
            );
          })}
        </div>
        {selected ? (
          <div
            className="sector-readout"
            id="sector-readout"
            aria-live="polite"
          >
            <div className="sector-readout-head">
              <span className="callout-kicker">Selected industry</span>
              <strong>{selected.fullName}</strong>
            </div>
            <div className="sector-readout-grid">
              <span>
                <small>Vacancy rate</small>
                <strong>{selected.vacancyRate.toFixed(1)}%</strong>
              </span>
              <span>
                <small>Open jobs</small>
                <strong>{formatInt(selected.vacancies)}</strong>
              </span>
              <span>
                <small>Offered wage</small>
                <strong>{formatWage(selected.wage)}</strong>
              </span>
              <span>
                <small>vs. {model.totalRate.toFixed(1)}% all-industries</small>
                <strong>
                  {signedPoints(selected.vacancyRate - model.totalRate)}
                </strong>
              </span>
            </div>
          </div>
        ) : null}
        <p className="list-foot">
          <span
            className="mini-line-sample mini-line-sample--dark"
            aria-hidden="true"
          />{" "}
          Dashed mark = all-industries rate ({model.totalRate.toFixed(1)}%).
          Select any industry for open jobs and offered wage. Vacancy rate = job
          vacancies ÷ (job vacancies + payroll employees). Quarterly,
          unadjusted.
        </p>
      </div>

      <aside className="industry-aside" id="industry-aside">
        {callout(
          model.top,
          "Highest vacancy rate",
          `${formatInt(model.top.vacancies)} open jobs · offered wage ${formatWage(model.top.wage)}, ${topWageComparison}.`,
          true,
        )}
        {callout(
          model.mostVacancies,
          "Most open jobs",
          `${model.mostVacancies.vacancyRate.toFixed(1)}% vacancy rate · offered wage ${formatWage(model.mostVacancies.wage)}. A staffing problem worth taking seriously.`,
        )}
        {callout(
          model.lowest,
          "Lowest vacancy rate",
          `${formatInt(model.lowest.vacancies)} open jobs · offered wage ${formatWage(model.lowest.wage)} · ${quarter}, unadjusted.`,
        )}
        <p className="aside-note">
          High vacancies in a low-wage industry can be a pay problem wearing a
          shortage costume. High vacancies in health care are a different,
          harder problem. Neither is a national labour shortage.
        </p>
      </aside>
    </div>
  );
}
