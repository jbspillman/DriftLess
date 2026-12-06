"""Scenario-driven tests validating the layering/resolution design as a
whole - not one dimension at a time (see test_resolution.py for that), but
the real-world patterns discussed while designing this: dimensions compose
(their weights add together), locking never changes what resolves, and a
global default is always the fallback regardless of which dimensions a
resolve target happens to supply."""


def _setup(client):
    region = client.post("/api/regions", json={"code": "CHINA", "name": "China"}).json()
    other_region = client.post("/api/regions", json={"code": "AMER", "name": "Americas"}).json()
    business_unit = client.post("/api/business-units", json={"code": "CARD", "name": "Card Services"}).json()
    product = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    setting = client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "test.layering.scenario.setting",
            "display_name": "Layering Scenario Test Setting",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()
    return {
        "region": region,
        "other_region": other_region,
        "business_unit": business_unit,
        "product": product,
        "setting": setting,
    }


def test_combined_dimensions_outweigh_either_alone(client):
    """Mirrors the 'Card Services in China' scenario from the design
    discussion - a value scoped to BOTH Region and Business Unit at once
    should win over a value scoped to only one of them, since combined
    weight is the sum of each dimension's weight (region=1, business_unit=7)."""
    ctx = _setup(client)
    setting_id = ctx["setting"]["id"]

    client.post("/api/values", json={"setting_id": setting_id, "value": "global-default"})
    client.post(
        "/api/values",
        json={"setting_id": setting_id, "region_id": ctx["region"]["id"], "value": "region-only"},
    )
    client.post(
        "/api/values",
        json={"setting_id": setting_id, "business_unit_id": ctx["business_unit"]["id"], "value": "business-unit-only"},
    )
    client.post(
        "/api/values",
        json={
            "setting_id": setting_id,
            "region_id": ctx["region"]["id"],
            "business_unit_id": ctx["business_unit"]["id"],
            "value": "both-combined",
        },
    )

    # Matches all four rows - the combined one has the highest score
    # (1 + 7 = 8) and should win over any single-dimension match.
    resp = client.get(
        "/api/resolve",
        params={"setting_id": setting_id, "region_id": ctx["region"]["id"], "business_unit_id": ctx["business_unit"]["id"]},
    )
    assert resp.json()["value"] == "both-combined"
    assert resp.json()["matched_scope"]["score"] == 8

    # Same region, but a DIFFERENT business unit - no longer matches the
    # business-unit-only or combined rows, falls back to region-only.
    other_bu = client.post("/api/business-units", json={"code": "OTHER", "name": "Other BU"}).json()
    resp = client.get(
        "/api/resolve",
        params={"setting_id": setting_id, "region_id": ctx["region"]["id"], "business_unit_id": other_bu["id"]},
    )
    assert resp.json()["value"] == "region-only"

    # Neither region nor business unit matches anything scoped - falls all
    # the way back to the global default.
    resp = client.get(
        "/api/resolve",
        params={"setting_id": setting_id, "region_id": ctx["other_region"]["id"], "business_unit_id": other_bu["id"]},
    )
    assert resp.json()["value"] == "global-default"


def test_locked_value_still_resolves_normally(client):
    """Locking is purely an edit/delete guard - it must never change what a
    resolve() call returns."""
    ctx = _setup(client)
    setting_id = ctx["setting"]["id"]
    created = client.post("/api/values", json={"setting_id": setting_id, "value": True}).json()

    resp = client.get("/api/resolve", params={"setting_id": setting_id})
    assert resp.json()["value"] is True

    client.post(f"/api/values/{created['id']}/lock")

    resp = client.get("/api/resolve", params={"setting_id": setting_id})
    assert resp.json()["value"] is True  # unchanged by locking

    # Sanity check this is really the lock we think it is.
    put_resp = client.put(f"/api/values/{created['id']}", json={"value": False})
    assert put_resp.status_code == 409


def test_namespace_type_restricted_setting_is_inapplicable_for_other_type(client):
    """A setting marked applicable only to 'data' namespaces should report
    applicable=False when targeted at an admin namespace - that's the signal
    to ignore it, independent of whatever value happens to be layered in."""
    ctx = _setup(client)
    data_only_setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "test.layering.data_only_setting",
            "display_name": "Data-Only Setting",
            "data_type": "bool",
            "resource_level": "namespace",
            "applicable_namespace_types": ["data"],
        },
    ).json()
    client.post("/api/values", json={"setting_id": data_only_setting["id"], "value": True})

    resp = client.get("/api/resolve", params={"setting_id": data_only_setting["id"], "namespace_type": "data"})
    assert resp.json()["applicable"] is True
    assert resp.json()["value"] is True

    resp = client.get("/api/resolve", params={"setting_id": data_only_setting["id"], "namespace_type": "admin"})
    assert resp.json()["applicable"] is False
    assert resp.json()["value"] is True  # still resolves - "applicable" is the ignore signal, not a value change


def test_global_default_available_as_fallback_across_every_dimension(client):
    """The pure global default (every scope dimension null) must always be
    the fallback no matter which combination of scope dimensions a resolve
    target supplies, as long as nothing more specific matches."""
    ctx = _setup(client)
    setting_id = ctx["setting"]["id"]
    client.post("/api/values", json={"setting_id": setting_id, "value": "global-default"})

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": setting_id,
            "region_id": ctx["other_region"]["id"],
            "business_unit_id": ctx["business_unit"]["id"],
        },
    )
    assert resp.json()["value"] == "global-default"
    assert resp.json()["matched_scope"]["score"] == 0
