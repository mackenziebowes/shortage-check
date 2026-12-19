import { pct1 } from "@/lib/format";
import { buildLandingModel } from "@/lib/questions";
import type { QuestionsData } from "@/lib/types";

export function LandingBlock({ data }: { data: QuestionsData }) {
  const imm = data.immigrant_landing;
  const model = buildLandingModel(data);
  const landed = imm.aggregates.landed_all.rates;
  const bornAgg = imm.aggregates.born_canada.rates;
  const landedShare = imm.age_shares_15_plus.landed_all ?? {};
  const bornShare = imm.age_shares_15_plus.born_canada ?? {};
  const std = imm.standardized_15_plus;

  return (
    <div className="q-block" id="q-landing">
      <div className="q-block-head">
        <p className="q-kicker">
          Immigrant unemployment by years since landing · ages 25–54
        </p>
        <h3>
          The gap is smaller for established immigrants —{" "}
          <em>it does not vanish.</em>
        </h3>
        <p className="q-dek">
          Unemployment rate by immigrant status, ages 25–54, three-month moving
          average ending {model.monthShort} ({model.windowLabel}), unadjusted,
          Canada excluding territories (table 14-10-0471-01). Recent arrivals
          have the highest rate; the gap narrows for established immigrants but
          remains above the Canadian-born rate. This is a cross-sectional
          snapshot of different arrival cohorts, not the same people followed
          over time.
        </p>
      </div>
      <div className="q-two-col q-landing-grid">
        <div className="q-card q-bars-card">
          <div className="q-card-head">
            <span>Unemployment rate · ages 25–54</span>
            <span>3-mo avg ending {model.monthShort} · unadjusted</span>
          </div>
          <div
            className="q-bars"
            id="q-landing-bars"
            role="img"
            aria-label={model.ariaLabel}
          >
            {model.bars.map((row) => (
              <div className="q-bar-row" key={row.key}>
                <span className="q-bar-label">{row.short}</span>
                <span className="q-bar-track" aria-hidden="true">
                  <span
                    className={`q-bar-fill ${row.fillClass}`}
                    style={{ width: `${row.widthPct}%` }}
                  />
                </span>
                <span className="q-bar-value">
                  {row.valueLabel}
                  <small>{row.note}</small>
                </span>
              </div>
            ))}
          </div>
          <p className="q-footnote">
            Compared with Canadian-born workers, unemployment is{" "}
            <strong>+{model.gaps.landed_le_5} pts</strong> higher for recent
            immigrants (≤5 years),{" "}
            <strong>+{model.gaps.landed_5_10} pts</strong> at 5–10 years and{" "}
            <strong>+{model.gaps.landed_gt_10} pts</strong> after 10 years.
            Three-month moving average ending {model.monthShort} (
            {model.windowLabel}), unadjusted, Canada excluding territories.
          </p>
        </div>

        <div className="q-card q-context-card">
          <div className="q-card-head">
            <span>Age composition changes the headline</span>
            <span>Landed vs born in Canada · 15+ / 25–54</span>
          </div>
          <div
            className="q-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Employment rate by age, landed immigrants and born in Canada"
          >
            <table className="q-table q-context-table">
              <caption className="sr-only">
                Employment rates of landed immigrants and Canadian-born workers,
                15+ and 25–54
              </caption>
              <thead>
                <tr>
                  <th scope="col">Employment rate</th>
                  <th scope="col">15+</th>
                  <th scope="col">25–54</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Landed immigrants</th>
                  <td>{pct1(landed["15_plus"].employment)}</td>
                  <td>
                    <strong>{pct1(landed["25_54"].employment)}</strong>
                  </td>
                </tr>
                <tr>
                  <th scope="row">Born in Canada</th>
                  <td>{pct1(bornAgg["15_plus"].employment)}</td>
                  <td>
                    <strong>{pct1(bornAgg["25_54"].employment)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="q-callout">
            At 15+, landed immigrants have a <strong>higher</strong> employment
            rate than Canadian-born workers (
            {pct1(landed["15_plus"].employment)} vs{" "}
            {pct1(bornAgg["15_plus"].employment)}) — because they are
            concentrated in prime working age ({pct1(landedShare["25_54"] ?? 0)}{" "}
            aged 25–54 vs {pct1(bornShare["25_54"] ?? 0)}; only{" "}
            {pct1(landedShare["15_24"] ?? 0)} aged 15–24 vs{" "}
            {pct1(bornShare["15_24"] ?? 0)}). Standardising to the same age mix
            removes the reversal (about {pct1(std.landed_all.employment)} vs{" "}
            {pct1(std.born_canada.employment)}). At 25–54, landed immigrants
            have lower employment ({pct1(landed["25_54"].employment)} vs{" "}
            {pct1(bornAgg["25_54"].employment)}) and higher unemployment (
            {pct1(landed["25_54"].unemployment)} vs{" "}
            {pct1(bornAgg["25_54"].unemployment)}). About{" "}
            {model.outsidePopulationLabel} people aged 15+ (
            {pct1(imm.outside_comparison_groups.share_15_plus)}) are neither
            landed immigrants nor born in Canada and sit outside both comparison
            groups.
          </p>
        </div>
      </div>
    </div>
  );
}
