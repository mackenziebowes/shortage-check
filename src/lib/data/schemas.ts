import { z } from "zod";

export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const SeriesPointSchema = z.tuple([MonthSchema, z.number()]);
export const RatioPointSchema = z.tuple([
  MonthSchema,
  z.number(),
  z.number(),
  z.number(),
  z.number().nullable(),
  z.number().nullable(),
]);

export const SectorRowSchema = z.object({
  industry: z.string(),
  vacancy_rate: z.number().nullable(),
  vacancies: z.number().nullable(),
  wage: z.number().nullable(),
});

export const SourceSchema = z.object({
  key: z.string(),
  id: z.string(),
  pid: z.string(),
  title: z.string(),
  cadence: z.string(),
  url: z.string().url(),
  csv: z.string().url(),
});

export const LabourDatasetSchema = z.object({
  meta: z.object({
    generated_at: z.string(),
    latest: z.object({
      lfs: MonthSchema,
      rates: MonthSchema,
      jv: MonthSchema,
      sectors: MonthSchema.nullable(),
    }),
    sources: z.array(SourceSchema),
    notes: z.array(z.string()),
  }),
  geographies: z.array(z.string()),
  rates: z.record(z.string(), z.record(z.string(), z.array(SeriesPointSchema))),
  lfs: z.record(
    z.string(),
    z.object({
      unemployment: z.array(SeriesPointSchema),
      unemployment_rate: z.array(SeriesPointSchema),
    }),
  ),
  jv: z.record(
    z.string(),
    z.object({
      vacancies: z.array(SeriesPointSchema),
      vacancy_rate: z.array(SeriesPointSchema),
    }),
  ),
  ratio: z.record(z.string(), z.array(RatioPointSchema)),
  sectors: z.object({
    quarter: MonthSchema.nullable(),
    total: SectorRowSchema.nullable(),
    industries: z.array(SectorRowSchema),
  }),
});

export const PumfGroupSchema = z.object({
  r4: z.number(),
  r5: z.number(),
  r5_minus_r4: z.number(),
  weighted: z.object({
    population: z.number(),
    labour_force: z.number(),
    unemployed: z.number(),
    discouraged: z.number(),
    nilf_wanted_work: z.number(),
    involuntary_part_time: z.number(),
  }),
  sample: z.object({
    n: z.number(),
    unemployed: z.number(),
    discouraged: z.number(),
    nilf_wanted_work: z.number(),
  }),
});

export const PumfSchema = z.object({
  month: MonthSchema,
  age_primary: z.string(),
  basis: z.string(),
  source: z.object({
    doi: z.string(),
    doi_url: z.string().url(),
    title: z.string(),
    publication_date: z.string().nullable(),
    version: z.number().nullable(),
    filename: z.string().nullable(),
    md5: z.string().nullable(),
  }),
  categories: z.array(z.object({ key: z.string(), label: z.string() })),
  scopes: z.record(
    z.string(),
    z.object({
      label: z.string(),
      groups: z.record(z.string(), PumfGroupSchema),
      all: PumfGroupSchema,
    }),
  ),
  published_check: z.object({
    month: MonthSchema,
    r4: z.number(),
    r5: z.number(),
    source_table: z.string(),
    pumf_weighted_r4: z.number(),
    pumf_weighted_r5: z.number(),
    pumf_weighted_r4_3dp: z.number(),
    pumf_weighted_r5_3dp: z.number(),
    matches_rounded: z.boolean(),
  }),
  category_note: z.string(),
});

export const QuestionsDatasetSchema = z.object({
  meta: z.object({
    generated_at: z.string(),
    latest: z.object({
      rates: MonthSchema,
      immigrants: MonthSchema,
      lfs: MonthSchema,
      pumf: MonthSchema.nullable(),
    }),
    sources: z.array(z.record(z.string(), z.unknown())),
    notes: z.array(z.string()),
  }),
  immigrant_landing: z.object({
    month: MonthSchema,
    window_start: MonthSchema,
    window_end: MonthSchema,
    groups: z.array(
      z.object({
        key: z.string(),
        rates: z.record(z.string(), z.object({ unemployment: z.number() })),
      }),
    ),
  }),
  pumf_r5: PumfSchema.nullable(),
  why_r5_moves: z.record(z.string(), z.unknown()).nullable(),
  age_context: z.object({
    month: MonthSchema,
    groups: z.array(z.object({ key: z.string(), r4_avg12: z.number() })),
  }),
  gender_context: z.object({
    month: MonthSchema,
    groups: z.record(
      z.string(),
      z.object({
        unemployment_rate: z.number(),
        employment_rate: z.number(),
        participation_rate: z.number(),
      }),
    ),
  }),
});
