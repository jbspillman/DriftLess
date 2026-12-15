"""Dev-only one-shot importer: converts describe_endpoints.py's output into
the same [{method, path, summary}] shape ConfigSetting/ProductVersion
already uses for parsed OpenAPI specs (see
app/routers/product_versions.py::_parse_spec_endpoints), and writes it
directly into a ProductVersion.spec_endpoints column via sqlite3.

This is NOT part of the DriftLess application - same scope boundary as the
other scripts/ tools. It runs once, offline, against output already
collected by describe_endpoints.py; the app itself never connects to
anything here, same precedent as the original Swagger YAML load (direct
sqlite3 writes, since the files are too large to post through the API
comfortably).

Usage:
    python scripts/import_onefs_spec_endpoints.py docs/onefs910_describe.json 5
    python scripts/import_onefs_spec_endpoints.py docs/onefs914_describe.json 6
"""

import argparse
import json
import re
import sqlite3
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DB_PATH = REPO_ROOT / "driftless.db"

_METHOD_ARGS = re.compile(r"^(GET|POST|PUT|PATCH|DELETE)_args$")


def build_spec_endpoints(describe: dict) -> list[dict]:
    endpoints: list[dict] = []
    for path, entry in describe.items():
        body = entry.get("body")
        if not isinstance(body, dict):
            continue
        for key, value in body.items():
            match = _METHOD_ARGS.match(key)
            if not match or not isinstance(value, dict):
                continue
            endpoints.append(
                {
                    "method": match.group(1),
                    "path": path,
                    "summary": value.get("description"),
                }
            )
    endpoints.sort(key=lambda e: (e["path"], e["method"]))
    return endpoints


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("describe_json", help="Output file from describe_endpoints.py")
    parser.add_argument("product_version_id", type=int, help="ProductVersion.id to write spec_endpoints onto")
    args = parser.parse_args()

    describe = json.loads(Path(args.describe_json).read_text())
    endpoints = build_spec_endpoints(describe)
    if not endpoints:
        raise SystemExit("No endpoints with a recognizable method found - check the describe file.")

    con = sqlite3.connect(DB_PATH)
    cur = con.cursor()
    row = cur.execute(
        "SELECT product_id, version FROM product_versions WHERE id = ?", (args.product_version_id,)
    ).fetchone()
    if row is None:
        raise SystemExit(f"No product_versions row with id={args.product_version_id}")
    product_id, version = row

    cur.execute(
        "UPDATE product_versions SET spec_endpoints = ? WHERE id = ?",
        (json.dumps(endpoints), args.product_version_id),
    )
    con.commit()
    print(f"Wrote {len(endpoints)} endpoint entries onto product_versions.id={args.product_version_id} (product_id={product_id}, version={version})")


if __name__ == "__main__":
    main()
