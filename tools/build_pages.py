"""Assemble the portal from its verified inventory of public files."""
from pathlib import Path
import shutil
root = Path(__file__).resolve().parents[1]
out = root / "_site"
inventory = root / "pages-public-files.txt"
if not inventory.exists():
    raise SystemExit("The existing portal's public file inventory must be set during integration.")
files = [line.strip() for line in inventory.read_text().splitlines() if line.strip()]
if "index.html" not in files:
    raise ValueError("The portal homepage is missing from the public file inventory.")
for name in files:
    src = (root / name).resolve()
    if not src.is_relative_to(root) or not src.is_file():
        raise ValueError(f"Invalid public file: {name}")
    dest = out / src.relative_to(root)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
shutil.copytree(root / "watchfloor", out / "watchfloor", dirs_exist_ok=True)

from housing_data import publish
publish(out)
