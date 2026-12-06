"""Dev-only tool for querying Engineering's own lab/UAT simulators directly
(ONTAP REST API / OneFS Platform API) so we can verify real field names and
paths before encoding them into DriftLess settings - e.g. hitting an
endpoint with ?describe&json on OneFS, or a real GET on ONTAP, instead of
guessing.

This is NOT part of the DriftLess application and is never imported by it -
the app itself must never connect to a live cluster (see docs/architecture.md
and the project's standing scope boundary). Only ever point this at
Engineering's own sandboxes, never production.

Connection details come from docs/.env (gitignored), a sequence of Python
dict literals like:

    {
        "vendor": "netapp",
        "cluster": "ontap-910",
        "management_url": "https://ontap-910-mgmt.beastmode.local.net",
        "username": "admin",
        "password": "...",
    },

Usage:
    python scripts/sim_probe.py --list
    python scripts/sim_probe.py ontap-910 "/protocols/nfs/services?svm.name=ontap-910p&fields=enabled"
    python scripts/sim_probe.py onefs910 "/protocols/smb/settings/zone?describe&json"
    python scripts/sim_probe.py onefs910 "/protocols/nfs/settings/zone" --method PUT --body '{"service": true}'
"""

import argparse
import json
import sys

import requests
import urllib3

from _sims import find_sim, load_sims

# Lab simulators use self-signed certs - this is a dev-only tool against
# Engineering's own sandboxes, not a security control that matters here.
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# ONTAP is always :443/api (default HTTPS, no port in management_url); OneFS
# is always :8080/platform (port is part of management_url in docs/.env).
# The port itself isn't hardcoded here - it comes from each sim's
# management_url - this just documents the prefix convention per vendor.
_API_PREFIX_BY_VENDOR = {
    "netapp": "/api",
    "dell": "/platform",
}


def api_prefix(sim: dict) -> str:
    prefix = _API_PREFIX_BY_VENDOR.get(sim["vendor"])
    if prefix is None:
        raise SystemExit(f"Unknown vendor '{sim['vendor']}' for cluster '{sim['cluster']}' - add it to _API_PREFIX_BY_VENDOR.")
    return prefix


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cluster", nargs="?", help="Simulator name from docs/.env (e.g. ontap-910, onefs910)")
    parser.add_argument("path", nargs="?", help="Path+query after the vendor's API prefix")
    parser.add_argument("--method", default="GET", help="HTTP method (default: GET)")
    parser.add_argument("--body", help="JSON request body, for PATCH/POST/PUT")
    parser.add_argument("--list", action="store_true", help="List configured simulators and exit")
    args = parser.parse_args()

    sims = load_sims()

    if args.list or not args.cluster:
        for sim in sims:
            print(f"{sim['cluster']}: {sim['vendor']} {sim['version']} - {sim['management_url']}")
        return

    if not args.path:
        parser.error("path is required unless --list is given")

    sim = find_sim(sims, args.cluster)
    url = f"{sim['management_url']}{api_prefix(sim)}{args.path}"
    body = json.loads(args.body) if args.body else None

    print(f"-> {args.method} {url}", file=sys.stderr)
    resp = requests.request(
        args.method,
        url,
        auth=(sim["username"], sim["password"]),
        json=body,
        verify=False,
        timeout=30,
    )
    print(f"<- {resp.status_code}", file=sys.stderr)
    try:
        print(json.dumps(resp.json(), indent=2))
    except ValueError:
        print(resp.text)


if __name__ == "__main__":
    main()
