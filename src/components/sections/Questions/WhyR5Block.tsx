import { formatInt, pct1, pct2 } from "@/lib/format";
import { buildWhyR5Model } from "@/lib/questions";
import type { QuestionsData } from "@/lib/types";

const ROWS = [
  { code: "R4", label: "R4 · Official", fill: "q-fill--green" },
  { code: "R5", label: "R5 · + discouraged", fill: "q-fill--red" },
  { code: "R6", label: "R6 · + waiting group", fill: "q-fill--red-mid" },
  { code: "R7", label: "R7 · + involuntary PT", fill: "q-fill--red-deep" },
  { code: "R8", label: "R8 · Broadest", fill: "q-fill--ink" },
] as const;

export function WhyR5Block({ data }: { data: QuestionsData }) {
  const why = data.why_r5_moves;
  if (!why) return null;
  const model = buildWhyR5Model(why);

  return (
    <div className="q-block" id="q-why-r5">
      <div className="q-block-head">
        <p className="q-kicker">Why R5 barely moves while R8 does</p>
        <h3>
          R5 adds a narrow bucket. <em>R8 is the broad measure.</em>
        </h3>
        <p className="q-dek">
          R5 adds only discouraged searchers. The wider gap in R8 comes mainly
          from the waiting group and the full-time-equivalent portion of
          involuntary part-time work — alongside discouraged searchers. R5 is a
          small step above R4; R8 is a labour-underutilization measure, not a
          headcount.
        </p>
      </div>
      <div className="q-two-col q-why-grid">
        <div className="q-card q-bars-card">
          <div className="q-card-head">
            <span>Published rates, Canada, 15+</span>
            <span>{model.monthShort} · unadjusted</span>
          </div>
          <div
            className="q-bars q-bars--ladder"
            id="q-why-bars"
            role="img"
            aria-label={model.ariaLabel}
          >
            {ROWS.map((row) => {
              const bar = model.bars[row.code];
              return (
                <div className="q-bar-row" key={row.code}>
                  <span className="q-bar-label">{row.label}</span>
                  <span className="q-bar-track" aria-hidden="true">
                    <span
                      className={`q-bar-fill ${row.fill}`}
                      style={{ width: `${bar.widthPct}%` }}
                    />
                  </span>
                  <span className="q-bar-value">
                    {bar.valueLabel}
                    <small>{bar.note}</small>
                  </span>
                </div>
              );
            })}
          </div>
          <p className="q-footnote">
            Each measure adds to R4: R5 = discouraged searchers; R6 = waiting
            group; R7 = involuntary part-timers (in full-time equivalents); R8 =
            all three combined (discouraged + waiting + FTE portion of
            involuntary part-time). Trailing 12-month averages (
            {model.windowLabel}): R4 {pct1(why.rates_avg12.R4)}, R8{" "}
            {pct1(why.rates_avg12.R8)}. Latest month values above are
            unadjusted.
          </p>
        </div>
        <div className="q-why-aside">
          <div className="q-stat-pair">
            <div className="q-mini-stat">
              <span className="q-mini-label">Discouraged searchers</span>
              <strong>{formatInt(why.discouraged)}</strong>
              <span>
                {pct2(why.discouraged_share_of_lf)} of the labour force ·{" "}
                {pct1(why.discouraged_share_of_nilf_wanted_work)} of want-work
                NILF
              </span>
            </div>
            <div className="q-mini-stat">
              <span className="q-mini-label">NILF who wanted work</span>
              <strong>{formatInt(why.nilf_wanted_work)}</strong>
              <span>any reason; about 1 in 15 were discouraged</span>
            </div>
          </div>
          <div className="q-callout q-callout--plain">
            <p>
              About <strong>{formatInt(why.involuntary_part_time)}</strong>{" "}
              part-timers wanted full-time work (involuntary part-time,{" "}
              {model.monthShort}). Counted in full-time equivalents, that is
              what lifts R7 and R8 far above R4 and R5. Many other people
              outside the labour force wanted work but cited school, illness or
              disability, personal or family responsibilities, or were awaiting
              recall or reply — none of those reasons enter R5.
            </p>
          </div>
          <p className="q-small">
            R5 is not a broad measure of labour slack. It is R4 plus a small,
            specific group: people who wanted work, were available, and stopped
            looking because they believed no suitable work was available.
          </p>
        </div>
      </div>
    </div>
  );
}
