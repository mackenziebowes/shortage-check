import { useState } from "react";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { buildR5Model, type R5ScopeKey } from "@/lib/questions";
import type { QuestionsData } from "@/lib/types";

const SCOPE_OPTIONS: ReadonlyArray<{ value: R5ScopeKey; label: string }> = [
  { value: "25_54", label: "25–54" },
  { value: "15_plus", label: "15+" },
];

export function R5Block({ data }: { data: QuestionsData }) {
  const [scopeKey, setScopeKey] = useState<R5ScopeKey>("25_54");
  const pumf = data.pumf_r5;
  const model = buildR5Model(data, scopeKey);
  if (!model || !pumf) return null;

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
              <span>{model.monthShort} · single month · derived</span>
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
                R4 and R5 unemployment rates by immigrant status,{" "}
                {model.monthShort}, {model.scopeLabel}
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
                {model.rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    <td>{row.r4Label}</td>
                    <td>{row.r5Label}</td>
                    <td>{row.deltaLabel}</td>
                    <td>
                      {row.isBase ? (
                        "—"
                      ) : (
                        <>
                          <strong>+{row.gapR4Label}</strong> / +{row.gapR5Label}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="q-footnote" id="q-r5-note">
            Rounded to one decimal; indicative estimates. Ages{" "}
            {model.scopeLabel} · {model.monthShort} only · unadjusted · weighted
            with FINALWT. R4 = unemployed ÷ labour force; R5 = (unemployed +
            discouraged) ÷ (labour force + discouraged). Derived point estimates
            ({model.scopeLabel}, landed ≤10 vs non-immigrant): R4 gap{" "}
            {model.gapR4Exact} pts → R5 gap {model.gapR5Exact} pts. Weighted
            totals (15+): R4 {model.weightedR4Label} → published{" "}
            {model.publishedR4Label}; R5 {model.weightedR5Label} → published{" "}
            {model.publishedR5Label}.
          </p>
        </div>
        <aside className="q-card q-takeaway">
          <span className="q-tag">The answer · indicative</span>
          <div className="q-big-stat">
            +{model.gapR4Short}
            <span className="q-big-unit">pts</span>
          </div>
          <p className="q-big-caption">
            R4 gap for landed ≤10 years vs non-immigrants, ages 25–54 (derived
            point estimate {model.gapR4Exact}). On R5 the gap is about{" "}
            <strong>+{model.gapR5Short} pts</strong> — essentially unchanged.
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
        residents; about {model.nonImmigrantPopulationLabel} aged 15+) — not
        table 14-10-0471-01’s ≤5 / &gt;5–10 / &gt;10 / born-in-Canada categories
        (born in Canada ≈ {model.bornCanadaPopulationLabel}). The PUMF is one
        unadjusted month ({model.monthShort}); table 14-10-0471-01 is a
        three-month average. <strong>Fragility:</strong> ages 25–54 have only{" "}
        {model.sampleLabel} unweighted discouraged searchers (landed ≤10 /
        &gt;10 / non-immigrant); the two immigrant cells are weighted{" "}
        {model.discouragedLe10Label} and {model.discouragedGt10Label}, below
        StatCan’s 1,500 suppression threshold for Canada. The R5−R4 increments
        for the immigrant groups are under 0.1 point, so do not compare
        discouragement across groups. Approximate R4 SEs for 25–54 are about
        ±0.5 pp (≤10), ±0.4 pp (&gt;10) and ±0.16 pp (non-immigrant); the ≤10 vs
        &gt;10 single-month PUMF difference is only about 1.8 SE and not clearly
        distinguishable. Weighted totals are solid: R4 {model.weightedR4Label} →
        published {model.publishedR4Label}; R5 {model.weightedR5Label} →
        published {model.publishedR5Label}.
      </div>
    </div>
  );
}
