"""Refresh series independently, retain prior observations, and verify critical date joins."""
import json
import tempfile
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

def refresh(path=DATA, fetch=download_series):
    snapshot = json.loads(path.read_text())
    today = datetime.now(ZoneInfo("America/New_York")).date()
    def get(key):
        for attempt in range(2):
            try:
                return key, fetch(key, today)
            except (OSError, ValueError, KeyError) as error:
                print(f"{key}: attempt {attempt+1} failed ({type(error).__name__})")
        return key, {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = dict(pool.map(get, snapshot["series"]))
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
