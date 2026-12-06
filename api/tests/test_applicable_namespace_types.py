def _setup(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    return {"product": product}


def test_unset_defaults_to_both_namespace_types(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "namespace.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "namespace",
        },
    ).json()
    assert setting["applicable_namespace_types"] == []
    assert set(setting["effective_applicable_namespace_types"]) == {"admin", "data"}


def test_explicit_namespace_types_on_create(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "namespace.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "namespace",
            "applicable_namespace_types": ["data"],
        },
    ).json()
    assert setting["applicable_namespace_types"] == ["data"]
    assert setting["effective_applicable_namespace_types"] == ["data"]


def test_update_namespace_types(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "namespace.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "namespace",
        },
    ).json()

    resp = client.put(f"/api/settings/{setting['id']}", json={"applicable_namespace_types": ["admin"]})
    assert resp.status_code == 200
    assert resp.json()["applicable_namespace_types"] == ["admin"]

    # clearing back to [] should revert to the both-types default
    resp = client.put(f"/api/settings/{setting['id']}", json={"applicable_namespace_types": []})
    assert resp.status_code == 200
    assert set(resp.json()["effective_applicable_namespace_types"]) == {"admin", "data"}


def test_resolve_applicable_flag_reflects_namespace_type_restriction(client):
    ctx = _setup(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": ctx["product"]["id"],
            "key": "namespace.test.setting",
            "display_name": "Test",
            "data_type": "bool",
            "resource_level": "namespace",
            "applicable_namespace_types": ["data"],
        },
    ).json()

    resp = client.get("/api/resolve", params={"setting_id": setting["id"], "namespace_type": "data"})
    assert resp.json()["applicable"] is True

    resp = client.get("/api/resolve", params={"setting_id": setting["id"], "namespace_type": "admin"})
    assert resp.json()["applicable"] is False

    # no namespace_type targeted - can't judge, defaults to applicable
    resp = client.get("/api/resolve", params={"setting_id": setting["id"]})
    assert resp.json()["applicable"] is True
