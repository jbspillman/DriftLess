from types import SimpleNamespace

from app.core.versioning import latest_version


def _v(version: str):
    return SimpleNamespace(version=version)


def test_latest_version_numeric_not_lexicographic():
    # Plain string sort would get this wrong: "9.9" > "9.10" lexicographically.
    versions = [_v("9.9"), _v("9.10")]
    assert latest_version(versions).version == "9.10"


def test_latest_version_ontap_examples():
    versions = [_v("9.10.1"), _v("9.16.1")]
    assert latest_version(versions).version == "9.16.1"


def test_latest_version_handles_different_lengths():
    versions = [_v("9.10"), _v("9.10.1")]
    assert latest_version(versions).version == "9.10.1"


def test_latest_version_empty_list():
    assert latest_version([]) is None
