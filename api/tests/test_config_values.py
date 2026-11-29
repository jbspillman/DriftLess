def _make_setting(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    return client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "namespace.nfs.service.enabled",
            "display_name": "NFS Service Admin State",
            "data_type": "bool",
            "resource_level": "namespace",
        },
    ).json()


def test_create_requires_existing_setting(client):
    resp = client.post("/api/values", json={"setting_id": 999, "value": False, "created_by": "tester"})
    assert resp.status_code == 404


def test_create_requires_existing_dimension(client):
    setting = _make_setting(client)
    resp = client.post(
        "/api/values",
        json={"setting_id": setting["id"], "region_id": 999, "value": False, "created_by": "tester"},
    )
    assert resp.status_code == 404


def test_crud_lifecycle(client):
    setting = _make_setting(client)
    resp = client.post(
        "/api/values",
        json={"setting_id": setting["id"], "value": False, "created_by": "tester", "notes": "global default"},
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["value"] is False
    assert created["created_by"] == "tester"

    resp = client.get("/api/values", params={"setting_id": setting["id"]})
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.put(f"/api/values/{created['id']}", json={"value": True, "updated_by": "tester2"})
    assert resp.status_code == 200
    assert resp.json()["value"] is True
    assert resp.json()["updated_by"] == "tester2"

    resp = client.delete(f"/api/values/{created['id']}")
    assert resp.status_code == 204
    assert client.get("/api/values", params={"setting_id": setting["id"]}).json() == []
