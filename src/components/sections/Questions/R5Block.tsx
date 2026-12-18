import { useState } from "react";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { monthShort, pct1, pct3 } from "@/lib/format";
import type { QuestionsData } from "@/lib/types";

type ScopeKey = "25_54" | "15_plus";

const SCOPE_OPTIONS: ReadonlyArray<{ value: ScopeKey; label: string }> = [
  { value: "25_54", label: "25–54" },
  { value: "15_plus", label: "15+" },
];

export function R5Block({ data }: { data: QuestionsData }) {
  const [scopeKey, setScopeKey] = useState<ScopeKey>("25_54");
  const pumf = data.pumf_r5;
  const why = data.why_r5_moves;
  const imm = data.immigrant_landing;
  if (!pumf || !why) return null;

  const scope = pumf.scopes[scopeKey];
  const check = pumf.published_check;
  const g25 = pumf.scopes["25_54"].groups.landed_le_10;
  if (!g25) return null;
  const month = monthShort(pumf.month);
  const sample25 = ["landed_le_10", "landed_gt_10", "non_immigrant"]
    .map((key) => pumf.scopes["25_54"].groups[key]?.sample.discouraged ?? 0)
    .join(" / ");
  const discLe10 =
    pumf.scopes["25_54"].groups.landed_le_10?.weighted.discouraged ?? 0;
  const discGt10 =
    pumf.scopes["25_54"].groups.landed_gt_10?.weighted.discouraged ?? 0;
  const nonImmPop =
    pumf.scopes["15_plus"].groups.non_immigrant?.weighted.population ?? 0;
  const bornPop = imm.aggregates.born_canada.population_15_plus;
  const millions = (value: number) => {
    const n = value / 1_000_000;
    return `${n >= 10 ? n.toFixed(2) : n.toFixed(1)} million`;
  };

  return (
    <div className="q-block" id="q-r5-imm">
      <div className="q-block-head">
        <p className="q-kicker">
          R5 by immigrant status · derived and indicative (LFS PUMF)
        </p>
        <h3>
          Is the immigrant gap just <em>discouraged searchers?</em>
        </h3>
        <p className="q-dek">
          No — the estimated gap barely changes when discouraged searchers are
          added. But this breakdown is derived and indicative: the
          immigrant-group R5 cells rest on very few respondents, and the PUMF
          categories and single-month window differ from table 14-10-0471-01
          above.
        </p>
      </div>
      <div className="q-two-col q-r5-grid">
        <div className="q-card q-r5-card">
          <div className="q-r5-toolbar">
            <div className="q-card-head">
              <span>R4 vs R5 by immigrant status</span>
              <span>{month} · single month · derived</span>
            </div>
            <SegmentedToggle
              value={scopeKey}
              options={SCOPE_OPTIONS}
              onChange={setScopeKey}
              ariaLabel="Age group for R5 table"
              className="q-toggle"
              itemClassName="q-toggle-btn"
            />
          </div>
          <div
            className="q-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="R4 and R5 by immigrant status, scroll horizontally for more columns"
          >
            <table className="q-table q-r5-table">
              <caption className="sr-only">
                R4 and R5 unemployment rates by immigrant status, {month},{" "}
                {scope.label}
              </caption>
              <thead>
                <tr>
                  <th scope="col">PUMF group</th>
                  <th scope="col">R4</th>
                  <th scope="col">R5</th>
                  <th scope="col">R5 − R4</th>
                  <th scope="col">
                    Gap vs non-immigrant
                    <br />
                    <span className="q-th-sub">R4 / R5</span>
                  </th>
                </tr>
              </thead>
              <tbody id="q-r5-body">
                {pumf.categories.map((category) => {
                  const entry = scope.groups[category.key];
                  if (!entry) return null;
                  const isBase = category.key === "non_immigrant";
                  const delta =
                    entry.r5_minus_r4 > 0 && entry.r5_minus_r4 < 0.1
                      ? "<0.1"
                      : `+${entry.r5_minus_r4.toFixed(1)}`;
                  return (
                    <tr key={category.key}>
                      <th scope="row">{category.label}</th>
                      <td>{pct1(entry.r4)}</td>
                      <td>{pct1(entry.r5)}</td>
                      <td>{delta}</td>
                      <td>
                        {isBase ? (
                          "—"
                        ) : (
                          <>
                            <strong>
                              +{entry.gap_r4_vs_non_immigrant.toFixed(1)}
                            </strong>{" "}
                            / +{entry.gap_r5_vs_non_immigrant.toFixed(1)}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="q-footnote" id="q-r5-note">
            Rounded to one decimal; indicative estimates. Ages {scope.label} ·{" "}
            {month} only · unadjusted · weighted with FINALWT. R4 = unemployed ÷
            labour force; R5 = (unemployed + discouraged) ÷ (labour force +
            discouraged). Derived point estimates ({scope.label}, landed ≤10 vs
            non-immigrant): R4 gap {g25.gap_r4_vs_non_immigrant.toFixed(2)} pts
            → R5 gap {g25.gap_r5_vs_non_immigrant.toFixed(2)} pts. Weighted
            totals (15+): R4 {pct3(check.pumf_weighted_r4_3dp)} → published{" "}
            {pct1(check.r4)}; R5 {pct3(check.pumf_weighted_r5_3dp)} → published{" "}
            {pct1(check.r5)}.
          </p>
        </div>
        <aside className="q-card q-takeaway">
          <span className="q-tag">The answer · indicative</span>
          <div className="q-big-stat">
            +{g25.gap_r4_vs_non_immigrant.toFixed(1)}
            <span className="q-big-unit">pts</span>
          </div>
          <p className="q-big-caption">
            R4 gap for landed ≤10 years vs non-immigrants, ages 25–54 (derived
            point estimate {g25.gap_r4_vs_non_immigrant.toFixed(2)}). On R5 the
            gap is about{" "}
            <strong>+{g25.gap_r5_vs_non_immigrant.toFixed(1)} pts</strong> —
            essentially unchanged.
          </p>
          <p className="q-small">
            R5 barely moves because the group it adds is tiny. The estimated gap
            is already in official unemployment. With only 2 and 4
            discouraged-searcher respondents in the immigrant cells, this PUMF
            cannot reliably measure differences in discouragement between
            groups.
          </p>
        </aside>
      </div>
      <div className="q-caveat">
        <strong>
          Derived, indicative — and not the same as table 14-10-0471-01.
        </strong>{" "}
        R5 by immigrant status is <em>not</em> a published Statistics Canada
        series; it is derived here from the{" "}
        <a href={pumf.source.doi_url} target="_blank" rel="noreferrer">
          LFS public-use microdata file
        </a>{" "}
        ({pumf.source.title}; {pumf.source.doi}), weighted with FINALWT. PUMF
        categories are landed ≤10 years, landed &gt;10 years and{" "}
        <em>non-immigrant</em> (all non-landed persons, including non-permanent
        residents; about {millions(nonImmPop)} aged 15+) — not table
        14-10-0471-01’s ≤5 / &gt;5–10 / &gt;10 / born-in-Canada categories (born
        in Canada ≈ {millions(bornPop)}). The PUMF is one unadjusted month (
        {month}); table 14-10-0471-01 is a three-month average.{" "}
        <strong>Fragility:</strong> ages 25–54 have only {sample25} unweighted
        discouraged searchers (landed ≤10 / &gt;10 / non-immigrant); the two
        immigrant cells are weighted {discLe10.toLocaleString("en-CA")} and{" "}
        {discGt10.toLocaleString("en-CA")}, below StatCan’s 1,500 suppression
        threshold for Canada. The R5−R4 increments for the immigrant groups are
        under 0.1 point, so do not compare discouragement across groups.
        Approximate R4 SEs for 25–54 are about ±0.5 pp (≤10), ±0.4 pp (&gt;10)
        and ±0.16 pp (non-immigrant); the ≤10 vs &gt;10 single-month PUMF
        difference is only about 1.8 SE and not clearly distinguishable.
        Weighted totals are solid: R4 {pct3(check.pumf_weighted_r4_3dp)} →
        published {pct1(check.r4)}; R5 {pct3(check.pumf_weighted_r5_3dp)} →
        published {pct1(check.r5)}.
      </div>
    </div>
  );
}
