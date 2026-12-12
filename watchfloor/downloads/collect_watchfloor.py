"""Collect FRED observations. Run with Python 3.10+; no external packages required."""
import argparse
import csv
import io
import json
import math
import os
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SERIES = {
    "VIXCLS": ("CBOE volatility index", "index", "daily"),
    "DCOILWTICO": ("WTI crude oil", "USD/barrel", "daily"),
    "SOFR": ("Secured overnight financing rate", "%", "daily"),
    "IORB": ("Interest on reserve balances", "%", "daily"),
    "DFF": ("Effective federal funds rate", "%", "daily"),
    "RRPONTSYAWARD": ("Overnight reverse repo award rate", "%", "daily"),
    "WRESBAL": ("Reserve balances at Federal Reserve Banks", "million USD", "weekly"),
    "CPIAUCSL": ("Consumer price index", "index", "monthly"),
    "CPILFESL": ("Core consumer price index", "index", "monthly"),
    "UNRATE": ("Unemployment rate", "%", "monthly"),
    "PAYEMS": ("Nonfarm payroll employment", "thousand jobs", "monthly"),
    "MORTGAGE30US": ("30-year fixed mortgage rate", "%", "weekly"),
    "DFII10": ("10-year real Treasury yield", "%", "daily"),
}
for maturity in ("1MO", "3MO", "1", "2", "5", "10", "30"):
    SERIES["DGS" + maturity] = (maturity + " Treasury constant maturity", "%", "daily")


def collect(output, as_of, input_dir=None):
    """Read official CSVs or a local CSV directory and atomically publish a snapshot."""
    start = as_of - timedelta(days=425)
    def read_series(key):
        if input_dir:
            content = (Path(input_dir) / (key + ".csv")).read_text(encoding="utf-8-sig")
        else:
            query = urlencode(dict(id=key, cosd=start, coed=as_of))
            request = Request("https://fred.stlouisfed.org/graph/fredgraph.csv?" + query,
                              headers={"User-Agent": "EconomicWatchfloor/2.0"})
            with urlopen(request, timeout=25) as response:
                content = response.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(content))
        if not reader.fieldnames or key not in reader.fieldnames:
            raise ValueError(f"{key}: missing series column")
        values = {}
        for row in reader:
            day = date.fromisoformat(row.get("observation_date") or row["DATE"])
            raw = row[key].strip()
            if start <= day <= as_of and raw not in ("", "."):
                value = float(raw)
                if not math.isfinite(value):
                    raise ValueError(f"{key}: invalid value on {day}")
                values[day.isoformat()] = value
        if not values:
            raise ValueError(f"{key}: no observations")
        name, unit, frequency = SERIES[key]
        return key, dict(name=name, unit=unit, frequency=frequency,
                         source=f"https://fred.stlouisfed.org/series/{key}",
                         observations=sorted(values.items()))
    with ThreadPoolExecutor(max_workers=4) as pool:
        series = dict(pool.map(read_series, SERIES))
    payload = dict(asOf=as_of.isoformat(), builtAt=datetime.now(timezone.utc).isoformat(), series=series)
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=output.parent, delete=False) as file:
        json.dump(payload, file, allow_nan=False, separators=(",", ":"))
    os.replace(file.name, output)
    return payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default="watchfloor.json")
    parser.add_argument("--as-of", type=date.fromisoformat, default=date.today())
    parser.add_argument("--input-dir", help="Use previously retrieved FRED CSVs")
    args = parser.parse_args()
    snapshot = collect(args.output, args.as_of, args.input_dir)
    print(f"Saved {len(snapshot['series'])} series to {args.output}")
