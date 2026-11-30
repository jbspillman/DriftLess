def _setup(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    v910 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.10.1"}).json()
    v916 = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.16.1"}).json()
    return {"product": product, "v910": v910, "v916": v916}


def test_unset_defaults_to_latest_version(client):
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
    # 9.16.1 sorts after 9.10.1 numerically
    assert setting["effective_applicable_version_ids"] == [ctx["v916"]["id"]]


def test_latest_version_picked_correctly_with_newer_addition(client):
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
    newer = client.post(f"/api/products/{ctx['product']['id']}/versions", json={"version": "9.20.0"}).json()

    resp = client.get(f"/api/settings/{setting['id']}")
    assert resp.json()["effective_applicable_version_ids"] == [newer["id"]]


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
    other_version = client.post(f"/api/products/{other_product['id']}/versions", json={"version": "9.5.0.0"}).json()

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

    # clearing back to [] should revert to the latest-version default
    resp = client.put(f"/api/settings/{setting['id']}", json={"applicable_version_ids": []})
    assert resp.status_code == 200
    assert resp.json()["applicable_version_ids"] == []
    assert resp.json()["effective_applicable_version_ids"] == [ctx["v916"]["id"]]


def test_works_the_same_for_onefs(client):
    product = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    client.post(f"/api/products/{product['id']}/versions", json={"version": "9.5.0.0"})
    newer = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.8.0.0"}).json()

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
    assert setting["effective_applicable_version_ids"] == [newer["id"]]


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


def test_resolve_bulk_includes_applicable_flag(client):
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
    assert resp.json()[0]["applicable"] is False  # defaults to latest (9.16.1), target is 9.10.1

    resp = client.get(
        "/api/resolve/bulk", params={"product_id": ctx["product"]["id"], "product_version_id": ctx["v916"]["id"]}
    )
    assert resp.json()[0]["applicable"] is True
