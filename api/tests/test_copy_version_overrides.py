def _setup(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    v1 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1", "spec_content": "openapi: 3.0.0"}).json()
    v2 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.15.1", "spec_content": "openapi: 3.0.0"}).json()
    setting = client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "namespace.nfs.service.enabled",
            "display_name": "NFS Service Admin State",
            "data_type": "bool",
            "resource_level": "namespace",
        },
    ).json()
    return {"product": product, "v1": v1, "v2": v2, "setting": setting}


def test_rejects_same_source_and_target(client):
    ctx = _setup(client)
    resp = client.post(
        f"/api/product-versions/{ctx['v1']['id']}/copy-overrides-to", json={"target_version_id": ctx["v1"]["id"]}
    )
    assert resp.status_code == 400


def test_rejects_different_product(client):
    ctx = _setup(client)
    other_product = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    other_version = client.post(f"/api/products/{other_product['id']}/versions", json={"version": "9.5.0.0", "spec_content": "openapi: 3.0.0"}).json()

    resp = client.post(
        f"/api/product-versions/{ctx['v1']['id']}/copy-overrides-to", json={"target_version_id": other_version["id"]}
    )
    assert resp.status_code == 400


def test_only_copies_version_specific_overrides_not_global_defaults(client):
    ctx = _setup(client)
    # Global default (no product_version_id) - should NOT be copied, it already
    # applies to v2 via the normal layered/wildcard resolution.
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False})
    # Version-specific override on v1 - should be copied to v2.
    client.post(
        "/api/values",
        json={"setting_id": ctx["setting"]["id"], "product_version_id": ctx["v1"]["id"], "value": True},
    )

    resp = client.post(
        f"/api/product-versions/{ctx['v1']['id']}/copy-overrides-to", json={"target_version_id": ctx["v2"]["id"]}
    )
    assert resp.status_code == 200
    assert resp.json() == {"copied": 1, "skipped": 0}

    v2_values = client.get("/api/values", params={"setting_id": ctx["setting"]["id"]}).json()
    v2_specific = [v for v in v2_values if v["product_version_id"] == ctx["v2"]["id"]]
    assert len(v2_specific) == 1
    assert v2_specific[0]["value"] is True


def test_copy_skips_exact_duplicate_already_on_target(client):
    ctx = _setup(client)
    client.post(
        "/api/values",
        json={"setting_id": ctx["setting"]["id"], "product_version_id": ctx["v1"]["id"], "value": True},
    )
    # Pre-existing identical-scope override already on v2.
    client.post(
        "/api/values",
        json={"setting_id": ctx["setting"]["id"], "product_version_id": ctx["v2"]["id"], "value": True},
    )

    resp = client.post(
        f"/api/product-versions/{ctx['v1']['id']}/copy-overrides-to", json={"target_version_id": ctx["v2"]["id"]}
    )
    assert resp.status_code == 200
    assert resp.json() == {"copied": 0, "skipped": 1}


def test_copy_preserves_other_scope_dimensions(client):
    ctx = _setup(client)
    usecase = client.post("/api/usecases", json={"product_id": ctx["product"]["id"], "code": "AppLite", "name": "App Lite"}).json()
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "product_version_id": ctx["v1"]["id"],
            "usecase_id": usecase["id"],
            "namespace_type": "data",
            "value": True,
            "notes": "carried forward",
        },
    )

    resp = client.post(
        f"/api/product-versions/{ctx['v1']['id']}/copy-overrides-to", json={"target_version_id": ctx["v2"]["id"]}
    )
    assert resp.json() == {"copied": 1, "skipped": 0}

    v2_values = client.get("/api/values", params={"setting_id": ctx["setting"]["id"]}).json()
    copied = next(v for v in v2_values if v["product_version_id"] == ctx["v2"]["id"])
    assert copied["usecase_id"] == usecase["id"]
    assert copied["namespace_type"] == "data"
    assert copied["notes"] == "carried forward"
