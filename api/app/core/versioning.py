import re


def _version_sort_key(version: str) -> tuple[int, ...]:
    """Numeric-group comparison so "9.16.1" sorts after "9.10.1" (plain
    string sort gets "9.9" wrong relative to "9.10")."""
    parts = re.findall(r"\d+", version)
    return tuple(int(p) for p in parts) if parts else (0,)


def latest_version(versions):
    """Returns the ProductVersion with the highest version string, or None if empty."""
    if not versions:
        return None
    return max(versions, key=lambda v: _version_sort_key(v.version))
