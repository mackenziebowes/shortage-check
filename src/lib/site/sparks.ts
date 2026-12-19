import { rollingAvg } from "../rates";
import type { LabourData, Series } from "../types";
import { requireValue } from "./shared";

export interface ScoreSparks {
  r4: Series;
  r8: Series;
  r1: Series;
  jobs: Series;
}

export function buildScoreSparks(data: LabourData): ScoreSparks {
  const canada = requireValue(data.rates.Canada, "Canada rates series");
  const jobs = requireValue(data.jv.Canada?.vacancies, "Canada vacancies");
  return {
    r4: rollingAvg(requireValue(canada.R4, "Canada R4")).slice(-60),
    r8: rollingAvg(requireValue(canada.R8, "Canada R8")).slice(-60),
    r1: rollingAvg(requireValue(canada.R1, "Canada R1")).slice(-60),
    jobs: jobs.slice(-60),
  };
}
