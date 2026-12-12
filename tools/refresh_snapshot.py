"""Update the existing snapshot from downloaded FRED rows keyed by series and ISO date."""
import argparse
import json
import math
import os
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path


def merge(snapshot, observations, run_day):
    if set(observations) - set(snapshot["series"]):
        raise ValueError("Unexpected series ID")
    if run_day.isoformat() < snapshot["asOf"]:
        raise ValueError("Refusing to replace a newer edition")
    checked = 0
    for key, series in snapshot["series"].items():
        existing = dict(series["observations"])
        rows = observations.get(key, {})
        accepted = {}
        for day, value in rows.items():
            if date.fromisoformat(day) > run_day:
                continue
            if type(value) not in (int, float) or not math.isfinite(value):
                raise ValueError(f"Invalid observation for {key} on {day}")
            accepted[day] = value
        if not accepted or max(accepted) < max(existing):
            series["refreshStatus"] = "Prior reading retained"
            continue
        existing.update(accepted)
        series.update(observations=sorted(existing.items()), lastChecked=run_day.isoformat(),
                      refreshStatus="Checked")
        checked += 1
    if not checked:
        raise ValueError("No series verified. Prior snapshot retained.")
    snapshot.update(asOf=run_day.isoformat(), builtAt=datetime.now(timezone.utc).isoformat())
    return snapshot


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rows", type=Path)
    parser.add_argument("--snapshot", type=Path, default=Path("dist/watchfloor.json"))
    parser.add_argument("--as-of", type=date.fromisoformat, required=True)
    args = parser.parse_args()
    updated = merge(json.loads(args.snapshot.read_text()), json.loads(args.rows.read_text()), args.as_of)
    with tempfile.NamedTemporaryFile("w", dir=args.snapshot.parent, delete=False) as out:
        json.dump(updated, out, allow_nan=False, separators=(",", ":"))
    os.replace(out.name, args.snapshot)
