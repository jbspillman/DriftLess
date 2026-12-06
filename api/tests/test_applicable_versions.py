def _setup(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    v910 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.10.1", "spec_content": "openapi: 3.0.0"}).json()
    v916 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.16.1", "spec_content": "openapi: 3.0.0"}).json()
    return {"product": product, "v910": v910, "v916": v916}


def test_dynamic_value_and_vendor_rfe_fields_default_and_roundtrip(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.cli.only.setting",
            "display_name": "CLI Only Test",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()
    assert setting["is_dynamic_value"] is False
    assert setting["vendor_rfe_reference"] is None
    assert setting["vendor_rfe_expected_date"] is None

    resp = client.put(
        f"/api/settings/{setting['id']}",
        json={
            "is_dynamic_value": True,
            "vendor_rfe_reference": "RFE-1234",
            "vendor_rfe_expected_date": "2027-03-01",
        },
    )
    assert resp.status_code == 200
    updated = resp.json()
    assert updated["is_dynamic_value"] is True
    assert updated["vendor_rfe_reference"] == "RFE-1234"
    assert updated["vendor_rfe_expected_date"] == "2027-03-01"


def test_duplicate_setting_copies_fields_with_new_key(client):
    ctx = _setup(client)
    source = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.original.setting",
            "display_name": "Original",
            "description": "Original description",
            "data_type": "bool",
            "resource_level": "cluster",
            "cli_get_template": "security login banner show",
            "external_control_policy_id": "CTRL-1",
            "is_dynamic_value": True,
            "applicable_version_ids": [ctx["v910"]["id"]],
        },
    ).json()

    resp = client.post(f"/api/settings/{source['id']}/duplicate", json={"new_key": "cluster.copied.setting"})
    assert resp.status_code == 201
    copy = resp.json()
    assert copy["id"] != source["id"]
    assert copy["key"] == "cluster.copied.setting"
    assert copy["display_name"] == "Original"
    assert copy["description"] == "Original description"
    assert copy["cli_get_template"] == "security login banner show"
    assert copy["external_control_policy_id"] == "CTRL-1"
    assert copy["is_dynamic_value"] is True
    assert copy["applicable_version_ids"] == [ctx["v910"]["id"]]

    # editing the copy afterward doesn't affect the source
    client.put(f"/api/settings/{copy['id']}", json={"display_name": "Copied and tweaked"})
    source_after = client.get(f"/api/settings/{source['id']}").json()
    assert source_after["display_name"] == "Original"


def test_duplicate_setting_rejects_existing_key(client):
    ctx = _setup(client)
    source = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.a.setting",
            "display_name": "A",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()
    client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.b.setting",
            "display_name": "B",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    )

    resp = client.post(f"/api/settings/{source['id']}/duplicate", json={"new_key": "cluster.b.setting"})
    assert resp.status_code == 409


def test_unset_defaults_to_all_versions(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()
    assert setting["applicable_version_ids"] == []
    assert set(setting["effective_applicable_version_ids"]) == {ctx["v910"]["id"], ctx["v916"]["id"]}


def test_all_versions_default_picks_up_newly_added_version(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()
    newer = client.post(f"/api/products/{ctx['product']['id']}/versions", json={"version": "9.20.0", "spec_content": "openapi: 3.0.0"}).json()

    resp = client.get(f"/api/settings/{setting['id']}")
    assert set(resp.json()["effective_applicable_version_ids"]) == {ctx["v910"]["id"], ctx["v916"]["id"], newer["id"]}


def test_explicit_applicable_versions_on_create(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
            "applicable_version_ids": [ctx["v910"]["id"]],
        },
    ).json()
    assert setting["applicable_version_ids"] == [ctx["v910"]["id"]]
    assert setting["effective_applicable_version_ids"] == [ctx["v910"]["id"]]


def test_create_rejects_version_from_different_product(client):
    ctx = _setup(client)
    other_product = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    other_version = client.post(f"/api/products/{other_product['id']}/versions", json={"version": "9.5.0.0", "spec_content": "openapi: 3.0.0"}).json()

    resp = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
            "applicable_version_ids": [other_version["id"]],
        },
    )
    assert resp.status_code == 400


def test_update_applicable_versions(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()

    resp = client.put(f"/api/settings/{setting['id']}", json={"applicable_version_ids": [ctx["v910"]["id"]]})
    assert resp.status_code == 200
    assert resp.json()["applicable_version_ids"] == [ctx["v910"]["id"]]

    # clearing back to [] should revert to the all-versions default
    resp = client.put(f"/api/settings/{setting['id']}", json={"applicable_version_ids": []})
    assert resp.status_code == 200
    assert resp.json()["applicable_version_ids"] == []
    assert set(resp.json()["effective_applicable_version_ids"]) == {ctx["v910"]["id"], ctx["v916"]["id"]}


def test_works_the_same_for_onefs(client):
    product = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    v1 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.5.0.0", "spec_content": "openapi: 3.0.0"}).json()
    v2 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.8.0.0", "spec_content": "openapi: 3.0.0"}).json()

    setting = client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    ).json()
    assert set(setting["effective_applicable_version_ids"]) == {v1["id"], v2["id"]}


def test_resolve_applicable_flag_true_when_no_version_targeted(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
            "applicable_version_ids": [ctx["v910"]["id"]],
        },
    ).json()
    resp = client.get("/api/resolve", params={"setting_id": setting["id"]})
    assert resp.json()["applicable"] is True


def test_resolve_applicable_flag_reflects_version_match(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
            "applicable_version_ids": [ctx["v910"]["id"]],
        },
    ).json()

    resp = client.get(
        "/api/resolve", params={"setting_id": setting["id"], "product_version_id": ctx["v910"]["id"]}
    )
    assert resp.json()["applicable"] is True

    resp = client.get(
        "/api/resolve", params={"setting_id": setting["id"], "product_version_id": ctx["v916"]["id"]}
    )
    assert resp.json()["applicable"] is False


def test_resolve_bulk_applicable_true_for_any_version_when_unset(client):
    ctx = _setup(client)
    client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
        },
    )
    resp = client.get(
        "/api/resolve/bulk", params={"product_id": ctx["product"]["id"], "product_version_id": ctx["v910"]["id"]}
    )
    assert resp.json()[0]["applicable"] is True

    resp = client.get(
        "/api/resolve/bulk", params={"product_id": ctx["product"]["id"], "product_version_id": ctx["v916"]["id"]}
    )
    assert resp.json()[0]["applicable"] is True


def test_resolve_bulk_applicable_false_when_restricted_to_other_version(client):
    ctx = _setup(client)
    client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "cluster.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "cluster",
            "applicable_version_ids": [ctx["v910"]["id"]],
        },
    )
    resp = client.get(
        "/api/resolve/bulk", params={"product_id": ctx["product"]["id"], "product_version_id": ctx["v916"]["id"]}
    )
    assert resp.json()[0]["applicable"] is False
