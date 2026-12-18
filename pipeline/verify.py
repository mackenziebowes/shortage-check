#!/usr/bin/env python3
"""Recompute and verify the Shortage Check data against cached source files.

Runs with the Python standard library only. It checks the generated
site/data/labour.json and site/data/questions.json for internal consistency,
recomputes the PUMF-weighted R4/R5 totals from the cached .tab file, and
cross-checks the StatCan-derived questions data against the cached CSV zips
when those files exist in .cache/. Exit code 1 means a check failed.

Usage:
    python3 pipeline/fetch_data.py --use-cache
    python3 pipeline/verify.py
"""

from __future__ import annotations

import csv
import io
import json
import math
import sys
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_STATCAN = ROOT / ".cache" / "statcan"
CACHE_PUMF = ROOT / ".cache" / "borealis"
LABOUR = ROOT / "site" / "data" / "labour.json"
QUESTIONS = ROOT / "site" / "data" / "questions.json"

FAILURES: list[str] = []
CHECKS = 0


def check(condition: bool, message: str) -> None:
    global CHECKS
    CHECKS += 1
    if not condition:
        FAILURES.append(message)
        print(f"FAIL  {message}", flush=True)


def close(a: float, b: float, tol: float = 0.01) -> bool:
    return abs(a - b) <= tol


def load_json(path: Path) -> dict:
    if not path.exists():
        raise SystemExit(f"Missing {path}. Run pipeline/fetch_data.py first.")
    return json.loads(path.read_text(encoding="utf-8"))


def open_zip_csv(zip_path: Path):
    archive = zipfile.ZipFile(zip_path)
    name = next(
        n for n in archive.namelist() if n.endswith(".csv") and "_MetaData" not in n
    )
    handle = io.TextIOWrapper(archive.open(name), encoding="utf-8-sig", newline="")
    return archive, handle, csv.DictReader(handle)


def verify_internal(labour: dict, questions: dict) -> None:
    print("Checking internal JSON consistency ...", flush=True)
    pumf = questions["pumf_r5"]
    why = questions["why_r5_moves"]
    for scope_key in ("25_54", "15_plus"):
        scope = pumf["scopes"][scope_key]
        group_sum_pop = sum(
            g["weighted"]["population"] for g in scope["groups"].values()
        )
        group_sum_lf = sum(
            g["weighted"]["labour_force"] for g in scope["groups"].values()
        )
        check(
            group_sum_pop == scope["all"]["weighted"]["population"],
            f"{scope_key}: group populations sum to all ({group_sum_pop} vs {scope['all']['weighted']['population']})",
        )
        check(
            group_sum_lf == scope["all"]["weighted"]["labour_force"],
            f"{scope_key}: group labour force sums to all",
        )
        for key, group in scope["groups"].items():
            check(
                close(group["r5"] - group["r4"], group["r5_minus_r4"], 0.011),
                f"{scope_key}/{key}: R5 - R4 equals reported delta",
            )
            expected_r4 = group["weighted"]["unemployed"] / group["weighted"]["labour_force"] * 100
            expected_r5 = (
                (group["weighted"]["unemployed"] + group["weighted"]["discouraged"])
                / (group["weighted"]["labour_force"] + group["weighted"]["discouraged"])
                * 100
            )
            check(close(group["r4"], expected_r4, 0.01), f"{scope_key}/{key}: R4 matches counts")
            check(close(group["r5"], expected_r5, 0.01), f"{scope_key}/{key}: R5 matches counts")
        base = scope["groups"]["non_immigrant"]
        for key in ("landed_le_10", "landed_gt_10"):
            group = scope["groups"][key]
            check(
                close(group["gap_r4_vs_non_immigrant"], group["r4"] - base["r4"], 0.011),
                f"{scope_key}/{key}: R4 gap matches difference vs non-immigrant",
            )
            check(
                close(group["gap_r5_vs_non_immigrant"], group["r5"] - base["r5"], 0.011),
                f"{scope_key}/{key}: R5 gap matches difference vs non-immigrant",
            )

    # Point-estimate snapshot checks for November 2026 (the story build).
    g25 = pumf["scopes"]["25_54"]["groups"]["landed_le_10"]
    if pumf["month"] == "2026-11":
        check(close(g25["gap_r4_vs_non_immigrant"], 2.31, 0.01), "25-54 landed <=10 R4 gap is 2.31 pts")
        check(close(g25["gap_r5_vs_non_immigrant"], 2.23, 0.01), "25-54 landed <=10 R5 gap is 2.23 pts")
        check(close(g25["r4"], 6.75, 0.01) and close(g25["r5"], 6.80, 0.01), "25-54 landed <=10 R4/R5 are 6.75/6.80")
    check(g25["gap_r4_vs_non_immigrant"] > 0, "Landed <=10 R4 gap is positive")
    check(0 < g25["gap_r5_vs_non_immigrant"] < g25["gap_r4_vs_non_immigrant"], "R5 slightly narrows the landed <=10 gap")

    # Explainer numbers.
    check(0 < why["discouraged"] < 0.05 * why["labour_force"], "Discouraged searchers are a small share of the labour force")
    check(why["discouraged"] <= why["nilf_wanted_work"] <= why["labour_force"], "NILF/discouraged counts ordered")
    check(
        close(why["discouraged"], why["nilf_reasons"][6]["weighted"], 1),
        "Why-table discouraged equals YNOLOOK=6 reason total",
    )
    check(
        close(sum(r["weighted"] for r in why["nilf_reasons"]), why["nilf_wanted_work"], 2),
        "NILF reasons sum to NILF wanting work",
    )
    check(why["rates_latest"]["R8"] > why["rates_latest"]["R5"] > why["rates_latest"]["R4"], "R4 < R5 < R8 published")
    check(why["rates_avg12"]["R8"] > why["rates_avg12"]["R4"], "R8 avg12 > R4 avg12")

    # Published rates in questions.json should match labour.json for the same month.
    for code in ("R4", "R5", "R6", "R7", "R8"):
        month = why["month"]
        series_map = {d: v for d, v in labour["rates"]["Canada"][code]}
        check(month in series_map, f"Published {code} exists for {month}")
        if month in series_map:
            check(
                close(series_map[month], why["rates_latest"][code], 0.001),
                f"questions {code} latest matches labour.json",
            )

    # Immigrant landing: unemployment gap narrows with years since landing.
    imm = questions["immigrant_landing"]
    rates_25 = {g["key"]: g["rates"]["25_54"]["unemployment"] for g in imm["groups"]}
    check(
        rates_25["landed_le_5"] > rates_25["landed_5_10"] > rates_25["landed_gt_10"] > rates_25["born_canada"],
        "Immigrant 25-54 unemployment falls with years since landing",
    )
    check(
        all("15_plus" not in g["rates"] for g in imm["groups"]),
        "Immigrant landing groups do not expose 15+ rates by duration",
    )
    landed_all = imm["aggregates"]["landed_all"]["rates"]
    born = imm["aggregates"]["born_canada"]["rates"]
    check(
        landed_all["15_plus"]["employment"] > born["15_plus"]["employment"],
        "15+ headline immigrant employment rate is above Canadian-born",
    )
    check(
        landed_all["25_54"]["employment"] < born["25_54"]["employment"],
        "25-54 immigrant employment rate is below Canadian-born",
    )
    std = imm["standardized_15_plus"]
    check(
        close(std["landed_all"]["employment"], std["born_canada"]["employment"], 0.1),
        "Age-standardised 15+ employment rates are essentially identical",
    )
    check(
        close(std["landed_all"]["employment"], std["born_canada"]["employment"], 0.1),
        "Age-standardised 15+ employment rates match after standardising",
    )
    if imm["month"] == "2026-11":
        check(
            close(std["landed_all"]["employment"], 59.1, 0.1),
            "Age-standardised landed 15+ employment rate is about 59.1% in November 2026",
        )
    check(
        imm["window_end"] == imm["month"] and imm["window_start"] < imm["month"],
        "Immigrant window is a three-month average ending at the reference month",
    )
    check(
        "Three-month moving average" in imm["basis"] and "excluding territories" in imm["basis"],
        "Immigrant basis labels three-month average and Canada excluding territories",
    )
    check(
        "not comparable" in questions["pumf_r5"]["category_note"]
        and "non-permanent residents" in questions["pumf_r5"]["category_note"],
        "PUMF category note distinguishes categories and basis from table 14-10-0471-01",
    )
    check(
        why["window_start"] < why["window_end"] == why["month"],
        "Why-R5 trailing 12-month window is recorded",
    )

    # Age and gender context.
    ages = {g["key"]: g for g in questions["age_context"]["groups"]}
    check(ages["15_24"]["r8_avg12"] > ages["15_24"]["r4_avg12"], "Youth R8 above R4")
    check(
        ages["55_plus"]["employment_rate"] < ages["25_54"]["employment_rate"],
        "55+ employment rate is below prime-age employment rate",
    )
    older = questions["age_context"]["older_55_64"]
    check(
        older["seasonally_adjusted"]["employment_rate"] > ages["55_plus"]["employment_rate"],
        "55-64 employment rate is above the 55+ average (reflects retired 65+ share)",
    )
    if questions["age_context"]["month"] == "2026-11":
        check(close(older["seasonally_adjusted"]["employment_rate"], 63.8, 0.05), "55-64 SA employment rate is 63.8 in November 2026")
        check(close(older["unadjusted"]["employment_rate"], 64.0, 0.05), "55-64 unadjusted employment rate is 64.0 in November 2026")
    gender = questions["gender_context"]["groups"]
    check(
        gender["women"]["unemployment_rate"] <= gender["men"]["unemployment_rate"],
        "Women 25-54 unemployment is at or below men",
    )
    check(
        gender["women"]["employment_rate"] < gender["men"]["employment_rate"],
        "Women 25-54 employment rate below men",
    )
    check(
        gender["women"]["participation_rate"] < gender["men"]["participation_rate"],
        "Women 25-54 participation rate below men",
    )
    check(
        questions["pumf_r5"]["published_check"]["matches_rounded"],
        "PUMF weighted totals round to published R4/R5",
    )
    if questions["pumf_r5"]["month"] == "2026-11":
        check(
            questions["pumf_r5"]["published_check"]["pumf_weighted_r4_3dp"] == 5.974
            and questions["pumf_r5"]["published_check"]["pumf_weighted_r5_3dp"] == 6.097,
            "PUMF weighted totals are 5.974% R4 and 6.097% R5 in November 2026",
        )


def verify_pumf_source(questions: dict) -> None:
    pumf = questions["pumf_r5"]
    tab = None
    if (CACHE_PUMF / "latest_pumf.json").exists():
        meta = json.loads((CACHE_PUMF / "latest_pumf.json").read_text(encoding="utf-8"))
        candidate = CACHE_PUMF / meta.get("filename", "")
        if candidate.exists():
            tab = candidate
    if tab is None:
        tabs = sorted(CACHE_PUMF.glob("*.tab"))
        tab = tabs[-1] if tabs else None
    if tab is None:
        print("SKIP  PUMF source recheck (no cached .tab file).", flush=True)
        return
    print(f"Recomputing PUMF totals from {tab.name} ...", flush=True)

    groups = {"1": "landed_le_10", "2": "landed_gt_10", "3": "non_immigrant"}
    acc = {
        scope: {key: Counter() for key in groups.values()}
        for scope in ("25_54", "15_plus")
    }
    months = set()
    rows = 0
    with open(tab, encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle, delimiter="\t"):
            rows += 1
            w = float(row["FINALWT"])
            st = int(row["LFSSTAT"])
            age = int(row["AGE_12"])
            imm = row["IMMIG"].strip()
            if imm not in groups or st not in (1, 2, 3, 4) or not 1 <= age <= 12:
                raise SystemExit(f"Unexpected PUMF codes on row {rows}")
            ynolook = int(row["YNOLOOK"]) if row["YNOLOOK"].strip() else None
            availabl = int(row["AVAILABL"]) if row["AVAILABL"].strip() else None
            months.add(f"{int(row['SURVYEAR']):04d}-{int(row['SURVMNTH']):02d}")
            lf = st in (1, 2, 3)
            unemp = st == 3
            disc = st == 4 and ynolook == 6 and availabl == 2
            nilf_want = st == 4 and ynolook is not None
            for scope in (["15_plus"] + (["25_54"] if 3 <= age <= 8 else [])):
                bucket = acc[scope][groups[imm]]
                bucket["n"] += 1
                bucket["population"] += w
                if lf:
                    bucket["lf"] += w
                if unemp:
                    bucket["u"] += w
                if disc:
                    bucket["d"] += w
                    bucket["d_n"] += 1
                if nilf_want:
                    bucket["nilf"] += w

    check(len(months) == 1 and next(iter(months)) == pumf["month"], "PUMF cached month matches JSON")
    for scope_key, scope in pumf["scopes"].items():
        for key in groups.values():
            src = acc[scope_key][key]
            entry = scope["groups"][key]
            r4 = src["u"] / src["lf"] * 100
            r5 = (src["u"] + src["d"]) / (src["lf"] + src["d"]) * 100
            check(close(entry["r4"], r4, 0.011), f"PUMF {scope_key}/{key} R4 matches source ({entry['r4']} vs {r4:.3f})")
            check(close(entry["r5"], r5, 0.011), f"PUMF {scope_key}/{key} R5 matches source ({entry['r5']} vs {r5:.3f})")
            check(
                entry["weighted"]["discouraged"] == round(src["d"]),
                f"PUMF {scope_key}/{key} discouraged count matches source",
            )
            check(
                entry["weighted"]["unemployed"] == round(src["u"]),
                f"PUMF {scope_key}/{key} unemployed count matches source",
            )
            check(
                entry["sample"]["discouraged"] == src["d_n"],
                f"PUMF {scope_key}/{key} discouraged sample matches source",
            )
        total_n = sum(acc[scope_key][k]["n"] for k in groups.values())
        check(total_n == scope["all"]["sample"]["n"], f"PUMF {scope_key} sample total matches")

    all15 = Counter()
    for key in groups.values():
        all15.update(acc["15_plus"][key])
    overall_r4 = all15["u"] / all15["lf"] * 100
    overall_r5 = (all15["u"] + all15["d"]) / (all15["lf"] + all15["d"]) * 100
    check(
        round(overall_r4, 1) == round(pumf["published_check"]["r4"], 1),
        f"PUMF weighted R4 rounds to published {pumf['published_check']['r4']} ({overall_r4:.3f})",
    )
    check(
        round(overall_r5, 1) == round(pumf["published_check"]["r5"], 1),
        f"PUMF weighted R5 rounds to published {pumf['published_check']['r5']} ({overall_r5:.3f})",
    )
    check(close(overall_r4, pumf["published_check"]["pumf_weighted_r4_3dp"], 0.001), "PUMF R4 3dp total matches")
    check(close(overall_r5, pumf["published_check"]["pumf_weighted_r5_3dp"], 0.001), "PUMF R5 3dp total matches")
    check(round(all15["d"]) == questions["why_r5_moves"]["discouraged"], "PUMF discouraged total matches explainer")
    check(round(all15["nilf"]) == questions["why_r5_moves"]["nilf_wanted_work"], "PUMF NILF wanting work matches explainer")


def verify_statcan_sources(questions: dict) -> None:
    imm_zip = CACHE_STATCAN / "14100471-eng.zip"
    rates_zip = CACHE_STATCAN / "14100077-eng.zip"
    lfs_zip = CACHE_STATCAN / "14100287-eng.zip"
    if not (imm_zip.exists() and rates_zip.exists() and lfs_zip.exists()):
        print("SKIP  StatCan source recheck (missing cached zips).", flush=True)
        return

    print("Rechecking StatCan-derived values against cached zips ...", flush=True)
    # 14-10-0471: landing groups, 25-54 & 15+ aggregates, population age rates.
    statuses = {
        "Immigrants, landed 5 or less years earlier": "landed_le_5",
        "Immigrants, landed more than 5 to 10 years earlier": "landed_5_10",
        "Immigrants, landed more than 10 years earlier": "landed_gt_10",
        "Born in Canada": "born_canada",
        "Landed immigrants": "landed_all",
        "Total population": "total_population",
    }
    ages = {
        "25 to 54 years": "25_54",
        "15 years and over": "15_plus",
        "15 to 24 years": "15_24",
        "55 years and over": "55_plus",
    }
    inds = {
        "Unemployment rate": "unemployment",
        "Employment rate": "employment",
        "Participation rate": "participation",
        "Population": "population",
    }
    seen: dict[tuple[str, str, str], tuple[str, float]] = {}
    archive, handle, reader = open_zip_csv(imm_zip)
    with archive, handle:
        for row in reader:
            if (
                row["GEO"] != "Canada"
                or row["Country of birth"] != "Total - Country of birth"
                or row["Gender"] != "Total - Gender"
                or row["Statistics"] != "Estimate"
                or not row["VALUE"]
            ):
                continue
            st = statuses.get(row["Immigrant status"])
            age = ages.get(row["Age group"])
            ind = inds.get(row["Labour force characteristics"])
            if not (st and age and ind):
                continue
            key = (st, age, ind)
            if key not in seen or row["REF_DATE"] > seen[key][0]:
                seen[key] = (row["REF_DATE"], float(row["VALUE"]))
    imm = questions["immigrant_landing"]
    check(imm["month"] == seen[("landed_all", "25_54", "unemployment")][0], "Immigrant landing month matches 14-10-0471")
    for group in imm["groups"]:
        for metric in ("unemployment", "employment", "participation"):
            value = seen[(group["key"], "25_54", metric)][1]
            check(
                close(group["rates"]["25_54"][metric], value, 0.001),
                f"0471 {group['key']} 25_54 {metric} matches source",
            )
    for key in ("landed_all", "born_canada"):
        check(
            imm["aggregates"][key]["population_15_plus"]
            == round(seen[(key, "15_plus", "population")][1] * 1000),
            f"0471 aggregate {key} population matches source",
        )
        for age in ("25_54", "15_plus"):
            for metric in ("unemployment", "employment", "participation"):
                value = seen[(key, age, metric)][1]
                check(
                    close(imm["aggregates"][key]["rates"][age][metric], value, 0.001),
                    f"0471 aggregate {key} {age} {metric} matches source",
                )
    # Verify direct age-standardisation to born-in-Canada 15+ age mix.
    age_keys = ("15_24", "25_54", "55_plus")
    born_weights = {age: seen[("born_canada", age, "population")][1] for age in age_keys}
    born_total = sum(born_weights.values())
    for status in ("landed_all", "born_canada"):
        for metric in ("unemployment", "employment", "participation"):
            expected = sum(
                seen[(status, age, metric)][1] * born_weights[age] / born_total
                for age in age_keys
            )
            check(
                close(imm["standardized_15_plus"][status][metric], expected, 0.02),
                f"0471 standardized {status} {metric} matches source",
            )
    total_pop = seen[("total_population", "15_plus", "population")][1]
    outside = total_pop - seen[("landed_all", "15_plus", "population")][1] - seen[("born_canada", "15_plus", "population")][1]
    check(
        imm["outside_comparison_groups"]["population_15_plus"] == round(outside * 1000),
        "0471 outside-comparison-group population matches source",
    )
    for group in questions["age_context"]["groups"]:
        key = group["key"]
        check(
            close(group["employment_rate"], seen[("total_population", key, "employment")][1], 0.001),
            f"0471 total-population employment rate matches for {key}",
        )
        check(
            close(group["participation_rate"], seen[("total_population", key, "participation")][1], 0.001),
            f"0471 total-population participation rate matches for {key}",
        )

    # 14-10-0077: trailing 12-month R1/R4/R8 by age group.
    age_map = {"15 to 24 years": "15_24", "25 to 54 years": "25_54", "55 years and over": "55_plus"}
    rate_series = {a: {c: [] for c in ("R1", "R4", "R8")} for a in age_map.values()}
    archive, handle, reader = open_zip_csv(rates_zip)
    with archive, handle:
        for row in reader:
            if (
                row["GEO"] != "Canada"
                or row["Gender"] != "Total - Gender"
                or row["Age group"] not in age_map
                or row["REF_DATE"] < "1996-01"
                or not row["VALUE"]
            ):
                continue
            code = row["Supplementary unemployment rates"][:2]
            if code in ("R1", "R4", "R8"):
                rate_series[age_map[row["Age group"]]][code].append(
                    [row["REF_DATE"], float(row["VALUE"])]
                )
    age_lookup = {g["key"]: g for g in questions["age_context"]["groups"]}
    for key, series in rate_series.items():
        for code in ("R1", "R4", "R8"):
            points = sorted(series[code], key=lambda p: p[0])
            window = points[-12:]
            avg = sum(v for _, v in window) / len(window)
            check(
                window[-1][0] == questions["age_context"]["month"],
                f"0077 {key} latest month matches age context",
            )
            check(
                close(age_lookup[key][f"{code.lower()}_avg12"], avg, 0.011),
                f"0077 {key} {code} trailing 12-month average matches",
            )

    # 14-10-0287: Women+/Men+ 25-54 seasonally adjusted latest month.
    wanted = {"Women+": "women", "Men+": "men"}
    metrics = {
        "Unemployment rate": "unemployment_rate",
        "Employment rate": "employment_rate",
        "Participation rate": "participation_rate",
    }
    gender_seen: dict[tuple[str, str], tuple[str, float]] = {}
    archive, handle, reader = open_zip_csv(lfs_zip)
    with archive, handle:
        for row in reader:
            if (
                row["GEO"] != "Canada"
                or row["Age group"] != "25 to 54 years"
                or row["Gender"] not in wanted
                or row["Data type"] != "Seasonally adjusted"
                or row["Statistics"] != "Estimate"
                or row["Labour force characteristics"] not in metrics
                or row["REF_DATE"] < "1996-01"
                or not row["VALUE"]
            ):
                continue
            key = (wanted[row["Gender"]], metrics[row["Labour force characteristics"]])
            if key not in gender_seen or row["REF_DATE"] > gender_seen[key][0]:
                gender_seen[key] = (row["REF_DATE"], float(row["VALUE"]))
    gender = questions["gender_context"]
    check(
        gender["month"] == gender_seen[("women", "unemployment_rate")][0],
        "Gender context month matches 14-10-0287",
    )
    for person in ("women", "men"):
        for metric in ("unemployment_rate", "employment_rate", "participation_rate"):
            check(
                close(gender["groups"][person][metric], gender_seen[(person, metric)][1], 0.001),
                f"0287 {person} {metric} matches source",
            )
    # 55-64 comparison (seasonally adjusted and unadjusted).
    older_seen: dict[tuple[str, str], tuple[str, float]] = {}
    archive, handle, reader = open_zip_csv(lfs_zip)
    with archive, handle:
        for row in reader:
            if (
                row["GEO"] != "Canada"
                or row["Age group"] != "55 to 64 years"
                or row["Gender"] != "Total - Gender"
                or row["Data type"] not in ("Seasonally adjusted", "Unadjusted")
                or row["Statistics"] != "Estimate"
                or row["Labour force characteristics"] not in metrics
                or row["REF_DATE"] < "1996-01"
                or not row["VALUE"]
            ):
                continue
            dtype = "seasonally_adjusted" if row["Data type"] == "Seasonally adjusted" else "unadjusted"
            key = (dtype, metrics[row["Labour force characteristics"]])
            if key not in older_seen or row["REF_DATE"] > older_seen[key][0]:
                older_seen[key] = (row["REF_DATE"], float(row["VALUE"]))
    older = questions["age_context"]["older_55_64"]
    for dtype in ("seasonally_adjusted", "unadjusted"):
        for metric in ("employment_rate", "participation_rate", "unemployment_rate"):
            check(
                close(older[dtype][metric], older_seen[(dtype, metric)][1], 0.001),
                f"0287 55-64 {dtype} {metric} matches source",
            )


def main() -> int:
    labour = load_json(LABOUR)
    questions = load_json(QUESTIONS)
    check("meta" in labour and "rates" in labour, "labour.json has expected keys")
    check(questions.get("meta", {}).get("latest", {}).get("pumf") == questions["pumf_r5"]["month"], "PUMF latest month matches")
    verify_internal(labour, questions)
    verify_pumf_source(questions)
    verify_statcan_sources(questions)
    if FAILURES:
        print(f"\n{len(FAILURES)} of {CHECKS} checks FAILED:", flush=True)
        for failure in FAILURES:
            print(f"  - {failure}", flush=True)
        return 1
    print(f"\nAll {CHECKS} checks passed.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
