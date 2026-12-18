import type { QuestionsData } from "@/lib/types";
import { AgeGenderBlock } from "./AgeGenderBlock";
import { LandingBlock } from "./LandingBlock";
import { QuestionsQa } from "./QuestionsQa";
import { R5Block } from "./R5Block";
import { WhyR5Block } from "./WhyR5Block";

export interface QuestionsSectionProps {
  data: QuestionsData;
}

export function QuestionsSection({ data }: QuestionsSectionProps) {
  return (
    <section className="section q-section" id="left-out">
      <div className="wrap">
        <header className="section-head">
          <p className="eyebrow">
            <span>06</span> Who is left out
          </p>
          <div className="section-head-grid">
            <h2>
              Who is actually
              <br />
              <em>being left out?</em>
            </h2>
            <div className="section-intro">
              <p className="lede">
                A national ratio averages over everyone. Newcomers, young
                people, women and older workers do not meet the same labour
                market — and the gaps do not all show up in the headline rate.
              </p>
              <p>
                We checked the questions the numbers raise: where the gap is
                largest, whether it fades with time, which measure shows it, and
                what aggregate survey data still cannot tell us.
              </p>
            </div>
          </div>
        </header>
        <LandingBlock data={data} />
        <R5Block data={data} />
        <WhyR5Block data={data} />
        <AgeGenderBlock data={data} />
        <QuestionsQa data={data} />
      </div>
    </section>
  );
}
