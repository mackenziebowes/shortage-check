import { buildQuestionsQaModel } from "@/lib/questions";
import type { QuestionsData } from "@/lib/types";

export function QuestionsQa({ data }: { data: QuestionsData }) {
  const model = buildQuestionsQaModel(data);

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
            <strong>+{model.landingGapR4} pts</strong> on R4 and about{" "}
            <strong>+{model.landingGapR5} pts</strong> on R5; R5 adds less than
            0.1 pt for this group. But the immigrant-group R5 cells rest on only
            2 and 4 discouraged-searcher respondents, so this PUMF cannot
            reliably measure discouragement differences across groups. The
            robust finding is that the gap is already in official unemployment.
          </p>
        </article>
        <article className="q-qa">
          <h4>Does the gap narrow with years since landing?</h4>
          <p>
            In this cross-sectional snapshot, yes among 25–54 year-olds:
            unemployment is <strong>{model.landedLe5Unemployment}</strong> for
            landed ≤5 years, {model.landed5To10Unemployment} at &gt;5–10 years,{" "}
            {model.landedGt10Unemployment} at &gt;10 years and{" "}
            {model.bornCanadaUnemployment} for Canadian-born workers
            (three-month average ending {model.monthShort}, unadjusted). The
            improvement is front-loaded, and &gt;10 years remains above the
            Canadian-born rate. That is consistent with a settlement or
            Canadian-experience effect, not proof of a first-job filter: these
            are different arrival cohorts at one point in time, and age at
            arrival, credentials, language, networks, region/sector mix and
            return migration differ. 15+ rates by years since landing are not
            used because of age composition.
          </p>
        </article>
        <article className="q-qa">
          <h4>Do immigrants, women or older workers show the “opposite”?</h4>
          <p>
            It depends on the measure and the age mix. At 15+, landed immigrants
            have a higher employment rate than Canadian-born workers (
            {model.landedEmployment15Plus} vs {model.bornEmployment15Plus}), but
            that is age composition: standardising to the same age mix gives
            about {model.standardizedEmployment} for both. At 25–54, landed
            immigrants have lower employment ({model.landedEmployment25To54} vs{" "}
            {model.bornEmployment25To54}) and higher unemployment (
            {model.landedUnemployment25To54} vs {model.bornUnemployment25To54}).
            Women+ 25–54 have slightly lower unemployment than men+ (
            {model.womenUnemployment} vs {model.menUnemployment}, a 0.2-point
            difference within sampling error) but lower participation (
            {model.womenParticipation} vs {model.menParticipation}) and
            employment ({model.womenEmployment} vs {model.menEmployment}).
            Workers 55+ have lower unemployment than prime-age workers (
            {model.olderUnemployment55Plus} vs {model.primeUnemployment25To54}),
            while their {model.olderEmploymentRate} employment rate mostly
            reflects retirees and the 65+ share: for ages 55–64, employment is{" "}
            {model.olderSeasonallyAdjustedEmployment} seasonally adjusted (
            {model.olderUnadjustedEmployment} unadjusted). None of these is
            proof of the “opposite”; they are different measures and age mixes.
          </p>
        </article>
        <article className="q-qa">
          <h4>Is R5 a broad measure?</h4>
          <p>
            No. R5 is R4 plus discouraged searchers — about{" "}
            <strong>{model.whyDiscouraged}</strong> people,{" "}
            {model.whyDiscouragedShareLf} of the labour force and{" "}
            {model.whyDiscouragedShareNilf} of the {model.whyNilfWantedWork}{" "}
            people outside the labour force who wanted work for any reason. R5
            is {model.whyRatesLatestR5} against R4’s {model.whyRatesLatestR4}{" "}
            (weighted PUMF totals: R4 {model.whyWeightedR4}, R5{" "}
            {model.whyWeightedR5}; increment {model.whyR5MinusR4} pp). R8 is{" "}
            {model.whyRatesLatestR8} in November 2026 and includes discouraged
            searchers, the waiting group and a full-time-equivalent portion of
            involuntary part-time work; it is a labour-underutilization measure,
            not a headcount.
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
