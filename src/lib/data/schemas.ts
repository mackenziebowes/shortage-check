import { z } from "zod";
import { RATE_CODES } from "./constants";

export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const SeriesPointSchema = z.tuple([MonthSchema, z.number()]);
export type SeriesPoint = z.infer<typeof SeriesPointSchema>;
export type MonthValue = SeriesPoint;
export type Series = ReadonlyArray<SeriesPoint>;

export const RatioPointSchema = z.tuple([
  MonthSchema,
  z.number(),
  z.number(),
  z.number(),
  z.number().nullable(),
  z.number().nullable(),
]);
export type RatioPoint = z.infer<typeof RatioPointSchema>;

export const SectorRowSchema = z.strictObject({
  industry: z.string(),
  vacancy_rate: z.number(),
  vacancies: z.number(),
  wage: z.number(),
});
export type SectorRow = z.infer<typeof SectorRowSchema>;

export const SourceSchema = z.strictObject({
  key: z.string(),
  id: z.string(),
  pid: z.string(),
  title: z.string(),
  cadence: z.string(),
  url: z.url(),
  csv: z.url(),
});
export type SourceMeta = z.infer<typeof SourceSchema>;

const RateSeriesSchema = z.record(
  z.enum(RATE_CODES),
  z.array(SeriesPointSchema),
);

const LfsSeriesSchema = z.strictObject({
  unemployment: z.array(SeriesPointSchema),
  unemployment_rate: z.array(SeriesPointSchema),
});

const JvSeriesSchema = z.strictObject({
  vacancies: z.array(SeriesPointSchema),
  vacancy_rate: z.array(SeriesPointSchema),
});

const LabourMetaSchema = z.strictObject({
  generated_at: z.string(),
  latest: z.strictObject({
    lfs: MonthSchema,
    rates: MonthSchema,
    jv: MonthSchema,
    sectors: MonthSchema.nullable(),
  }),
  sources: z.array(SourceSchema),
  notes: z.array(z.string()),
});
export type LabourMeta = z.infer<typeof LabourMetaSchema>;

export const SectorsSchema = z.strictObject({
  quarter: MonthSchema,
  total: SectorRowSchema,
  industries: z.array(SectorRowSchema),
});
export type SectorsData = z.infer<typeof SectorsSchema>;

export const LabourDatasetSchema = z.strictObject({
  meta: LabourMetaSchema,
  geographies: z.array(z.string()),
  rates: z.record(z.string(), RateSeriesSchema),
  lfs: z.record(z.string(), LfsSeriesSchema),
  jv: z.record(z.string(), JvSeriesSchema),
  ratio: z.record(z.string(), z.array(RatioPointSchema)),
  sectors: SectorsSchema,
});
export type LabourData = z.infer<typeof LabourDatasetSchema>;

export const PumfGroupBaseSchema = z.strictObject({
  r4: z.number(),
  r5: z.number(),
  r5_minus_r4: z.number(),
  weighted: z.strictObject({
    population: z.number(),
    labour_force: z.number(),
    unemployed: z.number(),
    discouraged: z.number(),
    nilf_wanted_work: z.number(),
    involuntary_part_time: z.number(),
  }),
  sample: z.strictObject({
    n: z.number(),
    unemployed: z.number(),
    discouraged: z.number(),
    nilf_wanted_work: z.number(),
  }),
});
export type PumfGroupBase = z.infer<typeof PumfGroupBaseSchema>;

export const PumfGroupSchema = PumfGroupBaseSchema.extend({
  gap_r4_vs_non_immigrant: z.number(),
  gap_r5_vs_non_immigrant: z.number(),
  label: z.string(),
});
export type PumfGroup = z.infer<typeof PumfGroupSchema>;

const PUMF_GROUP_KEYS = new Set([
  "landed_le_10",
  "landed_gt_10",
  "non_immigrant",
]);

const PumfGroupsSchema = z
  .strictObject({
    landed_le_10: PumfGroupSchema,
    landed_gt_10: PumfGroupSchema,
    non_immigrant: PumfGroupSchema,
  })
  .catchall(PumfGroupSchema)
  .superRefine((groups, ctx) => {
    for (const key of Object.keys(groups)) {
      if (!PUMF_GROUP_KEYS.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: `Unrecognized PUMF group: ${key}`,
          path: [key],
        });
      }
    }
  });

export const PumfScopeSchema = z.strictObject({
  label: z.string(),
  groups: PumfGroupsSchema,
  all: PumfGroupBaseSchema,
});
export type PumfScope = z.infer<typeof PumfScopeSchema>;

export const PumfSourceSchema = z.strictObject({
  doi: z.string(),
  doi_url: z.url(),
  title: z.string(),
  publication_date: z.string().nullable(),
  version: z.number().nullable(),
  filename: z.string().nullable(),
  md5: z.string().nullable(),
});
export type PumfSource = z.infer<typeof PumfSourceSchema>;

export const PumfPublishedCheckSchema = z.strictObject({
  month: MonthSchema,
  r4: z.number(),
  r5: z.number(),
  source_table: z.string(),
  pumf_weighted_r4: z.number(),
  pumf_weighted_r5: z.number(),
  pumf_weighted_r4_3dp: z.number(),
  pumf_weighted_r5_3dp: z.number(),
  matches_rounded: z.boolean(),
});
export type PumfPublishedCheck = z.infer<typeof PumfPublishedCheckSchema>;

export const PumfSchema = z.strictObject({
  month: MonthSchema,
  age_primary: z.string(),
  basis: z.string(),
  source: PumfSourceSchema,
  categories: z.array(
    z.strictObject({
      key: z.string(),
      label: z.string(),
    }),
  ),
  scopes: z.strictObject({
    "25_54": PumfScopeSchema,
    "15_plus": PumfScopeSchema,
  }),
  published_check: PumfPublishedCheckSchema,
  category_note: z.string(),
});
export type PumfData = z.infer<typeof PumfSchema>;

const PublishedRatesSchema = z.strictObject({
  R4: z.number(),
  R5: z.number(),
  R6: z.number(),
  R7: z.number(),
  R8: z.number(),
});

export const WhyR5MovesSchema = z.strictObject({
  month: MonthSchema,
  published_month: MonthSchema,
  window_start: MonthSchema,
  window_end: MonthSchema,
  discouraged: z.number(),
  r5_minus_r4_pp: z.number(),
  nilf_wanted_work: z.number(),
  labour_force: z.number(),
  discouraged_share_of_lf: z.number(),
  discouraged_share_of_nilf_wanted_work: z.number(),
  involuntary_part_time: z.number(),
  rates_latest: PublishedRatesSchema,
  rates_avg12: PublishedRatesSchema,
  nilf_reasons: z.array(
    z.strictObject({
      code: z.number(),
      label: z.string(),
      weighted: z.number(),
      sample: z.number(),
    }),
  ),
  source: z.string(),
});
export type WhyR5Moves = z.infer<typeof WhyR5MovesSchema>;

export const LandingRatesSchema = z.strictObject({
  unemployment: z.number(),
  employment: z.number(),
  participation: z.number(),
});
export type LandingRates = z.infer<typeof LandingRatesSchema>;

const LandingGroupSchema = z.strictObject({
  key: z.string(),
  label: z.string(),
  short: z.string(),
  rates: z.strictObject({
    "25_54": LandingRatesSchema,
  }),
});
export type LandingGroup = z.infer<typeof LandingGroupSchema>;

const LandingAggregateSchema = z.strictObject({
  key: z.string(),
  population_15_plus: z.number(),
  rates: z.strictObject({
    "25_54": LandingRatesSchema,
    "15_plus": LandingRatesSchema,
  }),
});
export type LandingAggregate = z.infer<typeof LandingAggregateSchema>;

const LandingAggregatesSchema = z.strictObject({
  landed_all: LandingAggregateSchema,
  born_canada: LandingAggregateSchema,
});

const PopulationAgeValueSchema = LandingRatesSchema.extend({
  label: z.string(),
});

export const ImmigrantLandingSchema = z.strictObject({
  month: MonthSchema,
  window_start: MonthSchema,
  window_end: MonthSchema,
  basis: z.string(),
  age_primary: z.string(),
  groups: z.array(LandingGroupSchema),
  aggregates: LandingAggregatesSchema,
  population_age: z.record(z.string(), PopulationAgeValueSchema),
  age_shares_15_plus: z.record(z.string(), z.record(z.string(), z.number())),
  standardized_15_plus: z.strictObject({
    basis: z.string(),
    landed_all: LandingRatesSchema,
    born_canada: LandingRatesSchema,
  }),
  outside_comparison_groups: z.strictObject({
    population_15_plus: z.number(),
    share_15_plus: z.number(),
  }),
});
export type ImmigrantLanding = z.infer<typeof ImmigrantLandingSchema>;

export const AgeContextGroupSchema = z.strictObject({
  key: z.string(),
  label: z.string(),
  short: z.string(),
  month: MonthSchema,
  r1_avg12: z.number(),
  r1_latest: z.number(),
  r4_avg12: z.number(),
  r4_latest: z.number(),
  r8_avg12: z.number(),
  r8_latest: z.number(),
  window_start: MonthSchema,
  window_end: MonthSchema,
  employment_rate: z.number(),
  participation_rate: z.number(),
  employment_month: MonthSchema,
});
export type AgeContextGroup = z.infer<typeof AgeContextGroupSchema>;

const AgeContextSnapshotSchema = z.strictObject({
  month: MonthSchema,
  employment_rate: z.number(),
  participation_rate: z.number(),
  unemployment_rate: z.number(),
});

export const OlderAgeContextSchema = z.strictObject({
  age_group: z.string(),
  basis: z.string(),
  seasonally_adjusted: AgeContextSnapshotSchema,
  unadjusted: AgeContextSnapshotSchema,
});
export type OlderAgeContext = z.infer<typeof OlderAgeContextSchema>;

export const AgeContextSchema = z.strictObject({
  month: MonthSchema,
  window_start: MonthSchema,
  window_end: MonthSchema,
  employment_month: MonthSchema,
  employment_window_start: MonthSchema,
  basis: z.string(),
  groups: z.array(AgeContextGroupSchema),
  older_55_64: OlderAgeContextSchema,
});
export type AgeContextData = z.infer<typeof AgeContextSchema>;

export const GenderGroupSchema = z.strictObject({
  label: z.string(),
  month: MonthSchema,
  unemployment_rate: z.number(),
  employment_rate: z.number(),
  participation_rate: z.number(),
});
export type GenderGroup = z.infer<typeof GenderGroupSchema>;

export const GenderContextSchema = z.strictObject({
  month: MonthSchema,
  age_group: z.string(),
  basis: z.string(),
  groups: z.strictObject({
    women: GenderGroupSchema,
    men: GenderGroupSchema,
    total: GenderGroupSchema,
  }),
});
export type GenderContextData = z.infer<typeof GenderContextSchema>;

export const QuestionStatcanSourceSchema = SourceSchema.extend({
  use: z.string(),
});
export type QuestionStatcanSource = z.infer<typeof QuestionStatcanSourceSchema>;

export const PumfQuestionSourceSchema = z.strictObject({
  key: z.string(),
  id: z.string(),
  doi: z.string(),
  title: z.string(),
  cadence: z.string(),
  url: z.url(),
  publication_date: z.string().nullable(),
  use: z.string(),
});
export type PumfQuestionSource = z.infer<typeof PumfQuestionSourceSchema>;

export const QuestionSourceSchema = z.union([
  QuestionStatcanSourceSchema,
  PumfQuestionSourceSchema,
]);
export type QuestionSource = z.infer<typeof QuestionSourceSchema>;

export const QuestionsDatasetSchema = z
  .strictObject({
    meta: z.strictObject({
      generated_at: z.string(),
      latest: z.strictObject({
        rates: MonthSchema,
        immigrants: MonthSchema,
        lfs: MonthSchema,
        pumf: MonthSchema.nullable(),
      }),
      sources: z.array(QuestionSourceSchema),
      notes: z.array(z.string()),
    }),
    immigrant_landing: ImmigrantLandingSchema,
    pumf_r5: PumfSchema.nullable(),
    why_r5_moves: WhyR5MovesSchema.nullable(),
    age_context: AgeContextSchema,
    gender_context: GenderContextSchema,
  })
  .superRefine((data, ctx) => {
    if ((data.pumf_r5 === null) !== (data.why_r5_moves === null)) {
      ctx.addIssue({
        code: "custom",
        message:
          "pumf_r5 and why_r5_moves must both be present or both be null",
        path: [data.pumf_r5 === null ? "pumf_r5" : "why_r5_moves"],
      });
    }
  });
export type QuestionsData = z.infer<typeof QuestionsDatasetSchema>;
