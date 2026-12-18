import { describe, expect, it } from "vitest";
import type { Row } from "./csv";
import { parseImmigrants, shiftMonth } from "./immigrants";

describe("shiftMonth", () => {
  it("shifts across year boundaries", () => {
    expect(shiftMonth("2026-11", -2)).toBe("2026-09");
    expect(shiftMonth("2026-01", -2)).toBe("2025-11");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-12", 12)).toBe("2027-12");
    expect(shiftMonth("2026-06", -18)).toBe("2024-12");
  });
});

interface StatusSpec {
  label: string;
  status: string;
  age: string;
  characteristics: string;
  value: string;
  date?: string;
  geo?: string;
  country?: string;
  gender?: string;
  statistics?: string;
}

function immigrantRow(spec: StatusSpec): Row {
  return {
    GEO: spec.geo ?? "Canada",
    "Country of birth": spec.country ?? "Total - Country of birth",
    Gender: spec.gender ?? "Total - Gender",
    Statistics: spec.statistics ?? "Estimate",
    "Immigrant status": spec.label,
    "Age group": spec.age,
    "Labour force characteristics": spec.characteristics,
    REF_DATE: spec.date ?? "2026-11",
    VALUE: spec.value,
  };
}

function baseFixtures(): Row[] {
  const rows: Row[] = [];
  const groups: Array<[string, string]> = [
    ["Immigrants, landed 5 or less years earlier", "landed_le_5"],
    ["Immigrants, landed more than 5 to 10 years earlier", "landed_5_10"],
    ["Immigrants, landed more than 10 years earlier", "landed_gt_10"],
    ["Born in Canada", "born_canada"],
    ["Landed immigrants", "landed_all"],
    ["Total population", "total_population"],
  ];
  const ages: Array<[string, string]> = [
    ["25 to 54 years", "25_54"],
    ["15 years and over", "15_plus"],
    ["15 to 24 years", "15_24"],
    ["55 years and over", "55_plus"],
  ];
  const indicators: Array<[string, string, string]> = [
    ["Unemployment rate", "unemployment", "5.0"],
    ["Employment rate", "employment", "60.0"],
    ["Participation rate", "participation", "65.0"],
    ["Population", "population", "1000.0"],
  ];
  for (const [label] of groups) {
    for (const [ageLabel] of ages) {
      for (const [characteristic, , value] of indicators) {
        rows.push(
          immigrantRow({
            label,
            status: "",
            age: ageLabel,
            characteristics: characteristic,
            value,
          }),
        );
      }
    }
  }
  // Older point should lose to the latest one.
  rows.push(
    immigrantRow({
      label: "Landed immigrants",
      status: "",
      age: "25 to 54 years",
      characteristics: "Unemployment rate",
      value: "99",
      date: "2026-10",
    }),
  );
  // Same-date later row should not replace the first value.
  rows.push(
    immigrantRow({
      label: "Landed immigrants",
      status: "",
      age: "25 to 54 years",
      characteristics: "Unemployment rate",
      value: "88",
      date: "2026-11",
    }),
  );
  return rows;
}

function customize(
  rows: Row[],
  label: string,
  age: string,
  characteristic: string,
  value: string,
  date = "2026-11",
): Row[] {
  return rows.map((row) =>
    row["Immigrant status"] === label &&
    row["Age group"] === age &&
    row["Labour force characteristics"] === characteristic &&
    row.REF_DATE === date
      ? { ...row, VALUE: value }
      : row,
  );
}

describe("parseImmigrants", () => {
  it("builds the immigrant landing dataset", async () => {
    let rows = baseFixtures();
    rows = customize(
      rows,
      "Immigrants, landed 5 or less years earlier",
      "25 to 54 years",
      "Unemployment rate",
      "7.06",
    );
    // Give landed_all and born_canada distinct population values.
    let withPop = customize(
      rows,
      "Landed immigrants",
      "15 years and over",
      "Population",
      "8000.0",
    );
    for (const age of [
      "15 to 24 years",
      "25 to 54 years",
      "55 years and over",
    ]) {
      withPop = customize(
        withPop,
        "Landed immigrants",
        age,
        "Population",
        "2000.0",
      );
      withPop = customize(
        withPop,
        "Born in Canada",
        age,
        "Population",
        "5000.0",
      );
    }
    const withBornPop = customize(
      withPop,
      "Born in Canada",
      "15 years and over",
      "Population",
      "20000.0",
    );
    const withTotalPop = customize(
      withBornPop,
      "Total population",
      "15 years and over",
      "Population",
      "30000.0",
    );
    const result = await parseImmigrants(withTotalPop);
    expect(result.month).toBe("2026-11");
    expect(result.window_start).toBe("2026-09");
    expect(result.window_end).toBe("2026-11");
    expect(result.age_primary).toBe("25_54");
    expect(result.basis).toBe(
      "Three-month moving average ending 2026-11 (2026-09 to 2026-11), unadjusted; Canada excluding territories; total gender; table 14-10-0471-01",
    );
    expect(result.groups).toHaveLength(4);
    expect(result.groups[0]).toEqual({
      key: "landed_le_5",
      label: "Landed ≤5 years",
      short: "≤5 yrs",
      rates: {
        "25_54": {
          unemployment: 7.1,
          employment: 60,
          participation: 65,
        },
      },
    });
    expect(result.groups.map((group) => group.key)).toEqual([
      "landed_le_5",
      "landed_5_10",
      "landed_gt_10",
      "born_canada",
    ]);
    expect(result.aggregates.landed_all).toEqual({
      key: "landed_all",
      population_15_plus: 8_000_000,
      rates: {
        "25_54": { unemployment: 5, employment: 60, participation: 65 },
        "15_plus": { unemployment: 5, employment: 60, participation: 65 },
      },
    });
    expect(result.aggregates.born_canada?.population_15_plus).toBe(20_000_000);
    expect(result.population_age).toEqual({
      "15_24": {
        label: "15–24",
        unemployment: 5,
        employment: 60,
        participation: 65,
      },
      "25_54": {
        label: "25–54",
        unemployment: 5,
        employment: 60,
        participation: 65,
      },
      "55_plus": {
        label: "55+",
        unemployment: 5,
        employment: 60,
        participation: 65,
      },
    });
    expect(result.age_shares_15_plus).toEqual({
      landed_all: { "15_24": 25, "25_54": 25, "55_plus": 25 },
      born_canada: { "15_24": 25, "25_54": 25, "55_plus": 25 },
    });
    expect(result.standardized_15_plus).toEqual({
      basis:
        "Direct standardisation to the born-in-Canada 15+ age mix (15–24, 25–54, 55+); table 14-10-0471-01",
      landed_all: { unemployment: 5, employment: 60, participation: 65 },
      born_canada: { unemployment: 5, employment: 60, participation: 65 },
    });
    expect(result.outside_comparison_groups).toEqual({
      population_15_plus: 2_000_000,
      share_15_plus: 6.7,
    });
  });

  it("computes standardization and shares from age-specific values", async () => {
    let rows = baseFixtures();
    rows = customize(
      rows,
      "Born in Canada",
      "15 to 24 years",
      "Population",
      "1000.0",
    );
    rows = customize(
      rows,
      "Born in Canada",
      "25 to 54 years",
      "Population",
      "2000.0",
    );
    rows = customize(
      rows,
      "Born in Canada",
      "55 years and over",
      "Population",
      "1000.0",
    );
    rows = customize(
      rows,
      "Born in Canada",
      "15 years and over",
      "Population",
      "4000.0",
    );
    rows = customize(
      rows,
      "Landed immigrants",
      "15 years and over",
      "Population",
      "1000.0",
    );
    rows = customize(
      rows,
      "Landed immigrants",
      "15 to 24 years",
      "Employment rate",
      "40.0",
    );
    rows = customize(
      rows,
      "Landed immigrants",
      "25 to 54 years",
      "Employment rate",
      "70.0",
    );
    rows = customize(
      rows,
      "Landed immigrants",
      "55 years and over",
      "Employment rate",
      "20.0",
    );
    rows = customize(
      rows,
      "Born in Canada",
      "15 to 24 years",
      "Employment rate",
      "50.0",
    );
    rows = customize(
      rows,
      "Born in Canada",
      "25 to 54 years",
      "Employment rate",
      "80.0",
    );
    rows = customize(
      rows,
      "Born in Canada",
      "55 years and over",
      "Employment rate",
      "10.0",
    );
    rows = customize(
      rows,
      "Total population",
      "15 years and over",
      "Population",
      "6000.0",
    );
    const result = await parseImmigrants(rows);
    expect(result.standardized_15_plus.landed_all.employment).toBe(50);
    expect(result.standardized_15_plus.born_canada.employment).toBe(55);
    expect(result.age_shares_15_plus.born_canada).toEqual({
      "15_24": 25,
      "25_54": 50,
      "55_plus": 25,
    });
    expect(result.outside_comparison_groups).toEqual({
      population_15_plus: 1_000_000,
      share_15_plus: 16.7,
    });
  });

  it("ignores unrelated rows and rejects missing or misaligned data", async () => {
    const rows = baseFixtures();
    rows.push(
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "25 to 54 years",
        characteristics: "Unemployment rate",
        value: "1",
        geo: "Ontario",
      }),
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "25 to 54 years",
        characteristics: "Unemployment rate",
        value: "1",
        country: "Other",
      }),
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "25 to 54 years",
        characteristics: "Unemployment rate",
        value: "1",
        gender: "Women+",
      }),
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "25 to 54 years",
        characteristics: "Unemployment rate",
        value: "1",
        statistics: "Standard error",
      }),
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "25 to 54 years",
        characteristics: "Unemployment rate",
        value: "",
      }),
      immigrantRow({
        label: "Unknown status",
        status: "",
        age: "25 to 54 years",
        characteristics: "Unemployment rate",
        value: "1",
      }),
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "15 to 64 years",
        characteristics: "Unemployment rate",
        value: "1",
      }),
      immigrantRow({
        label: "Landed immigrants",
        status: "",
        age: "25 to 54 years",
        characteristics: "Some other indicator",
        value: "1",
      }),
    );
    // Add a row dated after the reference month so require() catches misalignment.
    const misaligned = rows.map((row) =>
      row["Immigrant status"] === "Total population" &&
      row["Age group"] === "15 to 24 years" &&
      row["Labour force characteristics"] === "Employment rate"
        ? { ...row, REF_DATE: "2026-12" }
        : row,
    );
    await expect(parseImmigrants(misaligned)).rejects.toThrow(
      "Immigrant table misaligned latest month for total_population 15_24 employment",
    );

    const missingKey = rows.filter(
      (row) =>
        !(
          row["Immigrant status"] === "Born in Canada" &&
          row["Age group"] === "15 to 24 years" &&
          row["Labour force characteristics"] === "Population"
        ),
    );
    await expect(parseImmigrants(missingKey)).rejects.toThrow(
      "Immigrant table missing born_canada 15_24 population",
    );

    const noHeadline = rows.filter(
      (row) =>
        !(
          row["Immigrant status"] === "Landed immigrants" &&
          row["Age group"] === "25 to 54 years" &&
          row["Labour force characteristics"] === "Unemployment rate"
        ),
    );
    await expect(parseImmigrants(noHeadline)).rejects.toThrow(
      "Immigrant table is missing the headline landed-immigrant series",
    );

    const missingRate = rows.filter(
      (row) =>
        !(
          row["Immigrant status"] ===
            "Immigrants, landed 5 or less years earlier" &&
          row["Age group"] === "25 to 54 years" &&
          row["Labour force characteristics"] === "Participation rate"
        ),
    );
    await expect(parseImmigrants(missingRate)).rejects.toThrow(
      "Immigrant table missing landed_le_5 25_54 participation",
    );
  });
});
