"""Refresh series independently, retain prior observations, and verify critical date joins."""
import json
import tempfile
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.request import urlopen, Request
from urllib.parse import urlencode
from refresh_snapshot import merge

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "watchfloor/watchfloor.json"

def download_series(key, today):
    import csv
    import io
    import math
    import re
    api_key = os.environ.get("FRED_API_KEY")
    if api_key:
        params = urlencode({"series_id": key, "api_key": api_key, "file_type": "json",
                            "observation_start": (today-timedelta(days=425)).isoformat(),
                            "observation_end": today.isoformat()})
        try:
            with urlopen("https://api.stlouisfed.org/fred/series/observations?" + params, timeout=12) as response:
                observations = json.load(response)["observations"]
            result = {row["date"]: float(row["value"]) for row in observations if row["value"] != "."}
            if result:
                return result
        except (OSError, ValueError, KeyError):
            print(f"{key}: authenticated feed unavailable")
    # FRED's static table download is served separately from its graph exporter.
    table_request = Request(f"https://fred.stlouisfed.org/data/{key}.txt",
                            headers={"User-Agent": "EconomicWatchfloor/3"})
    try:
        with urlopen(table_request, timeout=8) as response:
            table = response.read().decode("utf-8-sig")
        result = {}
        for day, raw in re.findall(r"(?m)^\s*(\d{4}-\d{2}-\d{2})\s+(-?\d+(?:\.\d+)?)\s*$", table):
            if (today-timedelta(days=425)).isoformat() <= day <= today.isoformat():
                result[day] = float(raw)
        if result:
            return result
    except (OSError, ValueError):
        pass
    params = urlencode(dict(id=key, cosd=today-timedelta(days=425), coed=today))
    req = Request("https://fred.stlouisfed.org/graph/fredgraph.csv?"+params,
                  headers={"User-Agent":"EconomicWatchfloor/3"})
    with urlopen(req, timeout=10) as response:
        reader = csv.DictReader(io.StringIO(response.read().decode("utf-8-sig")))
        result = {}
        for row in reader:
            value = row[key].strip()
            if value in ("", "."):
                continue
            number = float(value)
            if not math.isfinite(number):
                raise ValueError("Invalid observation")
            result[row.get("observation_date") or row["DATE"]] = number
        return result

def direct_rates(today, missing):
    """Use Treasury and New York Fed observations when the FRED feed is unavailable."""
    from xml.etree import ElementTree

    yields = {"DGS1MO": "BC_1MONTH", "DGS3MO": "BC_3MONTH", "DGS1": "BC_1YEAR",
              "DGS2": "BC_2YEAR", "DGS5": "BC_5YEAR", "DGS10": "BC_10YEAR",
              "DGS30": "BC_30YEAR"}
    result = {}
    for feed, columns in (("daily_treasury_yield_curve", yields),
                          ("daily_treasury_real_yield_curve", {"DFII10": "TC_10YEAR"})):
        wanted = missing.intersection(columns)
        if not wanted:
            continue
        params = urlencode({"data": feed, "field_tdr_date_value": today.year})
        url = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?" + params
        try:
            with urlopen(url, timeout=15) as response:
                root = ElementTree.parse(response)
            for row in root.findall(".//{*}properties"):
                day = row.findtext("{*}NEW_DATE", "")[:10]
                if not day:
                    continue
                for key in wanted:
                    value = row.findtext("{*}" + columns[key])
                    if value:
                        result.setdefault(key, {})[day] = float(value)
        except (OSError, ValueError, ElementTree.ParseError) as exc:
            print(f"Treasury {feed}: {exc}")
    for key, feed in (("SOFR", "secured/sofr"), ("DFF", "unsecured/effr")):
        if key not in missing:
            continue
        try:
            with urlopen(f"https://markets.newyorkfed.org/api/rates/{feed}/last/10.json", timeout=15) as response:
                rates = json.load(response)["refRates"]
            result[key] = {r["effectiveDate"]: float(r["percentRate"]) for r in rates}
        except (OSError, ValueError, KeyError) as exc:
            print(f"New York Fed {key}: {exc}")
    return result

def refresh(path=DATA, fetch=download_series):
    snapshot = json.loads(path.read_text())
    today = datetime.now(ZoneInfo("America/New_York")).date()
    def get(key):
        try:
            return key, fetch(key, today)
        except (OSError, ValueError, KeyError) as error:
            print(f"{key}: FRED download failed ({error})")
        return key, {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = dict(pool.map(get, snapshot["series"]))
    needs_source_check = set()
    for key, values in rows.items():
        latest_saved = max(day for day, _ in snapshot["series"][key]["observations"])
        if max(values, default="") < latest_saved:
            needs_source_check.add(key)
    if needs_source_check:
        for key, source_rows in direct_rates(today, needs_source_check).items():
            rows[key].update(source_rows)
    updated = merge(snapshot, rows, today)
    for group in (["SOFR","IORB"], ["DGS10","DFII10"],
                  ["DGS1MO","DGS3MO","DGS1","DGS2","DGS5","DGS10","DGS30"]):
        common = set.intersection(*(set(dict(updated["series"][key]["observations"])) for key in group))
        if len(common) < 2:
            raise ValueError("Insufficient common dates for "+", ".join(group))
    with tempfile.NamedTemporaryFile("w",dir=path.parent,delete=False) as out:
        json.dump(updated,out,separators=(",",":"),allow_nan=False)
    Path(out.name).replace(path)

if __name__ == "__main__":
    refresh()
