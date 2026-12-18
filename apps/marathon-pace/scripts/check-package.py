"""Inventory uploadable source bytes, NOT DevTools/server packaged size.

Pass --max-bytes N to also fail when the source inventory grows past N bytes.
Without the flag the script only prints the inventory, as documented in README.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--max-bytes", type=int, default=None,
                    help="exit non-zero when total source bytes exceed this value")
args = parser.parse_args()

root = Path(__file__).resolve().parents[1] / "miniprogram"
files = [
    {"path": str(p.relative_to(root)), "bytes": p.stat().st_size,
     "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}
    for p in sorted(root.rglob("*")) if p.is_file()
]
source_bytes = sum(f["bytes"] for f in files)
report = {"sourceRoot": "miniprogram", "sourceBytes": source_bytes,
          "packagedBytes": None, "maxBytes": args.max_bytes,
          "scope": "source inventory only; no compiled/server/device size evidence", "files": files}
print(json.dumps(report, indent=2))
if args.max_bytes is not None and source_bytes > args.max_bytes:
    print(f"sourceBytes {source_bytes} exceeds --max-bytes {args.max_bytes}", file=sys.stderr)
    sys.exit(1)
