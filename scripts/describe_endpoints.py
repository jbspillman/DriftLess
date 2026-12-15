"""Dev-only tool: batch-runs `?describe&json` against every endpoint listed
in one of Dell's flat OneFS platform-api text files (docs/Dell_ONEFS_*_platform-api.txt),
against a real lab sim, and saves the real field schema for each.

This is NOT part of the DriftLess application and is never imported by it -
same scope boundary as sim_probe.py/sim_ssh_probe.py. Only ever point this at
Engineering's own sandboxes, never production.

Confirmed empirically before writing this (see session notes): dropping the
leading version-number segment works (`/antivirus/settings`, not
`/3/antivirus/settings`), and a literal placeholder segment like `<NAME>`
in the URL still resolves to the route's schema rather than 404ing - OneFS's
`?describe` documents the route template, not a specific instance.

Usage:
    python scripts/describe_endpoints.py onefs910 docs/Dell_ONEFS_9.10.1.0_platform-api.txt
    python scripts/describe_endpoints.py onefs910 docs/Dell_ONEFS_9.10.1.0_platform-api.txt --limit 10
    python scripts/describe_endpoints.py onefs914 docs/Dell_ONEFS_9.14.1.0_platform-api.txt --out docs/onefs914_describe.json

Safe to re-run: if --out already exists, endpoints already recorded there
are skipped (so an interrupted batch resumes instead of restarting).
"""

import argparse
import json
import re
import sys
import time
from pathlib import Path

import requests
import urllib3

from _sims import find_sim, load_sims

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

_ENDPOINT_LINE = re.compile(r"^/(\d+)(/\S*)$")


def parse_endpoints(spec_text: str) -> list[str]:
    """Every `/N/...` line, version segment stripped, deduped, sorted."""
    paths: set[str] = set()
    for line in spec_text.splitlines():
        line = line.strip()
        match = _ENDPOINT_LINE.match(line)
        if match:
            paths.add(match.group(2))
    return sorted(paths)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cluster", help="Simulator name from docs/.env (e.g. onefs910)")
    parser.add_argument("spec_file", help="Path to a Dell_ONEFS_*_platform-api.txt file")
    parser.add_argument("--out", help="Output JSON path (default: docs/<cluster>_describe.json)")
    parser.add_argument("--limit", type=int, help="Only process the first N endpoints (for a quick test run)")
    parser.add_argument("--delay", type=float, default=0.2, help="Seconds to sleep between requests (default 0.2)")
    args = parser.parse_args()

    sims = load_sims()
    sim = find_sim(sims, args.cluster)
    if sim["vendor"] != "dell":
        raise SystemExit(f"'{args.cluster}' is a {sim['vendor']} sim - this tool is OneFS-only (flat endpoint lists).")

    spec_path = Path(args.spec_file)
    endpoints = parse_endpoints(spec_path.read_text())
    if args.limit:
        endpoints = endpoints[: args.limit]

    out_path = Path(args.out) if args.out else Path("docs") / f"{args.cluster}_describe.json"
    results: dict[str, dict] = {}
    if out_path.exists():
        results = json.loads(out_path.read_text())
        print(f"Resuming - {len(results)} endpoint(s) already recorded in {out_path}")

    todo = [p for p in endpoints if p not in results]
    print(f"{len(endpoints)} endpoint(s) total, {len(todo)} to go")

    for i, path in enumerate(todo, 1):
        url = f"{sim['management_url']}/platform{path}?describe&json"
        try:
            resp = requests.get(url, auth=(sim["username"], sim["password"]), verify=False, timeout=30)
            try:
                body = resp.json()
            except ValueError:
                body = resp.text
            results[path] = {"status": resp.status_code, "body": body}
        except requests.RequestException as exc:
            results[path] = {"error": str(exc)}
        print(f"[{i}/{len(todo)}] {path} -> {results[path].get('status', 'ERROR')}", file=sys.stderr)
        out_path.write_text(json.dumps(results, indent=2))
        if args.delay:
            time.sleep(args.delay)

    ok = sum(1 for r in results.values() if r.get("status") == 200)
    print(f"Done. {ok}/{len(results)} returned 200. Saved to {out_path}")


if __name__ == "__main__":
    main()
