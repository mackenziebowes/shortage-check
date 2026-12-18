import { formatInt, monthShort, pct1, pct3 } from "@/lib/format";
import type { QuestionsData } from "@/lib/types";

export function QuestionsQa({ data }: { data: QuestionsData }) {
  const imm = data.immigrant_landing;
  const groups = Object.fromEntries(
    imm.groups.map((group) => [group.key, group]),
  );
  const landed = imm.aggregates.landed_all.rates;
  const bornAgg = imm.aggregates.born_canada.rates;
  const std = imm.standardized_15_plus;
  const ageGroups = Object.fromEntries(
    data.age_context.groups.map((group) => [group.key, group]),
  );
  const older = data.age_context.older_55_64;
  const women = data.gender_context.groups.women;
  const men = data.gender_context.groups.men;
  const pumf = data.pumf_r5;
  const why = data.why_r5_moves;
  const g25 = pumf?.scopes["25_54"].groups.landed_le_10;
  const g2510 = pumf?.scopes["25_54"].groups.landed_gt_10;
  const nonImm = pumf?.scopes["25_54"].groups.non_immigrant;
  const check = pumf?.published_check;
  const month = monthShort(imm.month);

  return (
    <div className="q-block q-qa-block" id="q-qa">
      <div className="q-block-head">
        <p className="q-kicker">Questions we checked</p>
        <h3>
          Short answers, <em>with the caveats attached.</em>
        </h3>
      </div>
      <div className="q-qa-grid">
        <article className="q-qa">
          <h4>Is there an R9?</h4>
          <p>
            No. Statistics Canada’s Classification of Supplementary Unemployment
            Rates runs from R1 to R8; there is no R9 labour-force measure. R4 is
            the official rate and R8 is the broadest.{" "}
            <a href="#ladder">Back to the ladder</a>.
          </p>
        </article>
        <article className="q-qa">
          <h4>Is the immigrant gap just discouraged searchers?</h4>
          <p>
            The estimated gap barely changes. For landed immigrants aged 25–54
            who arrived within 10 years, the gap vs non-immigrants is about{" "}
            <strong>
              +{g25?.gap_r4_vs_non_immigrant.toFixed(1) ?? "2.3"} pts
            </strong>{" "}
            on R4 and about{" "}
            <strong>
              +{g25?.gap_r5_vs_non_immigrant.toFixed(1) ?? "2.2"} pts
            </strong>{" "}
            on R5; R5 adds less than 0.1 pt for this group. But the
            immigrant-group R5 cells rest on only 2 and 4 discouraged-searcher
            respondents, so this PUMF cannot reliably measure discouragement
            differences across groups. The robust finding is that the gap is
            already in official unemployment.
          </p>
        </article>
        <article className="q-qa">
          <h4>Does the gap narrow with years since landing?</h4>
          <p>
            In this cross-sectional snapshot, yes among 25–54 year-olds:
            unemployment is{" "}
            <strong>
              {pct1(groups.landed_le_5?.rates["25_54"].unemployment ?? 0)}
            </strong>{" "}
            for landed ≤5 years,{" "}
            {pct1(groups.landed_5_10?.rates["25_54"].unemployment ?? 0)} at
            &gt;5–10 years,{" "}
            {pct1(groups.landed_gt_10?.rates["25_54"].unemployment ?? 0)} at
            &gt;10 years and{" "}
            {pct1(groups.born_canada?.rates["25_54"].unemployment ?? 0)} for
            Canadian-born workers (three-month average ending {month},
            unadjusted). The improvement is front-loaded, and &gt;10 years
            remains above the Canadian-born rate. That is consistent with a
            settlement or Canadian-experience effect, not proof of a first-job
            filter: these are different arrival cohorts at one point in time,
            and age at arrival, credentials, language, networks, region/sector
            mix and return migration differ. 15+ rates by years since landing
            are not used because of age composition.
          </p>
        </article>
        <article className="q-qa">
          <h4>Do immigrants, women or older workers show the “opposite”?</h4>
          <p>
            It depends on the measure and the age mix. At 15+, landed immigrants
            have a higher employment rate than Canadian-born workers (
            {pct1(landed["15_plus"].employment)} vs{" "}
            {pct1(bornAgg["15_plus"].employment)}), but that is age composition:
            standardising to the same age mix gives about{" "}
            {pct1(std.landed_all.employment)} for both. At 25–54, landed
            immigrants have lower employment ({pct1(landed["25_54"].employment)}{" "}
            vs {pct1(bornAgg["25_54"].employment)}) and higher unemployment (
            {pct1(landed["25_54"].unemployment)} vs{" "}
            {pct1(bornAgg["25_54"].unemployment)}). Women+ 25–54 have slightly
            lower unemployment than men+ ({pct1(women.unemployment_rate)} vs{" "}
            {pct1(men.unemployment_rate)}, a 0.2-point difference within
            sampling error) but lower participation (
            {pct1(women.participation_rate)} vs {pct1(men.participation_rate)})
            and employment ({pct1(women.employment_rate)} vs{" "}
            {pct1(men.employment_rate)}). Workers 55+ have lower unemployment
            than prime-age workers ({pct1(ageGroups["55_plus"]?.r4_avg12 ?? 0)}{" "}
            vs {pct1(ageGroups["25_54"]?.r4_avg12 ?? 0)}), while their{" "}
            {pct1(ageGroups["55_plus"]?.employment_rate ?? 0)} employment rate
            mostly reflects retirees and the 65+ share: for ages 55–64,
            employment is{" "}
            {older ? pct1(older.seasonally_adjusted.employment_rate) : "63.8%"}{" "}
            seasonally adjusted (
            {older ? pct1(older.unadjusted.employment_rate) : "64.0%"}{" "}
            unadjusted). None of these is proof of the “opposite”; they are
            different measures and age mixes.
          </p>
        </article>
        <article className="q-qa">
          <h4>Is R5 a broad measure?</h4>
          <p>
            No. R5 is R4 plus discouraged searchers — about{" "}
            <strong>{why ? formatInt(why.discouraged) : "29,431"}</strong>{" "}
            people,{" "}
            {why ? `${why.discouraged_share_of_lf.toFixed(2)}%` : "0.13%"} of
            the labour force and{" "}
            {why ? pct1(why.discouraged_share_of_nilf_wanted_work) : "6.6%"} of
            the {why ? formatInt(why.nilf_wanted_work) : "442,725"} people
            outside the labour force who wanted work for any reason. R5 is{" "}
            {why ? pct1(why.rates_latest.R5) : "6.1%"} against R4’s{" "}
            {why ? pct1(why.rates_latest.R4) : "6.0%"} (weighted PUMF totals: R4{" "}
            {check ? pct3(check.pumf_weighted_r4_3dp) : "5.974%"}, R5{" "}
            {check ? pct3(check.pumf_weighted_r5_3dp) : "6.097%"}; increment{" "}
            {why ? why.r5_minus_r4_pp.toFixed(2) : "0.12"} pp). R8 is{" "}
            {why ? pct1(why.rates_latest.R8) : "8.1%"} in November 2026 and
            includes discouraged searchers, the waiting group and a
            full-time-equivalent portion of involuntary part-time work; it is a
            labour-underutilization measure, not a headcount.
          </p>
        </article>
        <article className="q-qa">
          <h4>What about hidden employer constraints?</h4>
          <p>
            Statistics Canada aggregate outcomes cannot test hiring decisions,
            so they cannot prove discrimination, a “no Canadian experience”
            rule, or any other employer screen. The patterns are consistent with
            those explanations, but testing them needs correspondence or résumé
            audits, job-ad experiments or linked application-to-hire funnel data
            — each with its own limits.{" "}
            <a href="#method">What this data can and cannot prove</a>.
          </p>
        </article>
      </div>
      <p className="q-footnote q-data-link">
        Sources, formulas, category notes and caveats for this section are in{" "}
        <a href="./data/questions.json" download>
          questions.json
        </a>{" "}
        and the <a href="#method">method notes</a>.
      </p>
    </div>
  );
}
