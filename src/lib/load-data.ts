import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { LabourData, QuestionsData } from "./types";

function readJson<T>(filename: string): T {
  const path = resolve(process.cwd(), "public", "data", filename);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

export function loadLabourData(): LabourData {
  const data = readJson<LabourData>("labour.json");
  if (
    !data.meta ||
    !Array.isArray(data.geographies) ||
    !data.rates?.Canada ||
    !data.ratio?.Canada
  ) {
    throw new Error("public/data/labour.json is missing required fields");
  }
  return data;
}

export function loadQuestionsData(): QuestionsData {
  const data = readJson<QuestionsData>("questions.json");
  if (
    !data.meta ||
    !data.immigrant_landing ||
    !data.age_context ||
    !data.gender_context
  ) {
    throw new Error("public/data/questions.json is missing required fields");
  }
  return data;
}
