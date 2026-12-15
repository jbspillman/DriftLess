from tests.conftest import ADMIN_USERNAME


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
    resp = client.post("/api/values", json={"setting_id": 999, "value": False})
    assert resp.status_code == 404


def test_create_requires_existing_dimension(client):
    setting = _make_setting(client)
    resp = client.post("/api/values", json={"setting_id": setting["id"], "region_id": 999, "value": False})
    assert resp.status_code == 404


def test_crud_lifecycle(client):
    setting = _make_setting(client)
    resp = client.post(
        "/api/values",
        json={"setting_id": setting["id"], "value": False, "notes": "global default"},
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["value"] is False
    assert created["created_by"] == ADMIN_USERNAME

    resp = client.get("/api/values", params={"setting_id": setting["id"]})
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.put(f"/api/values/{created['id']}", json={"value": True})
    assert resp.status_code == 200
    assert resp.json()["value"] is True
    assert resp.json()["updated_by"] == ADMIN_USERNAME

    resp = client.delete(f"/api/values/{created['id']}")
    assert resp.status_code == 204
    assert client.get("/api/values", params={"setting_id": setting["id"]}).json() == []


def test_global_default_scope_cannot_be_changed_via_edit(client):
    setting = _make_setting(client)
    usecase = client.post("/api/usecases", json={"product_id": setting["product_id"], "code": "UF", "name": "UserFile"}).json()
    default = client.post("/api/values", json={"setting_id": setting["id"], "value": False}).json()

    # Changing the value/notes on the global default is still fine.
    resp = client.put(f"/api/values/{default['id']}", json={"value": True})
    assert resp.status_code == 200

    # But setting any scope dimension on it is rejected - that would silently
    # repurpose the one all-null row instead of creating a new override.
    resp = client.put(f"/api/values/{default['id']}", json={"usecase_id": usecase["id"]})
    assert resp.status_code == 400


def test_non_default_scope_can_still_be_edited(client):
    setting = _make_setting(client)
    usecase_a = client.post("/api/usecases", json={"product_id": setting["product_id"], "code": "UF", "name": "UserFile"}).json()
    usecase_b = client.post("/api/usecases", json={"product_id": setting["product_id"], "code": "VT", "name": "Vault"}).json()
    override = client.post(
        "/api/values", json={"setting_id": setting["id"], "usecase_id": usecase_a["id"], "value": True}
    ).json()

    # A row that already has a scope dimension set isn't a global default -
    # changing which scope it applies to is a normal edit, not blocked.
    resp = client.put(f"/api/values/{override['id']}", json={"usecase_id": usecase_b["id"]})
    assert resp.status_code == 200
    assert resp.json()["usecase_id"] == usecase_b["id"]


def test_lock_blocks_update_and_delete_until_unlocked(client):
    setting = _make_setting(client)
    created = client.post("/api/values", json={"setting_id": setting["id"], "value": False}).json()
    assert created["is_locked"] is False

    resp = client.post(f"/api/values/{created['id']}/lock")
    assert resp.status_code == 200
    locked = resp.json()
    assert locked["is_locked"] is True
    assert locked["locked_by"] == ADMIN_USERNAME
    assert locked["locked_at"] is not None

    resp = client.put(f"/api/values/{created['id']}", json={"value": True})
    assert resp.status_code == 409

    resp = client.delete(f"/api/values/{created['id']}")
    assert resp.status_code == 409

    # locking an already-locked value is also rejected
    resp = client.post(f"/api/values/{created['id']}/lock")
    assert resp.status_code == 409

    resp = client.post(f"/api/values/{created['id']}/unlock")
    assert resp.status_code == 200
    unlocked = resp.json()
    assert unlocked["is_locked"] is False
    assert unlocked["locked_by"] is None
    assert unlocked["locked_at"] is None

    # unlocking an already-unlocked value is rejected
    resp = client.post(f"/api/values/{created['id']}/unlock")
    assert resp.status_code == 409

    resp = client.put(f"/api/values/{created['id']}", json={"value": True})
    assert resp.status_code == 200
    assert resp.json()["value"] is True

    resp = client.delete(f"/api/values/{created['id']}")
    assert resp.status_code == 204


def test_change_request_ref_roundtrips(client):
    setting = _make_setting(client)
    created = client.post(
        "/api/values",
        json={"setting_id": setting["id"], "value": False, "change_request_ref": "CHG-5678"},
    ).json()
    assert created["change_request_ref"] == "CHG-5678"


def test_history_accumulates_and_caps_at_five_and_survives_lock_cycle(client):
    setting = _make_setting(client)
    created = client.post("/api/values", json={"setting_id": setting["id"], "value": False, "notes": "v0"}).json()

    resp = client.get(f"/api/values/{created['id']}/history")
    assert resp.status_code == 200
    assert resp.json() == []  # nothing prior yet - create doesn't write history

    for i in range(1, 8):
        client.put(f"/api/values/{created['id']}", json={"value": i % 2 == 0, "notes": f"v{i}"})

    resp = client.get(f"/api/values/{created['id']}/history")
    assert resp.status_code == 200
    history = resp.json()
    assert len(history) == 5  # capped at MAX_HISTORY_ROWS even though 7 updates happened
    # newest-first; the most recent snapshot is of the state right before the last update (v6)
    assert history[0]["notes"] == "v6"
    assert all(h["by"] for h in history)

    client.post(f"/api/values/{created['id']}/lock")
    client.post(f"/api/values/{created['id']}/unlock")
    client.put(f"/api/values/{created['id']}", json={"value": True, "notes": "v8"})

    resp = client.get(f"/api/values/{created['id']}/history")
    history = resp.json()
    assert len(history) == 5
    assert history[0]["notes"] == "v7"
