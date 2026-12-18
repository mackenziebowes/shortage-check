import { monthShort, pct1, rangeLabel } from "@/lib/format";
import type { QuestionsData } from "@/lib/types";

export function AgeGenderBlock({ data }: { data: QuestionsData }) {
  const age = data.age_context;
  const gender = data.gender_context;
  const older = age.older_55_64;
  const window = rangeLabel(age.window_start, age.window_end);
  const empWindow = rangeLabel(
    age.employment_window_start,
    age.employment_month,
  );
  const month = monthShort(age.month);
  const gMonth = monthShort(gender.month);
  const max = Math.max(
    ...age.groups.flatMap((group) => [group.r4_avg12, group.r8_avg12]),
    1,
  );
  const scaleMax = max * 1.05;

  function noteFor(key: string): string {
    if (key === "15_24")
      return "Highest unemployment; R8 adds a large involuntary part-time margin.";
    if (key === "25_54")
      return "Lowest unemployment and highest attachment; the core of the labour market.";
    if (key === "55_plus") {
      return older
        ? `Low unemployment, low employment rate: mostly reflects retirees and the 65+ share. For ages 55–64, employment is ${pct1(older.seasonally_adjusted.employment_rate)} (SA; ${pct1(older.unadjusted.employment_rate)} unadjusted).`
        : "Low unemployment, low employment rate: mostly reflects retirees and the 65+ share.";
    }
    return "";
  }

  const women = gender.groups.women;
  const men = gender.groups.men;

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
          <span>R4 / R8 · 12-mo avg {window}</span>
        </div>
        <div className="q-age-grid" id="q-age-grid">
          {age.groups.map((group) => {
            const r4Width = Math.max(
              2,
              (group.r4_avg12 / scaleMax) * 100,
            ).toFixed(1);
            const r8Width = Math.max(
              2,
              (group.r8_avg12 / scaleMax) * 100,
            ).toFixed(1);
            return (
              <article className="q-age-tile" key={group.key}>
                <div className="q-age-head">
                  <span className="q-age-label">{group.label}</span>
                  <span className="q-age-tag">{group.short}</span>
                </div>
                <div className="q-age-rates">
                  <div>
                    <span className="q-age-metric">R4 official</span>
                    <strong className="q-num-r4">{pct1(group.r4_avg12)}</strong>
                  </div>
                  <div>
                    <span className="q-age-metric">R8 broadest</span>
                    <strong className="q-num-r8">{pct1(group.r8_avg12)}</strong>
                  </div>
                </div>
                <div className="q-age-bars" aria-hidden="true">
                  <div className="q-age-bar-row">
                    <span>R4</span>
                    <span className="q-age-bar-track">
                      <span
                        className="q-age-bar-fill q-age-bar-fill--r4"
                        style={{ width: `${r4Width}%` }}
                      />
                    </span>
                  </div>
                  <div className="q-age-bar-row">
                    <span>R8</span>
                    <span className="q-age-bar-track">
                      <span
                        className="q-age-bar-fill q-age-bar-fill--r8"
                        style={{ width: `${r8Width}%` }}
                      />
                    </span>
                  </div>
                </div>
                <dl className="q-age-facts">
                  <div>
                    <dt>Employment rate</dt>
                    <dd>{pct1(group.employment_rate)}</dd>
                  </div>
                  <div>
                    <dt>Participation</dt>
                    <dd>{pct1(group.participation_rate)}</dd>
                  </div>
                </dl>
                <p className="q-age-note">{noteFor(group.key)}</p>
              </article>
            );
          })}
        </div>
        <p className="q-footnote">
          R1/R4/R8: trailing 12-month averages {window} of unadjusted monthly
          rates (table 14-10-0077-01). Employment and participation: three-month
          moving average ending {month} ({empWindow}), unadjusted, total
          population (table 14-10-0471-01). For comparison, ages 55–64 had an
          employment rate of{" "}
          {older ? pct1(older.seasonally_adjusted.employment_rate) : "63.8%"}{" "}
          seasonally adjusted (
          {older ? pct1(older.unadjusted.employment_rate) : "64.0%"} unadjusted)
          in {gMonth} (table 14-10-0287-01). The 55+ rate largely reflects the
          retired 65+ share; it is not a measure of exclusion alone.
        </p>
      </div>
      <div className="q-card q-gender-card">
        <div className="q-card-head">
          <span>Women+ vs Men+ · ages 25–54</span>
          <span>Seasonally adjusted · {gMonth}</span>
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
                Women+ and Men+ labour market rates, ages 25–54, {gMonth},
                seasonally adjusted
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
                  <td>{pct1(women.unemployment_rate)}</td>
                  <td>{pct1(men.unemployment_rate)}</td>
                </tr>
                <tr>
                  <th scope="row">Employment rate</th>
                  <td>{pct1(women.employment_rate)}</td>
                  <td>{pct1(men.employment_rate)}</td>
                </tr>
                <tr>
                  <th scope="row">Participation rate</th>
                  <td>{pct1(women.participation_rate)}</td>
                  <td>{pct1(men.participation_rate)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="q-footnote">
          Table 14-10-0287-01, seasonally adjusted {gMonth}. The 0.2-point
          unemployment difference ({pct1(women.unemployment_rate)} vs{" "}
          {pct1(men.unemployment_rate)}) is within sampling error; the larger
          gaps are in participation and employment. These crude aggregates do
          not adjust for age, education, occupation, hours or caregiving, and do
          not measure discrimination — they describe differences, not causes.
        </p>
      </div>
    </div>
  );
}
