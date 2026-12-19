import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { z } from "zod";
import {
  type LabourData,
  LabourDatasetSchema,
  type QuestionsData,
  QuestionsDatasetSchema,
} from "./data/schemas";

function readJson(filename: string): unknown {
  const path = resolve(process.cwd(), "public", "data", filename);
  const text = readFileSync(path, "utf8");
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON in public/data/${filename}: ${message}`);
  }
}

function schemaError(filename: string, error: z.ZodError): Error {
  const issues = error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
  return new Error(`Invalid public/data/${filename}: ${issues}`);
}

export function loadLabourData(): LabourData {
  const result = LabourDatasetSchema.safeParse(readJson("labour.json"));
  if (!result.success) {
    throw schemaError("labour.json", result.error);
  }
  return result.data;
}

export function loadQuestionsData(): QuestionsData {
  const result = QuestionsDatasetSchema.safeParse(readJson("questions.json"));
  if (!result.success) {
    throw schemaError("questions.json", result.error);
  }
  return result.data;
}
