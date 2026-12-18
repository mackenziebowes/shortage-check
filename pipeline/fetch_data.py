#!/usr/bin/env python3
"""Build the Shortage Check dataset from Statistics Canada open tables.

No third-party packages are required. The script downloads four StatCan
CSV tables, keeps only the series the site uses, and writes a compact JSON
file to site/data/labour.json.

Usage:
    python3 pipeline/fetch_data.py              # download fresh tables
    python3 pipeline/fetch_data.py --use-cache  # reuse .cache/statcan zips
"""

from __future__ import annotations

import argparse
import copy
import csv
import io
import json
import re
import sys
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / ".cache" / "statcan"
OUTPUT = ROOT / "site" / "data" / "labour.json"

GEOS = [
    "Canada",
    "Newfoundland and Labrador",
    "Prince Edward Island",
    "Nova Scotia",
    "New Brunswick",
    "Quebec",
    "Ontario",
    "Manitoba",
    "Saskatchewan",
    "Alberta",
    "British Columbia",
]

TABLES = {
    "rates": {
        "id": "14100077",
        "pid": "1410007701",
        "title": "Supplementary unemployment rates, monthly, unadjusted for seasonality",
        "cadence": "monthly",
    },
    "lfs": {
        "id": "14100287",
        "pid": "1410028701",
        "title": "Labour force characteristics, monthly, seasonally adjusted and trend-cycle",
        "cadence": "monthly",
    },
    "jv": {
        "id": "14100432",
        "pid": "1410043201",
        "title": "Job vacancies, payroll employees, and job vacancy rate by provinces and territories, monthly, adjusted for seasonality",
        "cadence": "monthly",
    },
    "sectors": {
        "id": "14100442",
        "pid": "1410044201",
        "title": "Job vacancies, payroll employees, job vacancy rate, and average offered hourly wage by industry sub-sector, quarterly, unadjusted for seasonality",
        "cadence": "quarterly",
    },
}


def log(message: str) -> None:
    print(message, flush=True)


def download_table(key: str, use_cache: bool) -> Path:
    table = TABLES[key]
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    dest = CACHE_DIR / f"{table['id']}-eng.zip"
    if use_cache and dest.exists():
        log(f"  using cached {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")
        return dest

    url = f"https://www150.statcan.gc.ca/n1/tbl/csv/{table['id']}-eng.zip"
    log(f"  downloading {table['id']} ...")
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "ShortageCheck/1.0 (independent public-data project)",
            "Accept": "application/zip,*/*",
        },
    )
    tmp = dest.with_suffix(".zip.part")
    with urllib.request.urlopen(request, timeout=180) as response, open(tmp, "wb") as out:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)
    log(f"  saved {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")
    return dest


def open_table(zip_path: Path):
    archive = zipfile.ZipFile(zip_path)
    name = next(
        n for n in archive.namelist() if n.endswith(".csv") and "_MetaData" not in n
    )
    handle = io.TextIOWrapper(archive.open(name), encoding="utf-8-sig", newline="")
    return archive, handle, csv.DictReader(handle)


def parse_rates(zip_path: Path):
    archive, handle, reader = open_table(zip_path)
    data = {geo: {f"R{i}": [] for i in range(1, 9)} for geo in GEOS}
    with archive, handle:
        for row in reader:
            geo = row["GEO"]
            if (
                geo not in data
                or row["Gender"] != "Total - Gender"
                or row["Age group"] != "15 years and over"
                or row["REF_DATE"] < "1996-01"
                or not row["VALUE"]
            ):
                continue
            code = row["Supplementary unemployment rates"][:2]
            if code in data[geo]:
                data[geo][code].append([row["REF_DATE"], float(row["VALUE"])])
    return data


def parse_lfs(zip_path: Path):
    archive, handle, reader = open_table(zip_path)
    want = {"Unemployment": "unemployment", "Unemployment rate": "unemployment_rate"}
    data = {geo: {"unemployment": [], "unemployment_rate": []} for geo in GEOS}
    with archive, handle:
        for row in reader:
            geo = row["GEO"]
            key = want.get(row["Labour force characteristics"])
            if (
                key is None
                or geo not in data
                or row["Gender"] != "Total - Gender"
                or row["Age group"] != "15 years and over"
                or row["Data type"] != "Seasonally adjusted"
                or row["Statistics"] != "Estimate"
                or row["REF_DATE"] < "1996-01"
                or not row["VALUE"]
            ):
                continue
            data[geo][key].append([row["REF_DATE"], float(row["VALUE"])])
    return data


def parse_jv(zip_path: Path):
    archive, handle, reader = open_table(zip_path)
    want = {"Job vacancies": "vacancies", "Job vacancy rate": "vacancy_rate"}
    data = {
        geo: {"vacancies": [], "vacancy_rate": []}
        for geo in GEOS
    }
    with archive, handle:
        for row in reader:
            geo = row["GEO"]
            key = want.get(row["Statistics"])
            if geo not in data or key is None or not row["VALUE"]:
                continue
            data[geo][key].append([row["REF_DATE"], float(row["VALUE"])])
    return data


TOP_LEVEL = re.compile(r"\[(\d{2}|31-33|44-45|48-49)\]$")


def parse_sectors(zip_path: Path):
    archive, handle, reader = open_table(zip_path)
    rows = []
    quarter = None
    with archive, handle:
        for row in reader:
            if row["GEO"] != "Canada":
                continue
            if quarter is None or row["REF_DATE"] > quarter:
                quarter = row["REF_DATE"]
                rows = []
            if row["REF_DATE"] != quarter:
                continue
            industry = row["North American Industry Classification System (NAICS)"]
            if not (
                TOP_LEVEL.search(industry) or industry == "Total, all industries"
            ):
                continue
            rows.append(
                {
                    "industry": industry,
                    "statistic": row["Statistics"],
                    "value": float(row["VALUE"]) if row["VALUE"] else None,
                    "symbol": row["SYMBOL"],
                }
            )
    # Collapse the tall rows into one record per industry.
    grouped: dict[str, dict] = {}
    for row in rows:
        item = grouped.setdefault(
            row["industry"],
            {"industry": row["industry"], "vacancy_rate": None, "vacancies": None, "wage": None},
        )
        if row["statistic"] == "Job vacancy rate":
            item["vacancy_rate"] = row["value"]
        elif row["statistic"] == "Job vacancies":
            item["vacancies"] = row["value"]
        elif row["statistic"] == "Average offered hourly wage":
            item["wage"] = row["value"]
    total = grouped.pop("Total, all industries", None)
    industries = sorted(
        (x for x in grouped.values() if x["vacancy_rate"] is not None),
        key=lambda x: (-x["vacancy_rate"], x["industry"]),
    )
    return {"quarter": quarter, "total": total, "industries": industries}


def to_dict(series):
    return {date: value for date, value in series}


def build(output: Path, use_cache: bool) -> dict:
    log("Fetching Statistics Canada tables")
    zips = {key: download_table(key, use_cache) for key in TABLES}

    log("Parsing supplementary unemployment rates (R1-R8)")
    rates = parse_rates(zips["rates"])
    log("Parsing seasonally adjusted Labour Force Survey series")
    lfs = parse_lfs(zips["lfs"])
    log("Parsing monthly job vacancy series")
    jv = parse_jv(zips["jv"])
    log("Parsing industry job vacancy series")
    sectors = parse_sectors(zips["sectors"])

    log("Calculating unemployed people per open job")
    ratio = {}
    for geo in GEOS:
        unemployment = to_dict(lfs[geo]["unemployment"])
        unemployment_rate = to_dict(lfs[geo]["unemployment_rate"])
        vacancies = to_dict(jv[geo]["vacancies"])
        vacancy_rate = to_dict(jv[geo]["vacancy_rate"])
        points = []
        for month in sorted(set(unemployment) & set(vacancies)):
            people = round(unemployment[month] * 1000)
            jobs = round(vacancies[month])
            if jobs <= 0:
                continue
            points.append(
                [
                    month,
                    round(people / jobs, 3),
                    people,
                    jobs,
                    unemployment_rate.get(month),
                    vacancy_rate.get(month),
                ]
            )
        ratio[geo] = points

    meta = {
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "latest": {
            "lfs": lfs["Canada"]["unemployment"][-1][0],
            "rates": rates["Canada"]["R4"][-1][0],
            "jv": jv["Canada"]["vacancies"][-1][0],
            "sectors": sectors["quarter"],
        },
        "sources": [
            {
                "key": key,
                "id": table["id"],
                "pid": table["pid"],
                "title": table["title"],
                "cadence": table["cadence"],
                "url": f"https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid={table['pid']}",
                "csv": f"https://www150.statcan.gc.ca/n1/tbl/csv/{table['id']}-eng.zip",
            }
            for key, table in TABLES.items()
        ],
        "notes": [
            "R1-R8 are published without seasonal adjustment. The ladder's default view is a trailing 12-month average of the unadjusted monthly values; the latest-month view is raw.",
            "The official unemployment rate and the unemployment level used in the ratio come from table 14-10-0287-01, seasonally adjusted, total gender, 15 years and over.",
            "Job vacancies and the job vacancy rate come from table 14-10-0432-01, seasonally adjusted.",
            "The ratio uses the same month for numerator and denominator, so the latest ratio month is earlier than the latest Labour Force Survey month when the Job Vacancy and Wage Survey lags.",
            "The provincial ratio series has gaps where a provincial vacancy estimate was not published; lines skip those months.",
            "Industry vacancy data are quarterly, unadjusted, and cover top-level NAICS sectors only.",
        ],
    }

    return {
        "meta": meta,
        "geographies": GEOS,
        "rates": rates,
        "lfs": lfs,
        "jv": jv,
        "ratio": ratio,
        "sectors": sectors,
    }


def validate(data: dict) -> None:
    """Fail loudly if a source table changes shape or stops publishing."""
    for geo in GEOS:
        for code in (f"R{i}" for i in range(1, 9)):
            series = data["rates"][geo][code]
            if len(series) < 100:
                raise ValueError(f"Short or missing rate series: {geo} {code}")
        if len(data["lfs"][geo]["unemployment_rate"]) < 100:
            raise ValueError(f"Short or missing LFS series: {geo}")
        if len(data["jv"][geo]["vacancies"]) < 50:
            raise ValueError(f"Short or missing vacancy series: {geo}")
        if len(data["ratio"][geo]) < 50:
            raise ValueError(f"Short or missing ratio series: {geo}")
        if data["ratio"][geo][-1][0] < "2024-01":
            raise ValueError(f"Stale ratio series: {geo}")
    if len(data["sectors"]["industries"]) < 15:
        raise ValueError("Industry table did not contain enough top-level sectors")
    if data["sectors"]["total"] is None:
        raise ValueError("Industry table is missing the all-industries total")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--use-cache",
        action="store_true",
        help="reuse previously downloaded zip files in .cache/statcan",
    )
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()

    data = build(args.output, args.use_cache)
    validate(data)

    # Keep the previous timestamp when nothing but the clock changed, so the
    # weekly scheduler does not create empty commits.
    if args.output.exists():
        try:
            previous = json.loads(args.output.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            previous = None
        if previous:
            before = copy.deepcopy(previous)
            after = copy.deepcopy(data)
            before["meta"].pop("generated_at", None)
            after["meta"].pop("generated_at", None)
            if before == after:
                new_text = json.dumps(previous, ensure_ascii=False, separators=(",", ":"))
                if new_text == args.output.read_text(encoding="utf-8"):
                    log(f"No data changes in {args.output.name}; nothing to rewrite.")
                    return 0
                data = previous

    args.output.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.output.with_suffix(".json.part")
    tmp.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    tmp.replace(args.output)
    size = args.output.stat().st_size / 1024
    latest = data["meta"]["latest"]
    log(
        f"Wrote {args.output} ({size:.0f} KB) | LFS {latest['lfs']} | "
        f"JV {latest['jv']} | sectors {latest['sectors']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
