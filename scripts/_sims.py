"""Shared loader for Engineering's lab/UAT simulator connection details, used
by sim_probe.py (REST) and sim_ssh_probe.py (CLI over SSH). Not part of the
DriftLess application - see the module docstring in either probe for the
scope boundary this respects."""

import ast
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = REPO_ROOT / "docs" / ".env"


def load_sims() -> list[dict]:
    if not ENV_FILE.exists():
        raise SystemExit(f"{ENV_FILE} not found - add your simulator entries there first.")
    raw = ENV_FILE.read_text()
    return ast.literal_eval(f"[{raw}]")


def find_sim(sims: list[dict], cluster: str) -> dict:
    for sim in sims:
        if sim["cluster"] == cluster:
            return sim
    known = ", ".join(sorted(s["cluster"] for s in sims))
    raise SystemExit(f"No simulator named '{cluster}' in {ENV_FILE}. Known: {known}")
