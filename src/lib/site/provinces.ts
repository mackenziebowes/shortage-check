import { monthLong, monthShort } from "../format";
import { avg12, latestPoint } from "../rates";
import type { LabourData, RatioPoint } from "../types";
import { lastOf, requireValue } from "./shared";
import type { SiteSummary } from "./summary";

export interface ProvinceModel {
  geo: string;
  isCanada: boolean;
  ratio: number;
  ratioMonthShort: string;
  ratioMonthLong: string;
  compareLead: string;
  compareTail: string;
  r4: { value: number; monthShort: string };
  r8: {
    avg: number;
    avgAsOfShort: string;
    latest: number;
    latestMonthShort: string;
  };
  jv: { rate: number; monthShort: string };
  low: { value: number; monthShort: string };
  monthsBelow: number;
  series: RatioPoint[];
}

export function buildProvinceModels(
  data: LabourData,
  summary: SiteSummary,
): ProvinceModel[] {
  const nationalLatest = lastOf(
    requireValue(data.ratio.Canada, "Canada ratio series"),
    "Canada ratio series",
  );
  const nationalRatio = nationalLatest[1];

  return data.geographies.map((geo) => {
    const series = requireValue(data.ratio[geo], `ratio ${geo}`);
    const latest = lastOf(series, `ratio ${geo}`);
    const r4 = latestPoint(
      requireValue(data.lfs[geo]?.unemployment_rate, `unemployment ${geo}`),
    );
    const r8Series = requireValue(data.rates[geo]?.R8, `R8 ${geo}`);
    const r8Avg = avg12(r8Series);
    const r8Latest = latestPoint(r8Series);
    const jv = latestPoint(
      requireValue(data.jv[geo]?.vacancy_rate, `vacancy rate ${geo}`),
    );
    const lowPoint = series.reduce((best, point) =>
      point[1] < best[1] ? point : best,
    );
    const isCanada = geo === "Canada";
    let compareLead = "National benchmark.";
    let compareTail = `Every province sits above the 1.0 line today. ${summary.provinces.lowest.geo} is lowest at ${summary.provinces.lowest.ratio.toFixed(2)}; ${summary.provinces.highest.geo} is highest at ${summary.provinces.highest.ratio.toFixed(2)}.`;
    if (!isCanada) {
      const delta = latest[1] - nationalRatio;
      compareLead =
        Math.abs(delta) < 0.005
          ? "level with"
          : delta > 0
            ? `${delta.toFixed(2)} above`
            : `${Math.abs(delta).toFixed(2)} below`;
      compareTail = `the national ratio of ${nationalRatio.toFixed(2)}.`;
    }
    return {
      geo,
      isCanada,
      ratio: latest[1],
      ratioMonthShort: monthShort(latest[0]),
      ratioMonthLong: monthLong(latest[0]),
      compareLead,
      compareTail,
      r4: { value: r4.value, monthShort: monthShort(r4.asOf) },
      r8: {
        avg: r8Avg.value,
        avgAsOfShort: monthShort(r8Avg.asOf),
        latest: r8Latest.value,
        latestMonthShort: monthShort(r8Latest.asOf),
      },
      jv: { rate: jv.value, monthShort: monthShort(jv.asOf) },
      low: { value: lowPoint[1], monthShort: monthShort(lowPoint[0]) },
      monthsBelow: series.filter((point) => point[1] < 1).length,
      series,
    };
  });
}

export function provinceOrder(
  models: ReadonlyArray<ProvinceModel>,
): ProvinceModel[] {
  const canada = models.find((model) => model.isCanada);
  const provinces = models
    .filter((model) => !model.isCanada)
    .sort((a, b) => a.ratio - b.ratio);
  return canada ? [canada, ...provinces] : provinces;
}
