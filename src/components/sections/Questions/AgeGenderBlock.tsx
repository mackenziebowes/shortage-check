import { buildAgeGenderModel } from "@/lib/questions";
import type { QuestionsData } from "@/lib/types";

export function AgeGenderBlock({ data }: { data: QuestionsData }) {
  const model = buildAgeGenderModel(data);

  return (
    <div className="q-block" id="q-slack">
      <div className="q-block-head">
        <p className="q-kicker">Who bears the slack?</p>
        <h3>
          Young workers carry the highest rate.{" "}
          <em>Older and women’s gaps look different.</em>
        </h3>
        <p className="q-dek">
          Unemployment, employment and participation rates tell different
          stories for different groups. Read each on its own terms — and do not
          read low unemployment as full inclusion or high unemployment as proof
          of exclusion.
        </p>
      </div>
      <div className="q-card q-age-card">
        <div className="q-card-head">
          <span>Age groups, Canada, total gender</span>
          <span>R4 / R8 · 12-mo avg {model.windowLabel}</span>
        </div>
        <div className="q-age-grid" id="q-age-grid">
          {model.groups.map((group) => (
            <article className="q-age-tile" key={group.key}>
              <div className="q-age-head">
                <span className="q-age-label">{group.label}</span>
                <span className="q-age-tag">{group.short}</span>
              </div>
              <div className="q-age-rates">
                <div>
                  <span className="q-age-metric">R4 official</span>
                  <strong className="q-num-r4">{group.r4Label}</strong>
                </div>
                <div>
                  <span className="q-age-metric">R8 broadest</span>
                  <strong className="q-num-r8">{group.r8Label}</strong>
                </div>
              </div>
              <div className="q-age-bars" aria-hidden="true">
                <div className="q-age-bar-row">
                  <span>R4</span>
                  <span className="q-age-bar-track">
                    <span
                      className="q-age-bar-fill q-age-bar-fill--r4"
                      style={{ width: `${group.r4WidthPct}%` }}
                    />
                  </span>
                </div>
                <div className="q-age-bar-row">
                  <span>R8</span>
                  <span className="q-age-bar-track">
                    <span
                      className="q-age-bar-fill q-age-bar-fill--r8"
                      style={{ width: `${group.r8WidthPct}%` }}
                    />
                  </span>
                </div>
              </div>
              <dl className="q-age-facts">
                <div>
                  <dt>Employment rate</dt>
                  <dd>{group.employmentLabel}</dd>
                </div>
                <div>
                  <dt>Participation</dt>
                  <dd>{group.participationLabel}</dd>
                </div>
              </dl>
              <p className="q-age-note">{group.note}</p>
            </article>
          ))}
        </div>
        <p className="q-footnote">
          R1/R4/R8: trailing 12-month averages {model.windowLabel} of unadjusted
          monthly rates (table 14-10-0077-01). Employment and participation:
          three-month moving average ending {model.monthShort} (
          {model.employmentWindowLabel}), unadjusted, total population (table
          14-10-0471-01). For comparison, ages 55–64 had an employment rate of{" "}
          {model.olderSeasonallyAdjustedLabel} seasonally adjusted (
          {model.olderUnadjustedLabel} unadjusted) in {model.genderMonthShort}{" "}
          (table 14-10-0287-01). The 55+ rate largely reflects the retired 65+
          share; it is not a measure of exclusion alone.
        </p>
      </div>
      <div className="q-card q-gender-card">
        <div className="q-card-head">
          <span>Women+ vs Men+ · ages 25–54</span>
          <span>Seasonally adjusted · {model.genderMonthShort}</span>
        </div>
        <div id="q-gender-panel" className="q-gender-panel">
          <div
            className="q-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Women+ and Men+ unemployment, employment and participation rates, ages 25–54"
          >
            <table className="q-table q-gender-table">
              <caption className="sr-only">
                Women+ and Men+ labour market rates, ages 25–54,{" "}
                {model.genderMonthShort}, seasonally adjusted
              </caption>
              <thead>
                <tr>
                  <th scope="col">25–54, seasonally adjusted</th>
                  <th scope="col">Women+</th>
                  <th scope="col">Men+</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Unemployment rate</th>
                  <td>{model.women.unemploymentLabel}</td>
                  <td>{model.men.unemploymentLabel}</td>
                </tr>
                <tr>
                  <th scope="row">Employment rate</th>
                  <td>{model.women.employmentLabel}</td>
                  <td>{model.men.employmentLabel}</td>
                </tr>
                <tr>
                  <th scope="row">Participation rate</th>
                  <td>{model.women.participationLabel}</td>
                  <td>{model.men.participationLabel}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="q-footnote">
          Table 14-10-0287-01, seasonally adjusted {model.genderMonthShort}. The
          0.2-point unemployment difference ({model.women.unemploymentLabel} vs{" "}
          {model.men.unemploymentLabel}) is within sampling error; the larger
          gaps are in participation and employment. These crude aggregates do
          not adjust for age, education, occupation, hours or caregiving, and do
          not measure discrimination — they describe differences, not causes.
        </p>
      </div>
    </div>
  );
}
