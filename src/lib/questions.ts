import { formatInt, monthShort, pct1, pct3, rangeLabel } from "./format";
import type { ImmigrantLanding, QuestionsData } from "./types";

export function formatMillions(value: number): string {
  const n = value / 1_000_000;
  return `${n >= 10 ? n.toFixed(2) : n.toFixed(1)} million`;
}

const LANDING_FILL: Record<string, string> = {
  landed_le_5: "q-fill--red",
  landed_5_10: "q-fill--red-mid",
  landed_gt_10: "q-fill--red-pale",
  born_canada: "q-fill--green",
};

export interface LandingBar {
  key: string;
  short: string;
  value: number;
  valueLabel: string;
  widthPct: string;
  note: string;
  fillClass: string;
}

export interface LandingGaps {
  landed_le_5: string;
  landed_5_10: string;
  landed_gt_10: string;
}

export interface LandingModel {
  monthShort: string;
  windowLabel: string;
  bars: LandingBar[];
  gaps: LandingGaps;
  outsidePopulationLabel: string;
  ariaLabel: string;
}

function landingRateLabel(
  groups: ImmigrantLanding["groups"],
  key: string,
): string | undefined {
  return groups
    .find((group) => group.key === key)
    ?.rates["25_54"].unemployment.toFixed(1);
}

export function buildLandingModel(data: QuestionsData): LandingModel {
  const imm = data.immigrant_landing;
  const groups = imm.groups;
  const born = groups.find((group) => group.key === "born_canada");
  const bornRate = born?.rates["25_54"].unemployment ?? 0;
  const max = Math.max(
    ...groups.map((group) => group.rates["25_54"].unemployment),
    1,
  );
  const scaleMax = max * 1.15;
  const month = monthShort(imm.month);
  const window = rangeLabel(imm.window_start, imm.window_end);
  const gap = (key: string): string => {
    const group = groups.find((item) => item.key === key);
    return group
      ? (group.rates["25_54"].unemployment - bornRate).toFixed(1)
      : "0.0";
  };

  const bars: LandingBar[] = groups.map((group) => {
    const value = group.rates["25_54"].unemployment;
    const note =
      group.key === "born_canada"
        ? "baseline"
        : `+${(value - bornRate).toFixed(1)} pts`;
    const width = Math.max(3, (value / scaleMax) * 100).toFixed(1);
    return {
      key: group.key,
      short: group.short,
      value,
      valueLabel: `${value.toFixed(1)}%`,
      widthPct: width,
      note,
      fillClass: LANDING_FILL[group.key] ?? "q-fill--red",
    };
  });

  const ariaLabel = `Unemployment rate by years since landing, ages 25 to 54, three-month moving average ending ${month}, unadjusted: landed 5 years or less ${landingRateLabel(groups, "landed_le_5")} percent, landed more than 5 to 10 years ${landingRateLabel(groups, "landed_5_10")} percent, landed more than 10 years ${landingRateLabel(groups, "landed_gt_10")} percent, born in Canada ${bornRate.toFixed(1)} percent.`;

  return {
    monthShort: month,
    windowLabel: window,
    bars,
    gaps: {
      landed_le_5: gap("landed_le_5"),
      landed_5_10: gap("landed_5_10"),
      landed_gt_10: gap("landed_gt_10"),
    },
    outsidePopulationLabel: formatMillions(
      imm.outside_comparison_groups.population_15_plus,
    ),
    ariaLabel,
  };
}

export type R5ScopeKey = "25_54" | "15_plus";

export interface R5TableRow {
  key: string;
  label: string;
  r4Label: string;
  r5Label: string;
  deltaLabel: string;
  isBase: boolean;
  gapR4Label: string;
  gapR5Label: string;
}

export interface R5Model {
  monthShort: string;
  scopeLabel: string;
  rows: R5TableRow[];
  sampleLabel: string;
  discouragedLe10Label: string;
  discouragedGt10Label: string;
  nonImmigrantPopulationLabel: string;
  bornCanadaPopulationLabel: string;
  gapR4Short: string;
  gapR5Short: string;
  gapR4Exact: string;
  gapR5Exact: string;
  publishedR4Label: string;
  publishedR5Label: string;
  weightedR4Label: string;
  weightedR5Label: string;
}

export function buildR5Model(
  data: QuestionsData,
  scopeKey: R5ScopeKey,
): R5Model | null {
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
  const discLe10 = g25.weighted.discouraged ?? 0;
  const discGt10 =
    pumf.scopes["25_54"].groups.landed_gt_10?.weighted.discouraged ?? 0;
  const nonImmPop =
    pumf.scopes["15_plus"].groups.non_immigrant?.weighted.population ?? 0;
  const bornPop = imm.aggregates.born_canada.population_15_plus;

  const rows: R5TableRow[] = [];
  for (const category of pumf.categories) {
    const entry = scope.groups[category.key];
    if (!entry) continue;
    const isBase = category.key === "non_immigrant";
    const delta =
      entry.r5_minus_r4 > 0 && entry.r5_minus_r4 < 0.1
        ? "<0.1"
        : `+${entry.r5_minus_r4.toFixed(1)}`;
    rows.push({
      key: category.key,
      label: category.label,
      r4Label: pct1(entry.r4),
      r5Label: pct1(entry.r5),
      deltaLabel: delta,
      isBase,
      gapR4Label: entry.gap_r4_vs_non_immigrant.toFixed(1),
      gapR5Label: entry.gap_r5_vs_non_immigrant.toFixed(1),
    });
  }

  return {
    monthShort: month,
    scopeLabel: scope.label,
    rows,
    sampleLabel: sample25,
    discouragedLe10Label: discLe10.toLocaleString("en-CA"),
    discouragedGt10Label: discGt10.toLocaleString("en-CA"),
    nonImmigrantPopulationLabel: formatMillions(nonImmPop),
    bornCanadaPopulationLabel: formatMillions(bornPop),
    gapR4Short: g25.gap_r4_vs_non_immigrant.toFixed(1),
    gapR5Short: g25.gap_r5_vs_non_immigrant.toFixed(1),
    gapR4Exact: g25.gap_r4_vs_non_immigrant.toFixed(2),
    gapR5Exact: g25.gap_r5_vs_non_immigrant.toFixed(2),
    publishedR4Label: pct1(check.r4),
    publishedR5Label: pct1(check.r5),
    weightedR4Label: pct3(check.pumf_weighted_r4_3dp),
    weightedR5Label: pct3(check.pumf_weighted_r5_3dp),
  };
}

export const WHY_R5_CODES = ["R4", "R5", "R6", "R7", "R8"] as const;
export type WhyR5Code = (typeof WHY_R5_CODES)[number];

export interface WhyR5BarMetric {
  value: number;
  valueLabel: string;
  note: string;
  widthPct: string;
}

export interface WhyR5Model {
  monthShort: string;
  windowLabel: string;
  bars: Record<WhyR5Code, WhyR5BarMetric>;
  ariaLabel: string;
}

export function buildWhyR5Model(
  why: NonNullable<QuestionsData["why_r5_moves"]>,
): WhyR5Model {
  const rates = why.rates_latest;
  const max = Math.max(...WHY_R5_CODES.map((code) => rates[code]), 1);
  const scaleMax = max * 1.12;
  const month = monthShort(why.month);
  const windowLabel = rangeLabel(why.window_start, why.window_end);
  const bars = {} as Record<WhyR5Code, WhyR5BarMetric>;
  for (const code of WHY_R5_CODES) {
    const value = rates[code];
    const delta = value - rates.R4;
    bars[code] = {
      value,
      valueLabel: `${value.toFixed(1)}%`,
      note: code === "R4" ? "R4 base" : `+${delta.toFixed(1)} pts`,
      widthPct: Math.max(3, (value / scaleMax) * 100).toFixed(1),
    };
  }

  const ariaLabel = `Published unemployment ladder for ${month}: R4 official ${rates.R4.toFixed(1)} percent, R5 plus discouraged ${rates.R5.toFixed(1)} percent, R6 plus waiting group ${rates.R6.toFixed(1)} percent, R7 plus involuntary part-time ${rates.R7.toFixed(1)} percent, R8 broadest ${rates.R8.toFixed(1)} percent.`;

  return { monthShort: month, windowLabel, bars, ariaLabel };
}

export interface AgeGroupView {
  key: string;
  label: string;
  short: string;
  r4Label: string;
  r8Label: string;
  r4WidthPct: string;
  r8WidthPct: string;
  employmentLabel: string;
  participationLabel: string;
  note: string;
}

export interface AgeGenderModel {
  monthShort: string;
  windowLabel: string;
  employmentWindowLabel: string;
  genderMonthShort: string;
  olderSeasonallyAdjustedLabel: string;
  olderUnadjustedLabel: string;
  groups: AgeGroupView[];
  women: {
    unemploymentLabel: string;
    employmentLabel: string;
    participationLabel: string;
  };
  men: {
    unemploymentLabel: string;
    employmentLabel: string;
    participationLabel: string;
  };
}

export function buildAgeGenderModel(data: QuestionsData): AgeGenderModel {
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

  const groups: AgeGroupView[] = age.groups.map((group) => ({
    key: group.key,
    label: group.label,
    short: group.short,
    r4Label: pct1(group.r4_avg12),
    r8Label: pct1(group.r8_avg12),
    r4WidthPct: Math.max(2, (group.r4_avg12 / scaleMax) * 100).toFixed(1),
    r8WidthPct: Math.max(2, (group.r8_avg12 / scaleMax) * 100).toFixed(1),
    employmentLabel: pct1(group.employment_rate),
    participationLabel: pct1(group.participation_rate),
    note: noteFor(group.key),
  }));

  const women = gender.groups.women;
  const men = gender.groups.men;

  return {
    monthShort: month,
    windowLabel: window,
    employmentWindowLabel: empWindow,
    genderMonthShort: gMonth,
    olderSeasonallyAdjustedLabel: older
      ? pct1(older.seasonally_adjusted.employment_rate)
      : "63.8%",
    olderUnadjustedLabel: older
      ? pct1(older.unadjusted.employment_rate)
      : "64.0%",
    groups,
    women: {
      unemploymentLabel: pct1(women.unemployment_rate),
      employmentLabel: pct1(women.employment_rate),
      participationLabel: pct1(women.participation_rate),
    },
    men: {
      unemploymentLabel: pct1(men.unemployment_rate),
      employmentLabel: pct1(men.employment_rate),
      participationLabel: pct1(men.participation_rate),
    },
  };
}

export interface QuestionsQaModel {
  monthShort: string;
  landingGapR4: string;
  landingGapR5: string;
  landedLe5Unemployment: string;
  landed5To10Unemployment: string;
  landedGt10Unemployment: string;
  bornCanadaUnemployment: string;
  landedEmployment15Plus: string;
  bornEmployment15Plus: string;
  landedEmployment25To54: string;
  bornEmployment25To54: string;
  landedUnemployment25To54: string;
  bornUnemployment25To54: string;
  standardizedEmployment: string;
  womenUnemployment: string;
  menUnemployment: string;
  womenParticipation: string;
  menParticipation: string;
  womenEmployment: string;
  menEmployment: string;
  olderUnemployment55Plus: string;
  primeUnemployment25To54: string;
  olderEmploymentRate: string;
  olderSeasonallyAdjustedEmployment: string;
  olderUnadjustedEmployment: string;
  whyDiscouraged: string;
  whyDiscouragedShareLf: string;
  whyDiscouragedShareNilf: string;
  whyNilfWantedWork: string;
  whyRatesLatestR4: string;
  whyRatesLatestR5: string;
  whyRatesLatestR8: string;
  whyWeightedR4: string;
  whyWeightedR5: string;
  whyR5MinusR4: string;
}

export function buildQuestionsQaModel(data: QuestionsData): QuestionsQaModel {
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
  const check = pumf?.published_check;

  return {
    monthShort: monthShort(imm.month),
    landingGapR4: g25?.gap_r4_vs_non_immigrant.toFixed(1) ?? "2.3",
    landingGapR5: g25?.gap_r5_vs_non_immigrant.toFixed(1) ?? "2.2",
    landedLe5Unemployment: pct1(
      groups.landed_le_5?.rates["25_54"].unemployment ?? 0,
    ),
    landed5To10Unemployment: pct1(
      groups.landed_5_10?.rates["25_54"].unemployment ?? 0,
    ),
    landedGt10Unemployment: pct1(
      groups.landed_gt_10?.rates["25_54"].unemployment ?? 0,
    ),
    bornCanadaUnemployment: pct1(
      groups.born_canada?.rates["25_54"].unemployment ?? 0,
    ),
    landedEmployment15Plus: pct1(landed["15_plus"].employment),
    bornEmployment15Plus: pct1(bornAgg["15_plus"].employment),
    landedEmployment25To54: pct1(landed["25_54"].employment),
    bornEmployment25To54: pct1(bornAgg["25_54"].employment),
    landedUnemployment25To54: pct1(landed["25_54"].unemployment),
    bornUnemployment25To54: pct1(bornAgg["25_54"].unemployment),
    standardizedEmployment: pct1(std.landed_all.employment),
    womenUnemployment: pct1(women.unemployment_rate),
    menUnemployment: pct1(men.unemployment_rate),
    womenParticipation: pct1(women.participation_rate),
    menParticipation: pct1(men.participation_rate),
    womenEmployment: pct1(women.employment_rate),
    menEmployment: pct1(men.employment_rate),
    olderUnemployment55Plus: pct1(ageGroups["55_plus"]?.r4_avg12 ?? 0),
    primeUnemployment25To54: pct1(ageGroups["25_54"]?.r4_avg12 ?? 0),
    olderEmploymentRate: pct1(ageGroups["55_plus"]?.employment_rate ?? 0),
    olderSeasonallyAdjustedEmployment: older
      ? pct1(older.seasonally_adjusted.employment_rate)
      : "63.8%",
    olderUnadjustedEmployment: older
      ? pct1(older.unadjusted.employment_rate)
      : "64.0%",
    whyDiscouraged: why ? formatInt(why.discouraged) : "29,431",
    whyDiscouragedShareLf: why
      ? `${why.discouraged_share_of_lf.toFixed(2)}%`
      : "0.13%",
    whyDiscouragedShareNilf: why
      ? pct1(why.discouraged_share_of_nilf_wanted_work)
      : "6.6%",
    whyNilfWantedWork: why ? formatInt(why.nilf_wanted_work) : "442,725",
    whyRatesLatestR4: why ? pct1(why.rates_latest.R4) : "6.0%",
    whyRatesLatestR5: why ? pct1(why.rates_latest.R5) : "6.1%",
    whyRatesLatestR8: why ? pct1(why.rates_latest.R8) : "8.1%",
    whyWeightedR4: check ? pct3(check.pumf_weighted_r4_3dp) : "5.974%",
    whyWeightedR5: check ? pct3(check.pumf_weighted_r5_3dp) : "6.097%",
    whyR5MinusR4: why ? why.r5_minus_r4_pp.toFixed(2) : "0.12",
  };
}
