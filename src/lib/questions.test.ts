import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAgeGenderModel,
  buildLandingModel,
  buildQuestionsQaModel,
  buildR5Model,
  buildWhyR5Model,
  formatMillions,
  WHY_R5_CODES,
} from "./questions";
import type { QuestionsData } from "./types";

const data = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "public", "data", "questions.json"),
    "utf8",
  ),
) as QuestionsData;

function cloneData(): QuestionsData {
  return structuredClone(data);
}

describe("formatMillions", () => {
  it.each([
    [0, "0.0 million"],
    [999_999, "1.0 million"],
    [1_895_400, "1.9 million"],
    [9_999_999, "10.0 million"],
    [10_000_000, "10.00 million"],
    [24_951_587, "24.95 million"],
    [100_000_000, "100.00 million"],
  ])("formats %d people as %s", (value, expected) => {
    expect(formatMillions(value)).toBe(expected);
  });
});

describe("buildLandingModel", () => {
  it("builds the full landing comparison model", () => {
    expect(buildLandingModel(data)).toEqual({
      monthShort: "Nov 2026",
      windowLabel: "Sep–Nov 2026",
      bars: [
        {
          key: "landed_le_5",
          short: "≤5 yrs",
          value: 7.9,
          valueLabel: "7.9%",
          widthPct: "87.0",
          note: "+3.6 pts",
          fillClass: "q-fill--red",
        },
        {
          key: "landed_5_10",
          short: ">5–10 yrs",
          value: 6.1,
          valueLabel: "6.1%",
          widthPct: "67.1",
          note: "+1.8 pts",
          fillClass: "q-fill--red-mid",
        },
        {
          key: "landed_gt_10",
          short: ">10 yrs",
          value: 5.5,
          valueLabel: "5.5%",
          widthPct: "60.5",
          note: "+1.2 pts",
          fillClass: "q-fill--red-pale",
        },
        {
          key: "born_canada",
          short: "Born in Canada",
          value: 4.3,
          valueLabel: "4.3%",
          widthPct: "47.3",
          note: "baseline",
          fillClass: "q-fill--green",
        },
      ],
      gaps: {
        landed_le_5: "3.6",
        landed_5_10: "1.8",
        landed_gt_10: "1.2",
      },
      outsidePopulationLabel: "1.9 million",
      ariaLabel:
        "Unemployment rate by years since landing, ages 25 to 54, three-month moving average ending Nov 2026, unadjusted: landed 5 years or less 7.9 percent, landed more than 5 to 10 years 6.1 percent, landed more than 10 years 5.5 percent, born in Canada 4.3 percent.",
    });
  });

  it("uses fallbacks for missing groups and enforces minimum scale and bar width", () => {
    const custom = cloneData();
    custom.immigrant_landing.window_start = "2026-11";
    custom.immigrant_landing.window_end = "2026-11";
    custom.immigrant_landing.month = "2026-03";
    const firstLanding = data.immigrant_landing.groups.find(
      (group) => group.key === "landed_le_5",
    );
    if (!firstLanding) throw new Error("fixture missing landing group");
    custom.immigrant_landing.groups = [
      {
        key: "unknown_group",
        label: "Unknown",
        short: "Unknown",
        rates: {
          "25_54": {
            ...firstLanding.rates["25_54"],
            unemployment: 0.2,
          },
        },
      },
    ];
    const model = buildLandingModel(custom);
    expect(model.monthShort).toBe("Mar 2026");
    expect(model.windowLabel).toBe("Nov–Nov 2026");
    expect(model.bars).toEqual([
      {
        key: "unknown_group",
        short: "Unknown",
        value: 0.2,
        valueLabel: "0.2%",
        widthPct: "17.4",
        note: "+0.2 pts",
        fillClass: "q-fill--red",
      },
    ]);
    expect(model.gaps).toEqual({
      landed_le_5: "0.0",
      landed_5_10: "0.0",
      landed_gt_10: "0.0",
    });
    expect(model.outsidePopulationLabel).toBe("1.9 million");
    expect(model.ariaLabel).toBe(
      "Unemployment rate by years since landing, ages 25 to 54, three-month moving average ending Mar 2026, unadjusted: landed 5 years or less undefined percent, landed more than 5 to 10 years undefined percent, landed more than 10 years undefined percent, born in Canada 0.0 percent.",
    );
  });
});

describe("buildR5Model", () => {
  it("builds the 25–54 model from the published PUMF data", () => {
    expect(buildR5Model(data, "25_54")).toEqual({
      monthShort: "Nov 2026",
      scopeLabel: "25–54",
      rows: [
        {
          key: "landed_le_10",
          label: "Landed ≤10 years",
          r4Label: "6.8%",
          r5Label: "6.8%",
          deltaLabel: "<0.1",
          isBase: false,
          gapR4Label: "2.3",
          gapR5Label: "2.2",
        },
        {
          key: "landed_gt_10",
          label: "Landed >10 years",
          r4Label: "5.5%",
          r5Label: "5.6%",
          deltaLabel: "<0.1",
          isBase: false,
          gapR4Label: "1.1",
          gapR5Label: "1.0",
        },
        {
          key: "non_immigrant",
          label: "Non-immigrant",
          r4Label: "4.4%",
          r5Label: "4.6%",
          deltaLabel: "+0.1",
          isBase: true,
          gapR4Label: "0.0",
          gapR5Label: "0.0",
        },
      ],
      sampleLabel: "2 / 4 / 47",
      discouragedLe10Label: "1,057",
      discouragedGt10Label: "1,736",
      nonImmigrantPopulationLabel: "24.95 million",
      bornCanadaPopulationLabel: "23.00 million",
      gapR4Short: "2.3",
      gapR5Short: "2.2",
      gapR4Exact: "2.31",
      gapR5Exact: "2.23",
      publishedR4Label: "6.0%",
      publishedR5Label: "6.1%",
      weightedR4Label: "5.974%",
      weightedR5Label: "6.097%",
    });
  });

  it("builds the 15+ scope rows and labels", () => {
    const model = buildR5Model(data, "15_plus");
    expect(model?.scopeLabel).toBe("15+");
    expect(model?.rows).toEqual([
      {
        key: "landed_le_10",
        label: "Landed ≤10 years",
        r4Label: "7.7%",
        r5Label: "7.8%",
        deltaLabel: "<0.1",
        isBase: false,
        gapR4Label: "2.0",
        gapR5Label: "2.0",
      },
      {
        key: "landed_gt_10",
        label: "Landed >10 years",
        r4Label: "6.0%",
        r5Label: "6.2%",
        deltaLabel: "+0.1",
        isBase: false,
        gapR4Label: "0.3",
        gapR5Label: "0.3",
      },
      {
        key: "non_immigrant",
        label: "Non-immigrant",
        r4Label: "5.7%",
        r5Label: "5.8%",
        deltaLabel: "+0.1",
        isBase: true,
        gapR4Label: "0.0",
        gapR5Label: "0.0",
      },
    ]);
    expect(model?.nonImmigrantPopulationLabel).toBe("24.95 million");
  });

  it.each([
    [
      "missing pumf data",
      (d: QuestionsData) => {
        d.pumf_r5 = null;
      },
    ],
    [
      "missing why-r5 data",
      (d: QuestionsData) => {
        d.why_r5_moves = null;
      },
    ],
    [
      "missing 25–54 base group",
      (d: QuestionsData) => {
        const pumf = d.pumf_r5;
        if (!pumf) throw new Error("fixture missing pumf");
        delete (pumf.scopes["25_54"].groups as Record<string, unknown>)
          .landed_le_10;
      },
    ],
  ])("returns null for %s", (_label, mutate) => {
    const custom = cloneData();
    mutate(custom);
    expect(buildR5Model(custom, "25_54")).toBeNull();
  });

  it("handles delta thresholds and skips categories without a group", () => {
    const custom = cloneData();
    const pumf = custom.pumf_r5;
    if (!pumf) throw new Error("fixture missing pumf");
    const scope25 = pumf.scopes["25_54"];
    const base = scope25.groups.landed_le_10;
    const second = scope25.groups.landed_gt_10;
    const nonImm = scope25.groups.non_immigrant;
    if (!base || !second || !nonImm) throw new Error("fixture groups");
    base.r5_minus_r4 = 0;
    second.r5_minus_r4 = 0.1;
    nonImm.r5_minus_r4 = 0.24;
    pumf.categories.push({ key: "missing_category", label: "Missing" });
    const model = buildR5Model(custom, "25_54");
    expect(
      model?.rows.map((row) => [row.key, row.deltaLabel, row.isBase]),
    ).toEqual([
      ["landed_le_10", "+0.0", false],
      ["landed_gt_10", "+0.1", false],
      ["non_immigrant", "+0.2", true],
    ]);
  });

  it("handles missing optional sample, weighted and population data", () => {
    const custom = cloneData();
    const pumf = custom.pumf_r5;
    if (!pumf) throw new Error("fixture missing pumf");
    const scope25 = pumf.scopes["25_54"];
    const base = scope25.groups.landed_le_10;
    if (!base) throw new Error("fixture group");
    delete (scope25.groups as Record<string, unknown>).landed_gt_10;
    delete (base.sample as Partial<typeof base.sample>).discouraged;
    delete (base.weighted as Partial<typeof base.weighted>).discouraged;
    delete (pumf.scopes["15_plus"].groups as Record<string, unknown>)
      .non_immigrant;
    const model = buildR5Model(custom, "25_54");
    expect(model?.rows.map((row) => row.key)).toEqual([
      "landed_le_10",
      "non_immigrant",
    ]);
    expect(model?.sampleLabel).toBe("0 / 0 / 47");
    expect(model?.discouragedLe10Label).toBe("0");
    expect(model?.discouragedGt10Label).toBe("0");
    expect(model?.nonImmigrantPopulationLabel).toBe("0.0 million");
  });
});

describe("buildWhyR5Model", () => {
  it("builds the ladder with exact rate labels and bar widths", () => {
    const why = data.why_r5_moves;
    if (!why) throw new Error("fixture missing why_r5_moves");
    const model = buildWhyR5Model(why);
    expect(Object.keys(model.bars)).toEqual([...WHY_R5_CODES]);
    expect(model).toEqual({
      monthShort: "Nov 2026",
      windowLabel: "Dec 2025–Nov 2026",
      bars: {
        R4: {
          value: 6,
          valueLabel: "6.0%",
          note: "R4 base",
          widthPct: "66.1",
        },
        R5: {
          value: 6.1,
          valueLabel: "6.1%",
          note: "+0.1 pts",
          widthPct: "67.2",
        },
        R6: {
          value: 6.4,
          valueLabel: "6.4%",
          note: "+0.4 pts",
          widthPct: "70.5",
        },
        R7: {
          value: 7.3,
          valueLabel: "7.3%",
          note: "+1.3 pts",
          widthPct: "80.5",
        },
        R8: {
          value: 8.1,
          valueLabel: "8.1%",
          note: "+2.1 pts",
          widthPct: "89.3",
        },
      },
      ariaLabel:
        "Published unemployment ladder for Nov 2026: R4 official 6.0 percent, R5 plus discouraged 6.1 percent, R6 plus waiting group 6.4 percent, R7 plus involuntary part-time 7.3 percent, R8 broadest 8.1 percent.",
    });
  });

  it("clamps low-scale bars to the minimum width", () => {
    const custom = cloneData();
    const why = custom.why_r5_moves;
    if (!why) throw new Error("fixture missing why_r5_moves");
    why.month = "2025-02";
    why.window_start = "2025-02";
    why.window_end = "2025-02";
    why.rates_latest = { R4: 0.1, R5: -0.2, R6: 0.4, R7: 0.5, R8: 0.6 };
    const model = buildWhyR5Model(why);
    expect(model.monthShort).toBe("Feb 2025");
    expect(model.windowLabel).toBe("Feb–Feb 2025");
    expect(model.bars).toEqual({
      R4: { value: 0.1, valueLabel: "0.1%", note: "R4 base", widthPct: "8.9" },
      R5: {
        value: -0.2,
        valueLabel: "-0.2%",
        note: "+-0.3 pts",
        widthPct: "3.0",
      },
      R6: {
        value: 0.4,
        valueLabel: "0.4%",
        note: "+0.3 pts",
        widthPct: "35.7",
      },
      R7: {
        value: 0.5,
        valueLabel: "0.5%",
        note: "+0.4 pts",
        widthPct: "44.6",
      },
      R8: {
        value: 0.6,
        valueLabel: "0.6%",
        note: "+0.5 pts",
        widthPct: "53.6",
      },
    });
    expect(model.ariaLabel).toBe(
      "Published unemployment ladder for Feb 2025: R4 official 0.1 percent, R5 plus discouraged -0.2 percent, R6 plus waiting group 0.4 percent, R7 plus involuntary part-time 0.5 percent, R8 broadest 0.6 percent.",
    );
  });
});

describe("buildAgeGenderModel", () => {
  it("builds all age group, older-worker and gender views", () => {
    expect(buildAgeGenderModel(data)).toEqual({
      monthShort: "Nov 2026",
      windowLabel: "Dec 2025–Nov 2026",
      employmentWindowLabel: "Sep–Nov 2026",
      genderMonthShort: "Nov 2026",
      olderSeasonallyAdjustedLabel: "63.8%",
      olderUnadjustedLabel: "64.0%",
      groups: [
        {
          key: "15_24",
          label: "15–24",
          short: "Youth",
          r4Label: "13.4%",
          r8Label: "18.2%",
          r4WidthPct: "69.8",
          r8WidthPct: "95.2",
          employmentLabel: "52.2%",
          participationLabel: "59.9%",
          note: "Highest unemployment; R8 adds a large involuntary part-time margin.",
        },
        {
          key: "25_54",
          label: "25–54",
          short: "Prime age",
          r4Label: "5.6%",
          r8Label: "7.5%",
          r4WidthPct: "29.4",
          r8WidthPct: "39.1",
          employmentLabel: "84.1%",
          participationLabel: "88.6%",
          note: "Lowest unemployment and highest attachment; the core of the labour market.",
        },
        {
          key: "55_plus",
          label: "55+",
          short: "Older workers",
          r4Label: "5.1%",
          r8Label: "7.0%",
          r4WidthPct: "26.7",
          r8WidthPct: "36.4",
          employmentLabel: "33.3%",
          participationLabel: "35.1%",
          note: "Low unemployment, low employment rate: mostly reflects retirees and the 65+ share. For ages 55–64, employment is 63.8% (SA; 64.0% unadjusted).",
        },
      ],
      women: {
        unemploymentLabel: "5.2%",
        employmentLabel: "80.5%",
        participationLabel: "84.9%",
      },
      men: {
        unemploymentLabel: "5.4%",
        employmentLabel: "86.7%",
        participationLabel: "91.7%",
      },
    });
  });

  it("uses fallback older-worker copy, unknown notes and minimum bar widths", () => {
    const custom = cloneData();
    delete (custom.age_context as Partial<typeof custom.age_context>)
      .older_55_64;
    custom.age_context.window_start = "2026-01";
    custom.age_context.window_end = "2026-01";
    custom.age_context.employment_window_start = "2026-02";
    custom.age_context.employment_month = "2026-02";
    custom.age_context.month = "2026-03";
    custom.gender_context.month = "2026-04";
    const firstAgeGroup = data.age_context.groups.find(
      (group) => group.key === "15_24",
    );
    const olderAgeGroup = data.age_context.groups.find(
      (group) => group.key === "55_plus",
    );
    if (!firstAgeGroup || !olderAgeGroup) {
      throw new Error("fixture missing age groups");
    }
    custom.age_context.groups = [
      {
        ...firstAgeGroup,
        key: "unknown_group",
        label: "Unknown",
        short: "Other",
        r4_avg12: 0.3,
        r8_avg12: 0.3,
        employment_rate: 1,
        participation_rate: 2,
      },
      {
        ...olderAgeGroup,
        key: "55_plus",
        r4_avg12: 0,
        r8_avg12: 0,
        employment_rate: 0,
        participation_rate: 0,
      },
    ];
    const model = buildAgeGenderModel(custom);
    expect(model.monthShort).toBe("Mar 2026");
    expect(model.genderMonthShort).toBe("Apr 2026");
    expect(model.windowLabel).toBe("Jan–Jan 2026");
    expect(model.employmentWindowLabel).toBe("Feb–Feb 2026");
    expect(model.olderSeasonallyAdjustedLabel).toBe("63.8%");
    expect(model.olderUnadjustedLabel).toBe("64.0%");
    expect(model.groups).toEqual([
      {
        key: "unknown_group",
        label: "Unknown",
        short: "Other",
        r4Label: "0.3%",
        r8Label: "0.3%",
        r4WidthPct: "28.6",
        r8WidthPct: "28.6",
        employmentLabel: "1.0%",
        participationLabel: "2.0%",
        note: "",
      },
      {
        key: "55_plus",
        label: olderAgeGroup.label,
        short: olderAgeGroup.short,
        r4Label: "0.0%",
        r8Label: "0.0%",
        r4WidthPct: "2.0",
        r8WidthPct: "2.0",
        employmentLabel: "0.0%",
        participationLabel: "0.0%",
        note: "Low unemployment, low employment rate: mostly reflects retirees and the 65+ share.",
      },
    ]);
  });
});

describe("buildQuestionsQaModel", () => {
  it("builds every QA highlight from the source data", () => {
    expect(buildQuestionsQaModel(data)).toEqual({
      monthShort: "Nov 2026",
      landingGapR4: "2.3",
      landingGapR5: "2.2",
      landedLe5Unemployment: "7.9%",
      landed5To10Unemployment: "6.1%",
      landedGt10Unemployment: "5.5%",
      bornCanadaUnemployment: "4.3%",
      landedEmployment15Plus: "62.0%",
      bornEmployment15Plus: "59.1%",
      landedEmployment25To54: "82.4%",
      bornEmployment25To54: "85.6%",
      landedUnemployment25To54: "6.2%",
      bornUnemployment25To54: "4.3%",
      standardizedEmployment: "59.1%",
      womenUnemployment: "5.2%",
      menUnemployment: "5.4%",
      womenParticipation: "84.9%",
      menParticipation: "91.7%",
      womenEmployment: "80.5%",
      menEmployment: "86.7%",
      olderUnemployment55Plus: "5.1%",
      primeUnemployment25To54: "5.6%",
      olderEmploymentRate: "33.3%",
      olderSeasonallyAdjustedEmployment: "63.8%",
      olderUnadjustedEmployment: "64.0%",
      whyDiscouraged: "29,431",
      whyDiscouragedShareLf: "0.13%",
      whyDiscouragedShareNilf: "6.6%",
      whyNilfWantedWork: "442,725",
      whyRatesLatestR4: "6.0%",
      whyRatesLatestR5: "6.1%",
      whyRatesLatestR8: "8.1%",
      whyWeightedR4: "5.974%",
      whyWeightedR5: "6.097%",
      whyR5MinusR4: "0.12",
    });
  });

  it("uses all fallback values when optional sources and rows are absent", () => {
    const custom = cloneData();
    custom.pumf_r5 = null;
    custom.why_r5_moves = null;
    custom.immigrant_landing.groups = [];
    delete (custom.age_context as Partial<typeof custom.age_context>)
      .older_55_64;
    custom.age_context.groups = [];
    custom.immigrant_landing.month = "2026-01";
    const model = buildQuestionsQaModel(custom);
    expect(model).toEqual({
      monthShort: "Jan 2026",
      landingGapR4: "2.3",
      landingGapR5: "2.2",
      landedLe5Unemployment: "0.0%",
      landed5To10Unemployment: "0.0%",
      landedGt10Unemployment: "0.0%",
      bornCanadaUnemployment: "0.0%",
      landedEmployment15Plus: "62.0%",
      bornEmployment15Plus: "59.1%",
      landedEmployment25To54: "82.4%",
      bornEmployment25To54: "85.6%",
      landedUnemployment25To54: "6.2%",
      bornUnemployment25To54: "4.3%",
      standardizedEmployment: "59.1%",
      womenUnemployment: "5.2%",
      menUnemployment: "5.4%",
      womenParticipation: "84.9%",
      menParticipation: "91.7%",
      womenEmployment: "80.5%",
      menEmployment: "86.7%",
      olderUnemployment55Plus: "0.0%",
      primeUnemployment25To54: "0.0%",
      olderEmploymentRate: "0.0%",
      olderSeasonallyAdjustedEmployment: "63.8%",
      olderUnadjustedEmployment: "64.0%",
      whyDiscouraged: "29,431",
      whyDiscouragedShareLf: "0.13%",
      whyDiscouragedShareNilf: "6.6%",
      whyNilfWantedWork: "442,725",
      whyRatesLatestR4: "6.0%",
      whyRatesLatestR5: "6.1%",
      whyRatesLatestR8: "8.1%",
      whyWeightedR4: "5.974%",
      whyWeightedR5: "6.097%",
      whyR5MinusR4: "0.12",
    });
  });

  it("keeps PUMF gaps when published checks are absent and uses real why values when PUMF is absent", () => {
    const custom = cloneData();
    const pumf = custom.pumf_r5;
    if (!pumf) throw new Error("fixture missing pumf");
    delete (pumf as Partial<typeof pumf>).published_check;
    const partial = buildQuestionsQaModel(custom);
    expect(partial.landingGapR4).toBe("2.3");
    expect(partial.landingGapR5).toBe("2.2");
    expect(partial.whyWeightedR4).toBe("5.974%");
    expect(partial.whyWeightedR5).toBe("6.097%");
    expect(partial.whyDiscouraged).toBe("29,431");

    custom.pumf_r5 = null;
    const withoutPumf = buildQuestionsQaModel(custom);
    expect(withoutPumf.whyDiscouraged).toBe("29,431");
    expect(withoutPumf.whyRatesLatestR8).toBe("8.1%");
  });
});
