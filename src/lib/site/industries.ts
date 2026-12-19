import { SECTOR_SHORT } from "@/content/rates";
import type { LabourData, SectorRow } from "../types";
import { requireValue } from "./shared";

export interface SectorView {
  code: string;
  fullName: string;
  shortName: string;
  vacancyRate: number;
  vacancies: number;
  wage: number;
  aboveTotal: boolean;
}

export interface IndustryModel {
  totalRate: number;
  totalWage: number;
  totalVacancies: number;
  rows: SectorView[];
  top: SectorView;
  mostVacancies: SectorView;
  lowest: SectorView;
}

export function sectorCode(industry: string): string {
  const match = industry.match(/\[([^\]]+)\]$/);
  return match?.[1] ?? "";
}

export function sectorFullName(industry: string): string {
  return industry.replace(/\s*\[[^\]]+\]$/, "");
}

export function buildIndustryModel(data: LabourData): IndustryModel {
  const total = data.sectors.total;
  const rows: SectorView[] = data.sectors.industries.map((row: SectorRow) => {
    const code = sectorCode(row.industry);
    const fullName = sectorFullName(row.industry);
    return {
      code,
      fullName,
      shortName: SECTOR_SHORT[code] ?? fullName,
      vacancyRate: row.vacancy_rate,
      vacancies: row.vacancies ?? 0,
      wage: row.wage,
      aboveTotal: row.vacancy_rate > total.vacancy_rate,
    };
  });
  const top = requireValue(rows[0], "industry rows");
  const mostVacancies = rows.reduce(
    (best, row) => (row.vacancies > best.vacancies ? row : best),
    top,
  );
  const lowest = rows[rows.length - 1] as SectorView;
  return {
    totalRate: total.vacancy_rate,
    totalWage: total.wage,
    totalVacancies: total.vacancies,
    rows,
    top,
    mostVacancies,
    lowest,
  };
}
