import {
  AGE_META,
  IMMIGRANT_AGES,
  IMMIGRANT_GROUPS,
  IMMIGRANT_INDICATORS,
} from "./constants";
import { pySum, pythonRound } from "./rounding";
import type { RowSource } from "./statcan";

export function shiftMonth(month: string, delta: number): string {
  const [yearPart, monPart] = month.split("-");
  let year = Number(yearPart);
  let mon = Number(monPart) + delta;
  year += Math.floor((mon - 1) / 12);
  mon = ((((mon - 1) % 12) + 12) % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(mon).padStart(2, "0")}`;
}

export interface ImmigrantRates {
  unemployment: number;
  employment: number;
  participation: number;
}

export interface ImmigrantLanding {
  month: string;
  window_start: string;
  window_end: string;
  basis: string;
  age_primary: string;
  groups: Array<{
    key: string;
    label: string;
    short: string;
    rates: { "25_54": ImmigrantRates };
  }>;
  aggregates: Record<
    string,
    {
      key: string;
      population_15_plus: number;
      rates: Record<string, ImmigrantRates>;
    }
  >;
  population_age: Record<
    string,
    {
      label: string;
      unemployment: number;
      employment: number;
      participation: number;
    }
  >;
  age_shares_15_plus: Record<string, Record<string, number>>;
  standardized_15_plus: {
    basis: string;
    landed_all: ImmigrantRates;
    born_canada: ImmigrantRates;
  };
  outside_comparison_groups: {
    population_15_plus: number;
    share_15_plus: number;
  };
}

function pairKey(status: string, age: string, indicator: string): string {
  return `${status}\u0000${age}\u0000${indicator}`;
}

export async function parseImmigrants(
  rows: RowSource,
): Promise<ImmigrantLanding> {
  const wantedStatuses: Record<string, string> = {};
  for (const [key, label] of IMMIGRANT_GROUPS) {
    wantedStatuses[label] = key;
  }
  wantedStatuses["Landed immigrants"] = "landed_all";
  wantedStatuses["Born in Canada"] = "born_canada";
  wantedStatuses["Total population"] = "total_population";

  const collected = new Map<string, [string, number]>();
  for await (const row of rows) {
    if (
      row.GEO !== "Canada" ||
      row["Country of birth"] !== "Total - Country of birth" ||
      row.Gender !== "Total - Gender" ||
      row.Statistics !== "Estimate" ||
      !row.VALUE
    ) {
      continue;
    }
    const status =
      row["Immigrant status"] !== undefined
        ? wantedStatuses[row["Immigrant status"]]
        : undefined;
    const ageKey =
      row["Age group"] !== undefined
        ? IMMIGRANT_AGES[row["Age group"]]
        : undefined;
    const indicator =
      row["Labour force characteristics"] !== undefined
        ? IMMIGRANT_INDICATORS[row["Labour force characteristics"]]
        : undefined;
    if (!status || !ageKey || !indicator) {
      continue;
    }
    const date = row.REF_DATE ?? "";
    const key = pairKey(status, ageKey, indicator);
    const previous = collected.get(key);
    if (previous === undefined || date > previous[0]) {
      collected.set(key, [date, Number(row.VALUE)]);
    }
  }

  let month: string | null =
    collected.get(pairKey("landed_all", "25_54", "unemployment"))?.[0] ?? null;
  if (!month) {
    throw new Error(
      "Immigrant table is missing the headline landed-immigrant series",
    );
  }
  const resolvedMonth = month;

  const requireValue = (
    status: string,
    age: string,
    indicator: string,
  ): number => {
    const key = pairKey(status, age, indicator);
    const entry = collected.get(key);
    if (entry === undefined) {
      throw new Error(`Immigrant table missing ${status} ${age} ${indicator}`);
    }
    if (entry[0] !== resolvedMonth) {
      throw new Error(
        `Immigrant table misaligned latest month for ${status} ${age} ${indicator}`,
      );
    }
    return entry[1];
  };

  const rates = (status: string, age: string): ImmigrantRates => ({
    unemployment: pythonRound(requireValue(status, age, "unemployment"), 1),
    employment: pythonRound(requireValue(status, age, "employment"), 1),
    participation: pythonRound(requireValue(status, age, "participation"), 1),
  });

  const windowStart = shiftMonth(resolvedMonth, -2);

  const groups: ImmigrantLanding["groups"] = [];
  for (const [key, , label, short] of IMMIGRANT_GROUPS) {
    const group = {
      key,
      label,
      short,
      rates: {} as { "25_54": ImmigrantRates },
    };
    for (const indicator of ["unemployment", "employment", "participation"]) {
      requireValue(key, "25_54", indicator);
    }
    group.rates["25_54"] = rates(key, "25_54");
    groups.push(group);
  }

  const aggregates: ImmigrantLanding["aggregates"] = {};
  for (const key of ["landed_all", "born_canada"]) {
    aggregates[key] = {
      key,
      population_15_plus: pythonRound(
        requireValue(key, "15_plus", "population") * 1000,
      ),
      rates: {},
    };
    for (const age of ["25_54", "15_plus"]) {
      for (const indicator of ["unemployment", "employment", "participation"]) {
        requireValue(key, age, indicator);
      }
      aggregates[key].rates[age] = rates(key, age);
    }
    for (const age of ["15_24", "25_54", "55_plus", "15_plus"]) {
      requireValue(key, age, "population");
    }
  }

  const populationAge: ImmigrantLanding["population_age"] = {};
  for (const [ageKey, ageLabel] of AGE_META) {
    for (const indicator of ["unemployment", "employment", "participation"]) {
      requireValue("total_population", ageKey, indicator);
    }
    populationAge[ageKey] = {
      label: ageLabel,
      unemployment: pythonRound(
        requireValue("total_population", ageKey, "unemployment"),
        1,
      ),
      employment: pythonRound(
        requireValue("total_population", ageKey, "employment"),
        1,
      ),
      participation: pythonRound(
        requireValue("total_population", ageKey, "participation"),
        1,
      ),
    };
  }
  requireValue("total_population", "15_plus", "population");
  requireValue("total_population", "15_plus", "unemployment");
  requireValue("total_population", "15_plus", "employment");
  requireValue("total_population", "15_plus", "participation");

  const ageKeys = ["15_24", "25_54", "55_plus"] as const;
  const bornWeights: Record<string, number> = {};
  for (const age of ageKeys) {
    bornWeights[age] = requireValue("born_canada", age, "population");
  }
  const bornTotal = pySum(ageKeys.map((age) => bornWeights[age] ?? 0));
  const standardized: Record<string, ImmigrantRates> = {};
  for (const status of ["landed_all", "born_canada"]) {
    const statusRates = {} as ImmigrantRates;
    for (const indicator of [
      "unemployment",
      "employment",
      "participation",
    ] as const) {
      const terms = ageKeys.map(
        (age) =>
          (requireValue(status, age, indicator) * (bornWeights[age] ?? 0)) /
          bornTotal,
      );
      statusRates[indicator] = pythonRound(pySum(terms), 2);
    }
    standardized[status] = statusRates;
  }

  const ageShares: Record<string, Record<string, number>> = {};
  for (const status of ["landed_all", "born_canada"]) {
    const totalPop = requireValue(status, "15_plus", "population");
    const shares: Record<string, number> = {};
    for (const age of ageKeys) {
      shares[age] = pythonRound(
        (requireValue(status, age, "population") / totalPop) * 100,
        1,
      );
    }
    ageShares[status] = shares;
  }

  const totalPop15Plus = requireValue(
    "total_population",
    "15_plus",
    "population",
  );
  const landedPop = requireValue("landed_all", "15_plus", "population");
  const bornPop = requireValue("born_canada", "15_plus", "population");
  const outsidePop = totalPop15Plus - landedPop - bornPop;
  month = resolvedMonth;

  return {
    month,
    window_start: windowStart,
    window_end: month,
    basis: `Three-month moving average ending ${month} (${windowStart} to ${month}), unadjusted; Canada excluding territories; total gender; table 14-10-0471-01`,
    age_primary: "25_54",
    groups,
    aggregates,
    population_age: populationAge,
    age_shares_15_plus: ageShares,
    standardized_15_plus: {
      basis:
        "Direct standardisation to the born-in-Canada 15+ age mix (15–24, 25–54, 55+); table 14-10-0471-01",
      landed_all: standardized.landed_all as ImmigrantRates,
      born_canada: standardized.born_canada as ImmigrantRates,
    },
    outside_comparison_groups: {
      population_15_plus: pythonRound(outsidePop * 1000),
      share_15_plus: pythonRound((outsidePop / totalPop15Plus) * 100, 1),
    },
  };
}
