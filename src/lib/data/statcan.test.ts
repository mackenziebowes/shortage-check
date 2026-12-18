import { describe, expect, it } from "vitest";
import { GEOS } from "./constants";
import type { Row } from "./csv";
import { parseJv, parseLfs, parseRates, parseSectors } from "./statcan";

const MONTHS_2025 = [
  "2025-01",
  "2025-02",
  "2025-03",
  "2025-04",
  "2025-05",
  "2025-06",
  "2025-07",
  "2025-08",
  "2025-09",
  "2025-10",
  "2025-11",
  "2025-12",
];

function ratesRow(overrides: Partial<Row>): Row {
  return {
    GEO: "Canada",
    Gender: "Total - Gender",
    "Age group": "15 years and over",
    REF_DATE: "2025-12",
    "Supplementary unemployment rates": "R4 - unemployed",
    VALUE: "5.0",
    ...overrides,
  };
}

function ageSeriesRows(): Row[] {
  const rows: Row[] = [];
  const ageGroups: Record<string, string> = {
    "15 to 24 years": "R1",
    "25 to 54 years": "R4",
    "55 years and over": "R8",
  };
  const codes: Array<["R1" | "R4" | "R8", string]> = [
    ["R1", "10"],
    ["R4", "5"],
    ["R8", "7"],
  ];
  for (const age of Object.keys(ageGroups)) {
    for (const [code, value] of codes) {
      for (const month of MONTHS_2025) {
        rows.push(
          ratesRow({
            "Age group": age,
            REF_DATE: month,
            "Supplementary unemployment rates": `${code} - label`,
            VALUE: value,
          }),
        );
      }
    }
  }
  return rows;
}

describe("parseRates", () => {
  it("parses main series and age context windows", async () => {
    const rows: Row[] = [
      ...ageSeriesRows(),
      // Older point before 1996 is excluded.
      ratesRow({
        "Age group": "15 to 24 years",
        REF_DATE: "1995-12",
        "Supplementary unemployment rates": "R1 - label",
        VALUE: "99",
      }),
      // Main Canada series, supplied out of chronological order.
      ratesRow({
        REF_DATE: "2025-12",
        "Supplementary unemployment rates": "R4 - label",
        VALUE: "6.1",
      }),
      ratesRow({
        REF_DATE: "2025-11",
        "Supplementary unemployment rates": "R4 - label",
        VALUE: "6.0",
      }),
      ratesRow({
        REF_DATE: "2025-12",
        "Supplementary unemployment rates": "R1 - label",
        VALUE: "1.5",
      }),
      ratesRow({ GEO: "Ontario", REF_DATE: "2025-12", VALUE: "7.2" }),
      // Ignored rows.
      ratesRow({
        GEO: "Ontario",
        REF_DATE: "2025-12",
        Gender: "Women+",
        VALUE: "9.9",
      }),
      ratesRow({
        GEO: "Ontario",
        REF_DATE: "2025-12",
        "Age group": "15 to 24 years",
        VALUE: "9.9",
      }),
      ratesRow({ GEO: "Ontario", REF_DATE: "1995-12", VALUE: "9.9" }),
      ratesRow({ GEO: "Ontario", REF_DATE: "2025-12", VALUE: "" }),
      ratesRow({ GEO: "Atlantis", REF_DATE: "2025-12", VALUE: "9.9" }),
      ratesRow({
        REF_DATE: "2025-12",
        "Supplementary unemployment rates": "R9 - unknown",
        VALUE: "9.9",
      }),
      ratesRow({
        REF_DATE: "2025-12",
        "Supplementary unemployment rates": "X",
        VALUE: "9.9",
      }),
      ratesRow({
        GEO: "Canada",
        REF_DATE: "2025-12",
        "Age group": "15 years and over",
        "Supplementary unemployment rates": "R2 - label",
        VALUE: "2.0",
      }),
    ];
    const { data, ageContext } = await parseRates(rows);
    expect(Object.keys(data)).toEqual([...GEOS]);
    expect(Object.keys(data.Canada ?? {})).toEqual([
      "R1",
      "R2",
      "R3",
      "R4",
      "R5",
      "R6",
      "R7",
      "R8",
    ]);
    expect(data.Canada?.R4).toEqual([
      ["2025-12", 6.1],
      ["2025-11", 6.0],
    ]);
    expect(data.Canada?.R1).toEqual([["2025-12", 1.5]]);
    expect(data.Canada?.R2).toEqual([["2025-12", 2.0]]);
    expect(data.Ontario?.R4).toEqual([["2025-12", 7.2]]);
    expect(ageContext["15_24"]).toEqual({
      month: "2025-12",
      r1_avg12: 10,
      r1_latest: 10,
      r4_avg12: 5,
      r4_latest: 5,
      r8_avg12: 7,
      r8_latest: 7,
      window_start: "2025-01",
      window_end: "2025-12",
    });
    expect(ageContext["25_54"]?.window_start).toBe("2025-01");
    expect(ageContext["55_plus"]?.month).toBe("2025-12");
  });

  it("calculates trailing averages with Python sum compensation", async () => {
    const rows: Row[] = [];
    const values = [6.8, 7.4, 7.8, 7.9, 7.7, 7.2, 6.6, 7.5, 7.7, 6.6, 6.5, 6.4];
    const ageGroups = ["15 to 24 years", "25 to 54 years", "55 years and over"];
    for (const age of ageGroups) {
      for (const month of MONTHS_2025) {
        const index = MONTHS_2025.indexOf(month);
        const value = age === "25 to 54 years" ? values[index] : 5;
        rows.push(
          ratesRow({
            "Age group": age,
            REF_DATE: month,
            "Supplementary unemployment rates": "R4 - label",
            VALUE: String(value),
          }),
        );
        for (const code of ["R1", "R8"]) {
          rows.push(
            ratesRow({
              "Age group": age,
              REF_DATE: month,
              "Supplementary unemployment rates": `${code} - label`,
              VALUE: "5",
            }),
          );
        }
      }
    }
    const { ageContext } = await parseRates(rows);
    expect(ageContext["25_54"]?.r4_avg12).toBe(7.17);
  });

  it("rejects misaligned and short age series", async () => {
    const misaligned = ageSeriesRows().filter(
      (row) =>
        !(
          row["Age group"] === "15 to 24 years" &&
          row["Supplementary unemployment rates"]?.startsWith("R4") &&
          row.REF_DATE === "2025-12"
        ),
    );
    await expect(parseRates(misaligned)).rejects.toThrow(
      "Age-specific rate series missing or misaligned for 15_24",
    );

    const short = ageSeriesRows().filter((row) => row.REF_DATE !== "2025-01");
    await expect(parseRates(short)).rejects.toThrow(
      "Short age-specific rate series: 15_24 R1",
    );
  });
});

function lfsRow(overrides: Partial<Row>): Row {
  return {
    GEO: "Canada",
    "Labour force characteristics": "Unemployment rate",
    Gender: "Total - Gender",
    "Age group": "15 years and over",
    Statistics: "Estimate",
    "Data type": "Seasonally adjusted",
    REF_DATE: "2025-12",
    VALUE: "5.0",
    ...overrides,
  };
}

function lfsFixtureRows(): Row[] {
  const rows: Row[] = [];
  const metrics = [
    "Unemployment rate",
    "Employment rate",
    "Participation rate",
  ];
  const genders = ["Women+", "Men+", "Total - Gender"];
  for (const gender of genders) {
    for (const metric of metrics) {
      rows.push(
        lfsRow({
          Gender: gender,
          "Age group": "25 to 54 years",
          "Labour force characteristics": metric,
          REF_DATE: "2025-11",
          VALUE: "1.1",
        }),
      );
      rows.push(
        lfsRow({
          Gender: gender,
          "Age group": "25 to 54 years",
          "Labour force characteristics": metric,
          REF_DATE: "2025-12",
          VALUE:
            gender === "Women+" ? "4.2" : gender === "Men+" ? "4.4" : "4.3",
        }),
      );
    }
  }
  for (const dtype of ["Seasonally adjusted", "Unadjusted"]) {
    for (const metric of metrics) {
      rows.push(
        lfsRow({
          Gender: "Total - Gender",
          "Age group": "55 to 64 years",
          "Labour force characteristics": metric,
          "Data type": dtype,
          REF_DATE: "2025-12",
          VALUE: dtype === "Seasonally adjusted" ? "7.0" : "7.5",
        }),
      );
    }
  }
  // Main series.
  rows.push(
    lfsRow({ "Labour force characteristics": "Unemployment", VALUE: "1000.5" }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      VALUE: "6.1",
    }),
  );
  rows.push(
    lfsRow({
      GEO: "Ontario",
      "Labour force characteristics": "Unemployment",
      VALUE: "400",
    }),
  );
  rows.push(
    lfsRow({
      GEO: "Ontario",
      "Labour force characteristics": "Unemployment",
      REF_DATE: "2025-11",
      VALUE: "390",
    }),
  );
  // Ignored rows.
  rows.push(
    lfsRow({ "Labour force characteristics": "Employment", VALUE: "999" }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      Gender: "Women+",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      "Age group": "15 to 24 years",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      "Data type": "Unadjusted",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      Statistics: "Standard error",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      REF_DATE: "1995-12",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({ "Labour force characteristics": "Unemployment rate", VALUE: "" }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Unemployment rate",
      GEO: "Atlantis",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Population",
      "Age group": "25 to 54 years",
      Gender: "Women+",
      VALUE: "99",
    }),
  );
  // Ignored older-gender combinations.
  rows.push(
    lfsRow({
      "Labour force characteristics": "Employment rate",
      "Age group": "55 to 64 years",
      Gender: "Women+",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Employment rate",
      "Age group": "55 to 64 years",
      "Data type": "Trend-cycle",
      VALUE: "99",
    }),
  );
  rows.push(
    lfsRow({
      "Labour force characteristics": "Employment rate",
      "Age group": "55 to 64 years",
      "Data type": "Unadjusted",
      REF_DATE: "1995-12",
      VALUE: "99",
    }),
  );
  return rows;
}

describe("parseLfs", () => {
  it("parses main series, gender context, and 55-64 context", async () => {
    const { data, genderContext } = await parseLfs(lfsFixtureRows());
    expect(data.Canada?.unemployment).toEqual([["2025-12", 1000.5]]);
    expect(data.Canada?.unemployment_rate).toEqual([["2025-12", 6.1]]);
    expect(data.Ontario?.unemployment).toEqual([
      ["2025-12", 400],
      ["2025-11", 390],
    ]);
    expect(Object.keys(genderContext.women)).toEqual([
      "month",
      "unemployment_rate",
      "employment_rate",
      "participation_rate",
    ]);
    expect(genderContext.women).toEqual({
      month: "2025-12",
      unemployment_rate: 4.2,
      employment_rate: 4.2,
      participation_rate: 4.2,
    });
    expect(genderContext.men.unemployment_rate).toBe(4.4);
    expect(genderContext.total.unemployment_rate).toBe(4.3);
    expect(genderContext.older_55_64).toEqual({
      age_group: "55–64",
      basis: "Total gender; table 14-10-0287-01",
      seasonally_adjusted: {
        month: "2025-12",
        employment_rate: 7,
        participation_rate: 7,
        unemployment_rate: 7,
      },
      unadjusted: {
        month: "2025-12",
        employment_rate: 7.5,
        participation_rate: 7.5,
        unemployment_rate: 7.5,
      },
    });
  });

  it("rejects misaligned gender and 55-64 series", async () => {
    const missingWomenMetric = lfsFixtureRows().filter(
      (row) =>
        !(
          row.Gender === "Women+" &&
          row["Age group"] === "25 to 54 years" &&
          row["Labour force characteristics"] === "Participation rate" &&
          row.REF_DATE === "2025-12"
        ),
    );
    await expect(parseLfs(missingWomenMetric)).rejects.toThrow(
      "Gender-specific LFS series missing or misaligned for women",
    );

    const missingOlderMetric = lfsFixtureRows().filter(
      (row) =>
        !(
          row["Age group"] === "55 to 64 years" &&
          row["Data type"] === "Seasonally adjusted" &&
          row["Labour force characteristics"] === "Participation rate"
        ),
    );
    await expect(parseLfs(missingOlderMetric)).rejects.toThrow(
      "55-64 LFS series missing or misaligned for sa",
    );
  });
});

describe("parseJv", () => {
  it("parses vacancy counts and rates, ignoring other rows", async () => {
    const rows: Row[] = [
      {
        GEO: "Canada",
        Statistics: "Job vacancies",
        REF_DATE: "2025-12",
        VALUE: "100",
      },
      {
        GEO: "Canada",
        Statistics: "Job vacancy rate",
        REF_DATE: "2025-12",
        VALUE: "2.5",
      },
      {
        GEO: "Ontario",
        Statistics: "Job vacancies",
        REF_DATE: "2025-12",
        VALUE: "40",
      },
      {
        GEO: "Ontario",
        Statistics: "Payroll employees",
        REF_DATE: "2025-12",
        VALUE: "999",
      },
      {
        GEO: "Atlantis",
        Statistics: "Job vacancies",
        REF_DATE: "2025-12",
        VALUE: "999",
      },
      {
        GEO: "Canada",
        Statistics: "Job vacancies",
        REF_DATE: "2025-11",
        VALUE: "",
      },
    ];
    const data = await parseJv(rows);
    expect(Object.keys(data)).toEqual([...GEOS]);
    expect(data.Canada).toEqual({
      vacancies: [["2025-12", 100]],
      vacancy_rate: [["2025-12", 2.5]],
    });
    expect(data.Ontario?.vacancies).toEqual([["2025-12", 40]]);
  });
});

function sectorRow(overrides: Partial<Row>): Row {
  return {
    GEO: "Canada",
    REF_DATE: "2025-04",
    "North American Industry Classification System (NAICS)":
      "Total, all industries",
    Statistics: "Job vacancies",
    VALUE: "100",
    SYMBOL: "",
    ...overrides,
  };
}

describe("parseSectors", () => {
  it("keeps the latest quarter, groups rows, and sorts industries", async () => {
    const rows: Row[] = [
      // Older quarter after the newest one is ignored.
      sectorRow({
        REF_DATE: "2025-01",
        "North American Industry Classification System (NAICS)":
          "Total, all industries",
        VALUE: "50",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Total, all industries",
        Statistics: "Job vacancy rate",
        VALUE: "3.1",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Total, all industries",
        Statistics: "Job vacancies",
        VALUE: "200",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Total, all industries",
        Statistics: "Average offered hourly wage",
        VALUE: "25.50",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Retail trade [44-45]",
        Statistics: "Job vacancy rate",
        VALUE: "4.0",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Retail trade [44-45]",
        Statistics: "Job vacancies",
        VALUE: "50",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Retail trade [44-45]",
        Statistics: "Average offered hourly wage",
        VALUE: "",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Agriculture [11]",
        Statistics: "Job vacancy rate",
        VALUE: "4.0",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Agriculture [11]",
        Statistics: "Job vacancies",
        VALUE: "10",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Agriculture [11]",
        Statistics: "Average offered hourly wage",
        VALUE: "18.20",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Accommodation [72]",
        Statistics: "Job vacancy rate",
        VALUE: "5.0",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Accommodation [72]",
        Statistics: "Job vacancies",
        VALUE: "30",
      }),
      // Non-top-level, non-Canada, and no-rate rows are excluded.
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Subsector [722]",
        Statistics: "Job vacancy rate",
        VALUE: "9.9",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        GEO: "Ontario",
        "North American Industry Classification System (NAICS)":
          "Retail trade [44-45]",
        Statistics: "Job vacancy rate",
        VALUE: "9.9",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)": "Other [99]",
        Statistics: "Payroll employees",
        VALUE: "5",
      }),
    ];
    const sectors = await parseSectors(rows);
    expect(sectors.quarter).toBe("2025-04");
    expect(sectors.total).toEqual({
      industry: "Total, all industries",
      vacancy_rate: 3.1,
      vacancies: 200,
      wage: 25.5,
    });
    expect(sectors.industries.map((item) => item.industry)).toEqual([
      "Accommodation [72]",
      "Agriculture [11]",
      "Retail trade [44-45]",
    ]);
    expect(sectors.industries[2]).toEqual({
      industry: "Retail trade [44-45]",
      vacancy_rate: 4,
      vacancies: 50,
      wage: null,
    });
  });

  it("handles a later quarter resetting rows and missing totals", async () => {
    const rows: Row[] = [
      sectorRow({
        REF_DATE: "2025-01",
        "North American Industry Classification System (NAICS)":
          "Retail trade [44-45]",
        Statistics: "Job vacancy rate",
        VALUE: "1.0",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Retail trade [44-45]",
        Statistics: "Job vacancy rate",
        VALUE: "2.0",
      }),
      sectorRow({
        REF_DATE: "2025-04",
        "North American Industry Classification System (NAICS)":
          "Total, all industries",
        Statistics: "Job vacancies",
        VALUE: "5",
      }),
    ];
    const sectors = await parseSectors(rows);
    expect(sectors.quarter).toBe("2025-04");
    expect(sectors.industries).toEqual([
      {
        industry: "Retail trade [44-45]",
        vacancy_rate: 2,
        vacancies: null,
        wage: null,
      },
    ]);
    expect(sectors.total).toEqual({
      industry: "Total, all industries",
      vacancy_rate: null,
      vacancies: 5,
      wage: null,
    });

    expect(await parseSectors([])).toEqual({
      quarter: null,
      total: null,
      industries: [],
    });
  });

  it("supports all top-level NAICS code patterns", async () => {
    const rows: Row[] = [
      sectorRow({
        "North American Industry Classification System (NAICS)": "Mining [21]",
        Statistics: "Job vacancy rate",
        VALUE: "1",
      }),
      sectorRow({
        "North American Industry Classification System (NAICS)":
          "Manufacturing [31-33]",
        Statistics: "Job vacancy rate",
        VALUE: "1",
      }),
      sectorRow({
        "North American Industry Classification System (NAICS)":
          "Wholesale [41]",
        Statistics: "Job vacancy rate",
        VALUE: "1",
      }),
      sectorRow({
        "North American Industry Classification System (NAICS)":
          "Transport [48-49]",
        Statistics: "Job vacancy rate",
        VALUE: "1",
      }),
      sectorRow({
        "North American Industry Classification System (NAICS)": "Bad [1]",
        Statistics: "Job vacancy rate",
        VALUE: "9",
      }),
    ];
    const sectors = await parseSectors(rows);
    expect(sectors.industries).toHaveLength(4);
    expect(sectors.total).toBeNull();
  });
});
