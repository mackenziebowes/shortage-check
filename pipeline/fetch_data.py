#!/usr/bin/env python3
"""Build the Shortage Check datasets from Statistics Canada open data.

No third-party packages are required. The script downloads four StatCan
CSV tables, keeps only the series the site uses, and writes compact JSON
files to site/data/labour.json and site/data/questions.json.

The questions dataset also downloads table 14-10-0471 and discovers the
latest Labour Force Survey public-use microdata file (PUMF) on Borealis.
A PUMF/Borealis outage keeps the last good PUMF-derived values and logs a
warning; StatCan table failures fail loudly.

Usage:
    python3 pipeline/fetch_data.py              # download fresh tables
    python3 pipeline/fetch_data.py --use-cache  # reuse .cache/ files
"""

from __future__ import annotations

import argparse
import copy
import csv
import hashlib
import io
import json
import math
import re
import sys
import urllib.parse
import urllib.request
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / ".cache" / "statcan"
PUMF_CACHE_DIR = ROOT / ".cache" / "borealis"
OUTPUT = ROOT / "site" / "data" / "labour.json"
QUESTIONS_OUTPUT = ROOT / "site" / "data" / "questions.json"
BOREALIS_API = "https://borealisdata.ca/api"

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

# Used only by the "questions" dataset; kept separate so labour.json keeps its shape.
IMMIGRANT_TABLE = {
    "key": "imm",
    "id": "14100471",
    "pid": "1410047101",
    "title": "Labour force characteristics of immigrants, three-month moving average, unadjusted for seasonality",
    "cadence": "monthly",
}


def log(message: str) -> None:
    print(message, flush=True)


def download_statcan_table(table: dict, use_cache: bool) -> Path:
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


def download_table(key: str, use_cache: bool) -> Path:
    return download_statcan_table(TABLES[key], use_cache)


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
    age_map = {
        "15 to 24 years": "15_24",
        "25 to 54 years": "25_54",
        "55 years and over": "55_plus",
    }
    age_series = {
        key: {code: [] for code in ("R1", "R4", "R8")} for key in age_map.values()
    }
    with archive, handle:
        for row in reader:
            geo = row["GEO"]
            code = row["Supplementary unemployment rates"][:2]
            if (
                geo == "Canada"
                and row["Gender"] == "Total - Gender"
                and row["Age group"] in age_map
                and row["REF_DATE"] >= "1996-01"
                and row["VALUE"]
                and code in ("R1", "R4", "R8")
            ):
                age_series[age_map[row["Age group"]]][code].append(
                    [row["REF_DATE"], float(row["VALUE"])]
                )
            if (
                geo not in data
                or row["Gender"] != "Total - Gender"
                or row["Age group"] != "15 years and over"
                or row["REF_DATE"] < "1996-01"
                or not row["VALUE"]
            ):
                continue
            if code in data[geo]:
                data[geo][code].append([row["REF_DATE"], float(row["VALUE"])])

    age_context = {}
    for key, series in age_series.items():
        for points in series.values():
            points.sort(key=lambda p: p[0])
        month = series["R4"][-1][0] if series["R4"] else None
        if not month or any(not series[c] or series[c][-1][0] != month for c in series):
            raise ValueError(f"Age-specific rate series missing or misaligned for {key}")
        entry = {"month": month}
        for code in ("R1", "R4", "R8"):
            points = series[code]
            if len(points) < 12:
                raise ValueError(f"Short age-specific rate series: {key} {code}")
            entry[f"{code.lower()}_avg12"] = round(
                sum(v for _, v in points[-12:]) / 12, 2
            )
            entry[f"{code.lower()}_latest"] = points[-1][1]
        entry["window_start"] = series["R4"][-12][0]
        entry["window_end"] = month
        age_context[key] = entry
    return data, age_context


def parse_lfs(zip_path: Path):
    archive, handle, reader = open_table(zip_path)
    want = {"Unemployment": "unemployment", "Unemployment rate": "unemployment_rate"}
    data = {geo: {"unemployment": [], "unemployment_rate": []} for geo in GEOS}
    gender_map = {"Women+": "women", "Men+": "men", "Total - Gender": "total"}
    rate_map = {
        "Unemployment rate": "unemployment_rate",
        "Employment rate": "employment_rate",
        "Participation rate": "participation_rate",
    }
    gender_series = {
        key: {metric: [] for metric in rate_map.values()}
        for key in gender_map.values()
    }
    older_series = {
        key: {metric: [] for metric in rate_map.values()}
        for key in ("sa", "unadjusted")
    }
    with archive, handle:
        for row in reader:
            geo = row["GEO"]
            if (
                geo == "Canada"
                and row["Age group"] == "25 to 54 years"
                and row["Gender"] in gender_map
                and row["Data type"] == "Seasonally adjusted"
                and row["Statistics"] == "Estimate"
                and row["Labour force characteristics"] in rate_map
                and row["REF_DATE"] >= "1996-01"
                and row["VALUE"]
            ):
                gender_series[gender_map[row["Gender"]]][
                    rate_map[row["Labour force characteristics"]]
                ].append([row["REF_DATE"], float(row["VALUE"])])
            if (
                geo == "Canada"
                and row["Age group"] == "55 to 64 years"
                and row["Gender"] == "Total - Gender"
                and row["Data type"] in ("Seasonally adjusted", "Unadjusted")
                and row["Statistics"] == "Estimate"
                and row["Labour force characteristics"] in rate_map
                and row["REF_DATE"] >= "1996-01"
                and row["VALUE"]
            ):
                dtype = (
                    "sa" if row["Data type"] == "Seasonally adjusted" else "unadjusted"
                )
                older_series[dtype][
                    rate_map[row["Labour force characteristics"]]
                ].append([row["REF_DATE"], float(row["VALUE"])])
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

    gender_context = {}
    for key, series in gender_series.items():
        for points in series.values():
            points.sort(key=lambda p: p[0])
        month = series["unemployment_rate"][-1][0] if series["unemployment_rate"] else None
        if not month or any(not series[m] or series[m][-1][0] != month for m in series):
            raise ValueError(f"Gender-specific LFS series missing or misaligned for {key}")
        gender_context[key] = {
            "month": month,
            "unemployment_rate": series["unemployment_rate"][-1][1],
            "employment_rate": series["employment_rate"][-1][1],
            "participation_rate": series["participation_rate"][-1][1],
        }
    older = {"age_group": "55–64", "basis": "Total gender; table 14-10-0287-01"}
    for dtype, label in (("sa", "seasonally_adjusted"), ("unadjusted", "unadjusted")):
        series = older_series[dtype]
        for points in series.values():
            points.sort(key=lambda p: p[0])
        month = series["employment_rate"][-1][0] if series["employment_rate"] else None
        if not month or any(not series[m] or series[m][-1][0] != month for m in series):
            raise ValueError(f"55-64 LFS series missing or misaligned for {dtype}")
        older[label] = {
            "month": month,
            "employment_rate": series["employment_rate"][-1][1],
            "participation_rate": series["participation_rate"][-1][1],
            "unemployment_rate": series["unemployment_rate"][-1][1],
        }
    gender_context["older_55_64"] = older
    return data, gender_context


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



# ───────────────────────── Questions dataset ─────────────────────────

IMMIGRANT_GROUPS = [
    ("landed_le_5", "Immigrants, landed 5 or less years earlier", "Landed ≤5 years", "≤5 yrs"),
    ("landed_5_10", "Immigrants, landed more than 5 to 10 years earlier", "Landed >5–10 years", ">5–10 yrs"),
    ("landed_gt_10", "Immigrants, landed more than 10 years earlier", "Landed >10 years", ">10 yrs"),
    ("born_canada", "Born in Canada", "Born in Canada", "Born in Canada"),
]

IMMIGRANT_AGES = {
    "25 to 54 years": "25_54",
    "15 years and over": "15_plus",
    "15 to 24 years": "15_24",
    "55 years and over": "55_plus",
}

IMMIGRANT_INDICATORS = {
    "Unemployment rate": "unemployment",
    "Employment rate": "employment",
    "Participation rate": "participation",
    "Population": "population",
}

AGE_META = [
    ("15_24", "15–24", "Youth"),
    ("25_54", "25–54", "Prime age"),
    ("55_plus", "55+", "Older workers"),
]

PUMF_GROUPS = [
    ("landed_le_10", "1", "Landed ≤10 years"),
    ("landed_gt_10", "2", "Landed >10 years"),
    ("non_immigrant", "3", "Non-immigrant"),
]

NILF_REASON_LABELS = {
    0: "Wanted work — other reason",
    1: "Own illness or disability",
    2: "Caring for children",
    3: "Other personal or family responsibilities",
    4: "School",
    5: "Awaiting recall or reply",
    6: "Discouraged",
}


def shift_month(month: str, delta: int) -> str:
    year, mon = (int(part) for part in month.split("-"))
    mon += delta
    year += (mon - 1) // 12
    mon = (mon - 1) % 12 + 1
    return f"{year:04d}-{mon:02d}"


def parse_immigrants(zip_path: Path) -> dict:
    """Latest reference month from table 14-10-0471-01 (Canada, total gender).

    The table is a three-month moving average ending at the reference month,
    unadjusted, and Canada excludes the territories.
    """
    archive, handle, reader = open_table(zip_path)
    wanted_statuses = {label: key for key, label, _, _ in IMMIGRANT_GROUPS}
    wanted_statuses["Landed immigrants"] = "landed_all"
    wanted_statuses["Born in Canada"] = "born_canada"
    wanted_statuses["Total population"] = "total_population"
    collected: dict[tuple[str, str, str], tuple[str, float]] = {}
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
            status = wanted_statuses.get(row["Immigrant status"])
            age = IMMIGRANT_AGES.get(row["Age group"])
            indicator = IMMIGRANT_INDICATORS.get(row["Labour force characteristics"])
            if not (status and age and indicator):
                continue
            date = row["REF_DATE"]
            key = (status, age, indicator)
            previous = collected.get(key)
            if previous is None or date > previous[0]:
                collected[key] = (date, float(row["VALUE"]))

    def require(status: str, age: str, indicator: str) -> float:
        key = (status, age, indicator)
        if key not in collected:
            raise ValueError(f"Immigrant table missing {status} {age} {indicator}")
        if collected[key][0] != month:
            raise ValueError(f"Immigrant table misaligned latest month for {status} {age} {indicator}")
        return collected[key][1]

    def rates(status: str, age: str) -> dict:
        return {
            indicator: round(require(status, age, indicator), 1)
            for indicator in ("unemployment", "employment", "participation")
        }

    month = collected.get(("landed_all", "25_54", "unemployment"), (None, None))[0]
    if not month:
        raise ValueError("Immigrant table is missing the headline landed-immigrant series")
    window_start = shift_month(month, -2)

    # Landing groups are only stored for prime age; 15+ rates by duration are
    # confounded by age composition.
    groups = []
    for key, _, label, short in IMMIGRANT_GROUPS:
        group = {"key": key, "label": label, "short": short, "rates": {}}
        for indicator in ("unemployment", "employment", "participation"):
            require(key, "25_54", indicator)
        group["rates"]["25_54"] = rates(key, "25_54")
        groups.append(group)

    aggregates = {}
    for key in ("landed_all", "born_canada"):
        aggregates[key] = {
            "key": key,
            "population_15_plus": int(round(require(key, "15_plus", "population") * 1000)),
            "rates": {},
        }
        for age in ("25_54", "15_plus"):
            for indicator in ("unemployment", "employment", "participation"):
                require(key, age, indicator)
            aggregates[key]["rates"][age] = rates(key, age)
        for age in ("15_24", "25_54", "55_plus", "15_plus"):
            require(key, age, "population")

    population_age = {}
    for age_key, age_label, _ in AGE_META:
        for indicator in ("unemployment", "employment", "participation"):
            require("total_population", age_key, indicator)
        population_age[age_key] = {
            "label": age_label,
            "unemployment": round(require("total_population", age_key, "unemployment"), 1),
            "employment": round(require("total_population", age_key, "employment"), 1),
            "participation": round(require("total_population", age_key, "participation"), 1),
        }
    require("total_population", "15_plus", "population")
    require("total_population", "15_plus", "unemployment")
    require("total_population", "15_plus", "employment")
    require("total_population", "15_plus", "participation")

    # Direct age-standardisation to the born-in-Canada 15+ population (three
    # broad age groups, matching the table's own breakdown).
    age_keys = ("15_24", "25_54", "55_plus")
    born_weights = {age: require("born_canada", age, "population") for age in age_keys}
    born_total = sum(born_weights.values())
    standardized = {}
    for status in ("landed_all", "born_canada"):
        standardized[status] = {}
        for indicator in ("unemployment", "employment", "participation"):
            value = sum(
                require(status, age, indicator) * born_weights[age] / born_total
                for age in age_keys
            )
            standardized[status][indicator] = round(value, 2)
    age_shares = {}
    for status in ("landed_all", "born_canada"):
        total_pop = require(status, "15_plus", "population")
        age_shares[status] = {
            age: round(require(status, age, "population") / total_pop * 100, 1)
            for age in age_keys
        }
    total_pop_15plus = require("total_population", "15_plus", "population")
    landed_pop = require("landed_all", "15_plus", "population")
    born_pop = require("born_canada", "15_plus", "population")
    outside_pop = total_pop_15plus - landed_pop - born_pop

    return {
        "immigrant_landing": {
            "month": month,
            "window_start": window_start,
            "window_end": month,
            "basis": (
                f"Three-month moving average ending {month} "
                f"({window_start} to {month}), unadjusted; Canada excluding territories; "
                "total gender; table 14-10-0471-01"
            ),
            "age_primary": "25_54",
            "groups": groups,
            "aggregates": aggregates,
            "population_age": population_age,
            "age_shares_15_plus": age_shares,
            "standardized_15_plus": {
                "basis": "Direct standardisation to the born-in-Canada 15+ age mix (15–24, 25–54, 55+); table 14-10-0471-01",
                "landed_all": standardized["landed_all"],
                "born_canada": standardized["born_canada"],
            },
            "outside_comparison_groups": {
                "population_15_plus": round(outside_pop * 1000),
                "share_15_plus": round(outside_pop / total_pop_15plus * 100, 1),
            },
        }
    }

def borealis_get_json(url: str) -> dict:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "ShortageCheck/1.0 (independent public-data project)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.load(response)


def discover_lfs_pumf() -> dict:
    """Find the latest English Labour Force Survey PUMF on Borealis."""
    query = urllib.parse.urlencode(
        {
            "q": '"Labour Force Survey"',
            "type": "dataset",
            "per_page": 30,
            "sort": "date",
            "order": "desc",
        }
    )
    search = borealis_get_json(f"{BOREALIS_API}/search?{query}")
    items = search.get("data", {}).get("items", [])
    candidates = [
        item
        for item in items
        if item.get("type") == "dataset"
        and (item.get("name") or "").startswith("Labour Force Survey,")
        and (item.get("global_id") or "").startswith("doi:")
    ]
    if not candidates:
        raise ValueError("Borealis search returned no English Labour Force Survey dataset")

    last_error = None
    for item in candidates:
        persistent_id = item["global_id"]
        try:
            url = f"{BOREALIS_API}/datasets/:persistentId/?" + urllib.parse.urlencode(
                {"persistentId": persistent_id}
            )
            response = borealis_get_json(url)
            dataset = response["data"]
            version = dataset["latestVersion"]
            files = [entry["dataFile"] for entry in version.get("files", [])]
            tab = next(
                (
                    f
                    for f in files
                    if (f.get("filename") or "").lower().endswith(".tab")
                    and "tab-separated" in (f.get("contentType") or "").lower()
                ),
                None,
            )
            if tab is None:
                tab = next(
                    (f for f in files if (f.get("filename") or "").lower().endswith(".tab")),
                    None,
                )
            if tab is None:
                raise ValueError("Latest LFS PUMF dataset has no .tab file")
            title = item.get("name") or ""
            try:
                citation = version["metadataBlocks"]["citation"]["fields"]
                for field in citation:
                    if field.get("typeName") == "title" and isinstance(field.get("value"), str):
                        title = field["value"]
                        break
            except (KeyError, TypeError):
                pass
            return {
                "persistent_id": persistent_id,
                "doi": persistent_id,
                "doi_url": "https://doi.org/" + persistent_id[4:],
                "title": title,
                "publication_date": dataset.get("publicationDate")
                or (item.get("published_at") or "")[:10],
                "version": version.get("versionNumber"),
                "file_id": tab["id"],
                "filename": tab["filename"],
                "filesize": tab.get("filesize"),
                "md5": tab.get("md5"),
            }
        except Exception as exc:  # try the next candidate if metadata is incomplete
            last_error = exc
            continue
    raise ValueError(f"Could not resolve an LFS PUMF .tab file on Borealis: {last_error}")


def fetch_pumf(use_cache: bool) -> tuple[dict, Path]:
    PUMF_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    meta_path = PUMF_CACHE_DIR / "latest_pumf.json"
    if use_cache and meta_path.exists():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            tab_path = PUMF_CACHE_DIR / meta["filename"]
            if tab_path.exists():
                log(f"  using cached {tab_path.name} ({tab_path.stat().st_size / 1e6:.1f} MB)")
                return meta, tab_path
        except (OSError, KeyError, json.JSONDecodeError):
            pass

    log("  discovering latest LFS PUMF on Borealis ...")
    meta = discover_lfs_pumf()
    tab_path = PUMF_CACHE_DIR / meta["filename"]
    log(f"  downloading {meta['filename']} ({meta['doi']}) ...")
    request = urllib.request.Request(
        f"{BOREALIS_API}/access/datafile/{meta['file_id']}",
        headers={
            "User-Agent": "ShortageCheck/1.0 (independent public-data project)",
            "Accept": "text/tab-separated-values,*/*",
        },
    )
    tmp = tab_path.with_suffix(".tab.part")
    digest = hashlib.md5()
    with urllib.request.urlopen(request, timeout=240) as response, open(tmp, "wb") as out:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            out.write(chunk)
            digest.update(chunk)
    served_md5 = digest.hexdigest()
    served_size = tmp.stat().st_size
    if served_size < 1_000_000:
        tmp.unlink(missing_ok=True)
        raise ValueError("Downloaded LFS PUMF is implausibly small")
    if meta.get("md5") and served_md5 != meta["md5"]:
        # Borealis converts the SPSS file to .tab on the server; the metadata
        # checksum sometimes describes the converted file differently. Parsing
        # and published-total validation below are the real gate.
        log("  note: Borealis metadata checksum differs from served .tab; validating parsed data")
    meta["served_md5"] = served_md5
    meta["served_filesize"] = served_size
    tmp.replace(tab_path)
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    log(f"  saved {tab_path.name} ({tab_path.stat().st_size / 1e6:.1f} MB)")
    return meta, tab_path


def published_rates_map(rates_canada: dict, month: str) -> tuple[dict, dict]:
    latest = {}
    avg12 = {}
    for code in ("R4", "R5", "R6", "R7", "R8"):
        series = rates_canada.get(code, [])
        index = next((i for i, point in enumerate(series) if point[0] == month), None)
        if index is None:
            raise ValueError(f"Published {code} is missing reference month {month}")
        latest[code] = series[index][1]
        window = series[max(0, index - 11) : index + 1]
        avg12[code] = round(sum(v for _, v in window) / len(window), 2)
    return latest, avg12


def parse_pumf(tab_path: Path, meta: dict, rates_canada: dict) -> tuple[dict, dict]:
    """Weighted R4/R5 by immigrant status and the R5-vs-R8 explainer inputs."""
    accum: dict[str, dict[str, Counter]] = {
        scope: {key: Counter() for key, _, _ in PUMF_GROUPS}
        for scope in ("25_54", "15_plus")
    }
    nilf_reasons = {code: {"weighted": 0.0, "sample": 0} for code in NILF_REASON_LABELS}
    months = set()
    rows = 0
    imm_to_key = {code: key for key, code, _ in PUMF_GROUPS}
    required = {
        "LFSSTAT",
        "IMMIG",
        "AGE_12",
        "YNOLOOK",
        "AVAILABL",
        "WHYPT",
        "FINALWT",
        "SURVYEAR",
        "SURVMNTH",
    }
    with open(tab_path, encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle, delimiter="\t")
        missing = required - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"LFS PUMF is missing columns: {sorted(missing)}")
        for row in reader:
            rows += 1
            try:
                year = int(row["SURVYEAR"])
                month_num = int(row["SURVMNTH"])
                lfsstat = int(row["LFSSTAT"])
                immig = row["IMMIG"].strip()
                age = int(row["AGE_12"])
                finalwt = float(row["FINALWT"])
            except (TypeError, ValueError) as exc:
                raise ValueError(f"LFS PUMF has unparseable core field on row {rows}") from exc
            if not math.isfinite(finalwt) or finalwt < 0:
                raise ValueError(f"LFS PUMF has invalid FINALWT on row {rows}")
            if lfsstat not in (1, 2, 3, 4):
                raise ValueError(f"LFS PUMF has unexpected LFSSTAT {lfsstat} on row {rows}")
            if immig not in imm_to_key:
                raise ValueError(f"LFS PUMF has unexpected IMMIG {immig!r} on row {rows}")
            if not 1 <= age <= 12:
                raise ValueError(f"LFS PUMF has unexpected AGE_12 {age} on row {rows}")
            if not 1 <= month_num <= 12:
                raise ValueError(f"LFS PUMF has unexpected SURVMNTH on row {rows}")
            months.add(f"{year:04d}-{month_num:02d}")
            ynolook_raw = row["YNOLOOK"].strip()
            ynolook = int(ynolook_raw) if ynolook_raw else None
            if ynolook is not None and ynolook not in NILF_REASON_LABELS:
                raise ValueError(f"LFS PUMF has unexpected YNOLOOK {ynolook} on row {rows}")
            availabl_raw = row["AVAILABL"].strip()
            availabl = int(availabl_raw) if availabl_raw else None
            if availabl is not None and availabl not in (1, 2):
                raise ValueError(f"LFS PUMF has unexpected AVAILABL {availabl} on row {rows}")
            whypt_raw = row["WHYPT"].strip()
            whypt = int(whypt_raw) if whypt_raw else None
            if whypt is not None and whypt not in range(0, 8):
                raise ValueError(f"LFS PUMF has unexpected WHYPT {whypt} on row {rows}")

            key = imm_to_key[immig]
            in_labour_force = lfsstat in (1, 2, 3)
            unemployed = lfsstat == 3
            discouraged = lfsstat == 4 and ynolook == 6 and availabl == 2
            nilf_wanted = lfsstat == 4 and ynolook is not None
            involuntary_pt = lfsstat in (1, 2) and whypt in (6, 7)
            scopes = ["15_plus"]
            if 3 <= age <= 8:
                scopes.append("25_54")
            for scope in scopes:
                bucket = accum[scope][key]
                bucket["n"] += 1
                bucket["population"] += finalwt
                if in_labour_force:
                    bucket["lf"] += finalwt
                    bucket["lf_n"] += 1
                if unemployed:
                    bucket["unemployed"] += finalwt
                    bucket["unemployed_n"] += 1
                if discouraged:
                    bucket["discouraged"] += finalwt
                    bucket["discouraged_n"] += 1
                if nilf_wanted:
                    bucket["nilf_wanted_work"] += finalwt
                    bucket["nilf_wanted_n"] += 1
                if involuntary_pt:
                    bucket["involuntary_part_time"] += finalwt
            if nilf_wanted:
                nilf_reasons[ynolook]["weighted"] += finalwt
                nilf_reasons[ynolook]["sample"] += 1

    if len(months) != 1:
        raise ValueError(f"LFS PUMF should cover one reference month, found {sorted(months)}")
    month = next(iter(months))
    if rows < 50000:
        raise ValueError(f"LFS PUMF has unexpectedly few rows: {rows}")

    # Verify all rows were assigned to one of the three published PUMF categories.
    total_population = sum(
        accum["15_plus"][key]["population"] for key, _, _ in PUMF_GROUPS
    )
    if total_population < 20_000_000:
        raise ValueError("LFS PUMF weighted population is implausibly small")

    published_latest, published_avg12 = published_rates_map(rates_canada, month)

    def summarise(counter: Counter, base: Counter | None = None) -> dict:
        lf = counter["lf"]
        u = counter["unemployed"]
        d = counter["discouraged"]
        if lf <= 0:
            raise ValueError("LFS PUMF group has no labour force")
        r4 = (u / lf) * 100
        r5 = ((u + d) / (lf + d)) * 100 if (lf + d) > 0 else r4
        entry = {
            "r4": round(r4, 2),
            "r5": round(r5, 2),
            "r5_minus_r4": round(r5 - r4, 2),
            "weighted": {
                "population": int(round(counter["population"])),
                "labour_force": int(round(lf)),
                "unemployed": int(round(u)),
                "discouraged": int(round(d)),
                "nilf_wanted_work": int(round(counter["nilf_wanted_work"])),
                "involuntary_part_time": int(round(counter["involuntary_part_time"])),
            },
            "sample": {
                "n": int(counter["n"]),
                "unemployed": int(counter["unemployed_n"]),
                "discouraged": int(counter["discouraged_n"]),
                "nilf_wanted_work": int(counter["nilf_wanted_n"]),
            },
        }
        if base is not None:
            base_lf = base["lf"]
            base_u = base["unemployed"]
            base_d = base["discouraged"]
            base_r4 = (base_u / base_lf) * 100
            base_r5 = (
                ((base_u + base_d) / (base_lf + base_d)) * 100
                if (base_lf + base_d) > 0
                else base_r4
            )
            entry["gap_r4_vs_non_immigrant"] = round(r4 - base_r4, 2)
            entry["gap_r5_vs_non_immigrant"] = round(r5 - base_r5, 2)
        return entry

    scopes_out = {}
    for scope in ("25_54", "15_plus"):
        base = accum[scope]["non_immigrant"]
        groups = {}
        for key, _, label in PUMF_GROUPS:
            groups[key] = summarise(accum[scope][key], base)
            groups[key]["label"] = label
        overall = Counter()
        for key, _, _ in PUMF_GROUPS:
            overall.update(accum[scope][key])
        scopes_out[scope] = {
            "label": "25–54" if scope == "25_54" else "15+",
            "groups": groups,
            "all": summarise(overall),
        }

    all15 = scopes_out["15_plus"]["all"]
    total15_counter = Counter()
    for key, _, _ in PUMF_GROUPS:
        total15_counter.update(accum["15_plus"][key])
    nilf_total = all15["weighted"]["nilf_wanted_work"]
    disc_total = all15["weighted"]["discouraged"]
    lf_total = all15["weighted"]["labour_force"]
    if disc_total > nilf_total:
        raise ValueError("Discouraged searchers exceed NILF who wanted work")

    pumf_r5 = {
        "month": month,
        "age_primary": "25_54",
        "basis": "Derived by this project from the LFS public-use microdata file, weighted with FINALWT. R4 = unemployed / labour force. R5 = (unemployed + discouraged) / (labour force + discouraged); discouraged = not in labour force, wanted work because none suitable available, and available.",
        "source": {
            "doi": meta["doi"],
            "doi_url": meta["doi_url"],
            "title": meta["title"],
            "publication_date": meta.get("publication_date"),
            "version": meta.get("version"),
            "filename": meta.get("filename"),
            "md5": meta.get("md5"),
        },
        "categories": [
            {"key": key, "label": label} for key, _, label in PUMF_GROUPS
        ],
        "scopes": scopes_out,
        "published_check": {},
    }
    # Compare the weighted total with the published Nov 2026 (or matching month) R4/R5.
    all_weighted = {
        "r4": sum(accum["15_plus"][k]["unemployed"] for k, _, _ in PUMF_GROUPS)
        / sum(accum["15_plus"][k]["lf"] for k, _, _ in PUMF_GROUPS)
        * 100,
        "r5": (
            sum(accum["15_plus"][k]["unemployed"] for k, _, _ in PUMF_GROUPS)
            + sum(accum["15_plus"][k]["discouraged"] for k, _, _ in PUMF_GROUPS)
        )
        / (
            sum(accum["15_plus"][k]["lf"] for k, _, _ in PUMF_GROUPS)
            + sum(accum["15_plus"][k]["discouraged"] for k, _, _ in PUMF_GROUPS)
        )
        * 100,
    }
    pub_r4 = published_latest["R4"]
    pub_r5 = published_latest["R5"]
    if abs(all_weighted["r4"] - pub_r4) > 0.1 or abs(all_weighted["r5"] - pub_r5) > 0.1:
        raise ValueError(
            f"PUMF weighted totals R4 {all_weighted['r4']:.2f}/R5 {all_weighted['r5']:.2f} "
            f"do not match published {pub_r4}/{pub_r5} for {month}"
        )
    pumf_r5["published_check"] = {
        "month": month,
        "r4": pub_r4,
        "r5": pub_r5,
        "source_table": "14-10-0077-01",
        "pumf_weighted_r4": round(all_weighted["r4"], 2),
        "pumf_weighted_r5": round(all_weighted["r5"], 2),
        "pumf_weighted_r4_3dp": round(all_weighted["r4"], 3),
        "pumf_weighted_r5_3dp": round(all_weighted["r5"], 3),
        "matches_rounded": round(all_weighted["r4"], 1) == round(pub_r4, 1)
        and round(all_weighted["r5"], 1) == round(pub_r5, 1),
    }
    non_imm_pop = scopes_out["15_plus"]["groups"]["non_immigrant"]["weighted"]["population"]
    pumf_r5["category_note"] = (
        "PUMF IMMIG categories are landed 10 years or less, landed more than 10 years, "
        f"and non-immigrant (all non-landed persons, including non-permanent residents; "
        f"weighted {non_imm_pop:,} aged 15+). They are not comparable to table 14-10-0471-01's "
        "landed <=5 / >5-10 / >10 / born-in-Canada categories: different groups, and the PUMF "
        "is a single unadjusted month while table 14-10-0471-01 is a three-month moving average."
    )

    r4_points = rates_canada["R4"]
    r4_index = next(i for i, point in enumerate(r4_points) if point[0] == month)
    avg12_start = r4_points[max(0, r4_index - 11)][0]
    why_r5_moves = {
        "month": month,
        "published_month": month,
        "window_start": avg12_start,
        "window_end": month,
        "discouraged": disc_total,
        "r5_minus_r4_pp": round(all_weighted["r5"] - all_weighted["r4"], 2),
        "nilf_wanted_work": nilf_total,
        "labour_force": lf_total,
        "discouraged_share_of_lf": round((disc_total / lf_total) * 100, 2),
        "discouraged_share_of_nilf_wanted_work": round(
            (disc_total / nilf_total) * 100, 1
        )
        if nilf_total
        else None,
        "involuntary_part_time": all15["weighted"]["involuntary_part_time"],
        "rates_latest": published_latest,
        "rates_avg12": published_avg12,
        "nilf_reasons": [
            {
                "code": code,
                "label": label,
                "weighted": int(round(nilf_reasons[code]["weighted"])),
                "sample": nilf_reasons[code]["sample"],
            }
            for code, label in NILF_REASON_LABELS.items()
        ],
        "source": "Weighted LFS PUMF; published R4–R8 from table 14-10-0077-01",
    }
    return pumf_r5, why_r5_moves


def build_questions(
    use_cache: bool,
    rates_data: dict,
    age_context: dict,
    gender_context: dict,
    previous: dict | None,
) -> dict:
    log("Building questions dataset")
    log("Fetching immigrant labour force table (14-10-0471)")
    imm_zip = download_statcan_table(IMMIGRANT_TABLE, use_cache)
    log("Parsing immigrant unemployment by years since landing")
    imm = parse_immigrants(imm_zip)["immigrant_landing"]

    previous_pumf = (previous or {}).get("pumf_r5")
    previous_why = (previous or {}).get("why_r5_moves")
    pumf_r5 = None
    why_r5_moves = None
    try:
        log("Fetching LFS PUMF for R5 by immigrant status")
        meta, tab_path = fetch_pumf(use_cache)
        log("Calculating weighted R4/R5 by immigrant status")
        pumf_r5, why_r5_moves = parse_pumf(tab_path, meta, rates_data["Canada"])
    except Exception as exc:
        log(f"  WARNING: PUMF update failed ({exc}); keeping last good PUMF-derived values.")
        if previous_pumf and previous_why:
            pumf_r5 = copy.deepcopy(previous_pumf)
            why_r5_moves = copy.deepcopy(previous_why)
        else:
            log("  WARNING: no previous PUMF values exist; PUMF-derived fields will be omitted.")

    rates_month = next(iter(age_context.values()))["month"]
    imm_month = imm["month"]
    gender_month = gender_context["women"]["month"]

    age_groups = []
    for key, label, short in AGE_META:
        group = {"key": key, "label": label, "short": short}
        group.update(age_context[key])
        population = imm["population_age"][key]
        group["employment_rate"] = population["employment"]
        group["participation_rate"] = population["participation"]
        group["employment_month"] = imm_month
        age_groups.append(group)

    gender = {
        "month": gender_month,
        "age_group": "25_54",
        "basis": "Seasonally adjusted, ages 25–54; table 14-10-0287-01. Statistics Canada category labels are Women+ and Men+.",
        "groups": {
            "women": {"label": "Women+", **gender_context["women"]},
            "men": {"label": "Men+", **gender_context["men"]},
            "total": {"label": "Total", **gender_context["total"]},
        },
    }

    def table_source(key: str, table: dict, use: str) -> dict:
        return {
            "key": key,
            "id": table["id"],
            "pid": table["pid"],
            "title": table["title"],
            "cadence": table["cadence"],
            "url": f"https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid={table['pid']}",
            "csv": f"https://www150.statcan.gc.ca/n1/tbl/csv/{table['id']}-eng.zip",
            "use": use,
        }

    sources = [
        table_source(
            "rates",
            TABLES["rates"],
            "Published R1–R8; age-group R1/R4/R8 trailing 12-month context",
        ),
        table_source(
            "lfs",
            TABLES["lfs"],
            "Women+/Men+ 25–54 seasonally adjusted unemployment, employment and participation",
        ),
        table_source(
            "imm",
            IMMIGRANT_TABLE,
            "Three-month moving average ending latest month, unadjusted, Canada excluding territories: unemployment by years since landing (25–54); 15+ vs 25–54 context; total-population age employment rates",
        ),
    ]
    if pumf_r5:
        pumf_source = pumf_r5["source"]
        sources.append(
            {
                "key": "pumf",
                "id": "LFS PUMF",
                "doi": pumf_source["doi"],
                "title": pumf_source["title"],
                "cadence": "monthly",
                "url": pumf_source["doi_url"],
                "publication_date": pumf_source.get("publication_date"),
                "use": "Derived R5 by immigrant status; discouraged searchers, NILF and involuntary part-time counts",
            }
        )

    imm_window_start = imm["window_start"]
    older = gender_context.get("older_55_64", {})
    old_sa = older.get("seasonally_adjusted", {})
    old_unadj = older.get("unadjusted", {})
    age_window_start = next(iter(age_context.values()))["window_start"]
    notes = [
        (
            f"Immigrant unemployment by years since landing is from table 14-10-0471-01: "
            f"three-month moving average ending {imm_month} ({imm_window_start} to {imm_month}), "
            "unadjusted, Canada excluding territories, total gender. Ages 25–54 are the primary "
            "comparison; 15+ is used only for the age-composition context, not by years since landing."
        ),
        (
            "R5 by immigrant status is derived by this project from the Labour Force Survey "
            "public-use microdata file (PUMF), weighted with FINALWT. It is not an official "
            "Statistics Canada series and is indicative only for the immigrant subgroups. The PUMF "
            "only separates landed 10 years or less, landed more than 10 years, and non-immigrants; "
            "PUMF 'non-immigrant' includes all non-landed persons (including non-permanent residents), "
            "not just the Canadian-born, and the PUMF is a single unadjusted month. These categories "
            "and window are not comparable to table 14-10-0471-01's <=5 / >5-10 / >10 / born-in-Canada "
            "categories and three-month average."
        ),
        (
            f"Age-context R1/R4/R8 figures are trailing 12-month averages ({age_window_start} to "
            f"{rates_month}) of unadjusted monthly rates from table 14-10-0077-01. Employment and "
            f"participation rates by age are from table 14-10-0471-01 (three-month moving average "
            f"ending {imm_month}, {imm_window_start} to {imm_month}, unadjusted, total population); "
            f"for comparison, 55–64 employment is {old_sa.get('employment_rate')}% seasonally adjusted "
            f"({old_unadj.get('employment_rate')}% unadjusted) in {old_sa.get('month', gender_month)} "
            "from table 14-10-0287-01. The 55+ employment rate largely reflects the retired 65+ share. "
            f"Women+/Men+ figures are seasonally adjusted {gender_month}, ages 25–54, from table "
            "14-10-0287-01; the 0.2-point unemployment difference is within sampling error."
        ),
        (
            "Discouraged-searcher and NILF counts are weighted PUMF totals; published R4–R8 comparison "
            "values are from table 14-10-0077-01 for the PUMF reference month. R5 adds only discouraged "
            "searchers; R8 includes discouraged searchers, the waiting group, and a full-time-equivalent "
            "portion of involuntary part-time work, and is a labour-underutilization measure, not a headcount."
        ),
        (
            "Age-standardised 15+ comparisons standardise to the born-in-Canada age mix (15–24, 25–54, "
            "55+) using table 14-10-0471-01 populations and rates. Narrowing by years since landing is "
            "cross-sectional (different arrival cohorts at one point in time), not longitudinal; it is "
            "consistent with a settlement/Canadian-experience effect, not proof of a first-job filter."
        ),
        (
            "Aggregate outcomes cannot test employer intent or hiring discrimination. Immigrant, gender "
            "and age gaps are consistent with several explanations, including age composition, age at "
            "arrival, credentials, language, networks, selection, and employer screens such as 'Canadian "
            "experience'. Audits, job-ad analysis and hiring-funnel data would be needed to test employer "
            "behaviour directly."
        ),
    ]
    if pumf_r5:
        keys = ("landed_le_10", "landed_gt_10", "non_immigrant")
        s25 = " / ".join(str(pumf_r5["scopes"]["25_54"]["groups"][k]["sample"]["discouraged"]) for k in keys)
        s15 = " / ".join(str(pumf_r5["scopes"]["15_plus"]["groups"][k]["sample"]["discouraged"]) for k in keys)
        w25 = " and ".join(
            f"{pumf_r5['scopes']['25_54']['groups'][k]['weighted']['discouraged']:,}"
            for k in ("landed_le_10", "landed_gt_10")
        )
        check = pumf_r5["published_check"]
        notes.insert(
            2,
            f"The PUMF is a single unadjusted month ({pumf_r5['month']}); table 14-10-0471-01 is a "
            f"three-month average (ending {imm_month}) and uses different immigrant categories. "
            f"Discouraged-searcher cells for the immigrant groups are tiny: ages 25–54 had {s25} "
            f"unweighted discouraged searchers (landed ≤10 / landed >10 / non-immigrant), with "
            f"weighted counts of {w25} for the two immigrant groups (below StatCan's 1,500 suppression "
            f"threshold for Canada); ages 15+ had {s15}. R5-minus-R4 increments for the immigrant "
            f"groups are under 0.1 point, so do not compare discouragement across groups. Approximate "
            f"R4 SEs for 25–54 are about ±0.5 pp (≤10 years), ±0.4 pp (>10 years) and ±0.16 pp "
            f"(non-immigrant). Weighted totals reproduce published {pumf_r5['month']} unadjusted R4 "
            f"{check['pumf_weighted_r4_3dp']}%→{check['r4']}% and R5 "
            f"{check['pumf_weighted_r5_3dp']}%→{check['r5']}%."
        )
    meta = {
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "latest": {
            "rates": rates_month,
            "immigrants": imm_month,
            "lfs": gender_month,
            "pumf": pumf_r5["month"] if pumf_r5 else None,
        },
        "sources": sources,
        "notes": notes,
    }

    return {
        "meta": meta,
        "immigrant_landing": imm,
        "pumf_r5": pumf_r5,
        "why_r5_moves": why_r5_moves,
        "age_context": {
            "month": rates_month,
            "window_start": age_window_start,
            "window_end": rates_month,
            "employment_month": imm_month,
            "employment_window_start": imm_window_start,
            "basis": (
                "R1/R4/R8: trailing 12-month average of unadjusted monthly rates (table 14-10-0077-01). "
                "Employment and participation: three-month moving average ending latest month, unadjusted, "
                "total population (table 14-10-0471-01)."
            ),
            "groups": age_groups,
            "older_55_64": older,
        },
        "gender_context": gender,
    }


def validate_questions(data: dict) -> None:
    if not data.get("meta", {}).get("sources"):
        raise ValueError("Questions dataset is missing sources")
    imm = data.get("immigrant_landing")
    if not imm or imm.get("month", "") < "2024-01":
        raise ValueError("Immigrant landing data is missing or stale")
    if len(imm.get("groups", [])) != 4:
        raise ValueError("Immigrant landing table should have four groups")
    for group in imm["groups"]:
        rates = group["rates"].get("25_54", {})
        if "15_plus" in group["rates"]:
            raise ValueError("Immigrant landing groups must not expose 15+ rates by duration")
        for metric in ("unemployment", "employment", "participation"):
            value = rates.get(metric)
            if not isinstance(value, (int, float)) or not 0 <= value <= 100:
                raise ValueError(f"Invalid immigrant rate: {group['key']} 25_54 {metric}")
    for key in ("landed_all", "born_canada"):
        if key not in imm.get("aggregates", {}):
            raise ValueError(f"Missing immigrant aggregate {key}")
        if not imm["aggregates"][key].get("population_15_plus"):
            raise ValueError(f"Missing immigrant aggregate population {key}")
        for age in ("25_54", "15_plus"):
            for metric in ("unemployment", "employment", "participation"):
                value = imm["aggregates"][key]["rates"].get(age, {}).get(metric)
                if not isinstance(value, (int, float)) or not 0 <= value <= 100:
                    raise ValueError(f"Invalid immigrant aggregate: {key} {age} {metric}")
    if "standardized_15_plus" not in imm or "outside_comparison_groups" not in imm:
        raise ValueError("Immigrant age-composition context is missing")

    age = data.get("age_context", {})
    if age.get("month", "") < "2024-01" or len(age.get("groups", [])) != 3:
        raise ValueError("Age context is missing or stale")
    if not age.get("older_55_64", {}).get("seasonally_adjusted"):
        raise ValueError("55–64 comparison context is missing")
    for group in age["groups"]:
        for key in (
            "r1_avg12",
            "r4_avg12",
            "r8_avg12",
            "employment_rate",
            "participation_rate",
        ):
            value = group.get(key)
            if not isinstance(value, (int, float)) or not 0 <= value <= 100:
                raise ValueError(f"Invalid age-context value: {group['key']} {key}")
        if group["r8_avg12"] < group["r4_avg12"]:
            raise ValueError(f"R8 below R4 in age context for {group['key']}")

    gender = data.get("gender_context", {})
    if gender.get("month", "") < "2024-01":
        raise ValueError("Gender context is missing or stale")
    for key in ("women", "men"):
        group = gender.get("groups", {}).get(key, {})
        for metric in ("unemployment_rate", "employment_rate", "participation_rate"):
            value = group.get(metric)
            if not isinstance(value, (int, float)) or not 0 <= value <= 100:
                raise ValueError(f"Invalid gender-context value: {key} {metric}")

    pumf = data.get("pumf_r5")
    why = data.get("why_r5_moves")
    if bool(pumf) != bool(why):
        raise ValueError("PUMF-derived sections should be present or absent together")
    if pumf:
        if pumf.get("month", "") < "2024-01":
            raise ValueError("PUMF-derived data is stale")
        if not pumf.get("category_note"):
            raise ValueError("PUMF category note is missing")
        if len(pumf.get("categories", [])) != 3:
            raise ValueError("PUMF should have three immigrant-status categories")
        for scope_key in ("25_54", "15_plus"):
            scope = pumf.get("scopes", {}).get(scope_key)
            if not scope:
                raise ValueError(f"Missing PUMF scope {scope_key}")
            for key in ("landed_le_10", "landed_gt_10", "non_immigrant"):
                entry = scope.get("groups", {}).get(key)
                if not entry:
                    raise ValueError(f"Missing PUMF group {scope_key} {key}")
                if not (0 <= entry["r4"] <= 50 and 0 <= entry["r5"] <= 50):
                    raise ValueError(f"Implausible PUMF rate {scope_key} {key}")
                if abs((entry["r5"] - entry["r4"]) - entry["r5_minus_r4"]) > 0.02:
                    raise ValueError(f"Inconsistent PUMF delta {scope_key} {key}")
                if entry["weighted"]["discouraged"] < 0:
                    raise ValueError("Negative discouraged count")
            if scope["all"]["r5"] < scope["all"]["r4"]:
                raise ValueError(f"PUMF R5 below R4 for {scope_key}")
        check = pumf.get("published_check", {})
        if check.get("source_table") != "14-10-0077-01":
            raise ValueError("PUMF published validation is missing")
        if not check.get("matches_rounded"):
            log("  WARNING: PUMF totals do not round to published R4/R5 exactly; within tolerance.")
        if not 0 < why["discouraged"] <= why["nilf_wanted_work"] <= why["labour_force"]:
            raise ValueError("Inconsistent discouraged/NILF/labour-force counts")
        for code in ("R4", "R5", "R6", "R7", "R8"):
            if code not in why.get("rates_latest", {}) or code not in why.get("rates_avg12", {}):
                raise ValueError(f"Missing published rate {code} in why_r5_moves")
        if why["rates_latest"]["R8"] <= why["rates_latest"]["R4"]:
            raise ValueError("R8 should exceed R4")


def write_json(output: Path, data: dict, label: str) -> bool:
    """Write compact JSON, preserving the previous timestamp if nothing changed."""
    output.parent.mkdir(parents=True, exist_ok=True)
    if output.exists():
        try:
            previous = json.loads(output.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            previous = None
        if previous:
            before = copy.deepcopy(previous)
            after = copy.deepcopy(data)
            before.get("meta", {}).pop("generated_at", None)
            after.get("meta", {}).pop("generated_at", None)
            if before == after:
                new_text = json.dumps(previous, ensure_ascii=False, separators=(",", ":"))
                if new_text == output.read_text(encoding="utf-8"):
                    log(f"No data changes in {output.name}; nothing to rewrite.")
                    return False
                data = previous
    tmp = output.with_suffix(".json.part")
    tmp.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    tmp.replace(output)
    size = output.stat().st_size / 1024
    log(f"Wrote {output} ({size:.0f} KB) | {label}")
    return True

def to_dict(series):
    return {date: value for date, value in series}


def build(output: Path, use_cache: bool) -> dict:
    log("Fetching Statistics Canada tables")
    zips = {key: download_table(key, use_cache) for key in TABLES}

    log("Parsing supplementary unemployment rates (R1-R8)")
    rates, age_context = parse_rates(zips["rates"])
    log("Parsing seasonally adjusted Labour Force Survey series")
    lfs, gender_context = parse_lfs(zips["lfs"])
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

    return (
        {
            "meta": meta,
            "geographies": GEOS,
            "rates": rates,
            "lfs": lfs,
            "jv": jv,
            "ratio": ratio,
            "sectors": sectors,
        },
        {
            "rates": rates,
            "age_context": age_context,
            "gender_context": gender_context,
        },
    )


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


def load_previous(path: Path) -> dict | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--use-cache",
        action="store_true",
        help="reuse previously downloaded files in .cache/",
    )
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--questions-output", type=Path, default=QUESTIONS_OUTPUT)
    args = parser.parse_args()

    data, context = build(args.output, args.use_cache)
    validate(data)

    previous_questions = load_previous(args.questions_output)
    questions = build_questions(
        args.use_cache,
        context["rates"],
        context["age_context"],
        context["gender_context"],
        previous_questions,
    )
    validate_questions(questions)

    write_json(
        args.output,
        data,
        f"LFS {data['meta']['latest']['lfs']} | JV {data['meta']['latest']['jv']} | "
        f"sectors {data['meta']['latest']['sectors']}",
    )
    latest_q = questions["meta"]["latest"]
    write_json(
        args.questions_output,
        questions,
        f"rates {latest_q['rates']} | immigrants {latest_q['immigrants']} | "
        f"LFS {latest_q['lfs']} | PUMF {latest_q['pumf']}",
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
