export type { RateCode } from "./data/constants";
export { RATE_CODES } from "./data/constants";

export type {
  AgeContextData,
  AgeContextGroup,
  GenderContextData,
  GenderGroup,
  ImmigrantLanding,
  LabourData,
  LabourMeta,
  LandingAggregate,
  LandingGroup,
  LandingRates,
  MonthValue,
  OlderAgeContext,
  PumfGroup,
  PumfGroupBase,
  PumfScope,
  PumfSource,
  QuestionSource,
  QuestionsData,
  RatioPoint,
  SectorRow,
  SectorsData,
  Series,
  SeriesPoint,
  SourceMeta,
  WhyR5Moves,
} from "./data/schemas";

export type RateMode = "avg12" | "latest";

/** Compatibility alias for the canonical sector row shape. */
export type SectorTotal = import("./data/schemas").SectorRow;
