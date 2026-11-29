import json
import logging

from tests.conftest import ADMIN_USERNAME


def test_create_emits_audit_event(client, caplog):
    with caplog.at_level(logging.INFO, logger="driftless.audit"):
        resp = client.post("/api/regions", json={"code": "AUDR", "name": "Audit Region"})
    assert resp.status_code == 201
    region_id = resp.json()["id"]

    events = [json.loads(record.message) for record in caplog.records if record.name == "driftless.audit"]
    assert len(events) == 1
    event = events[0]
    assert event["action"] == "create"
    assert event["entity"] == "regions"
    assert event["entity_id"] == region_id
    assert event["actor"] == ADMIN_USERNAME
    assert event["before"] is None
    assert event["after"]["code"] == "AUDR"


def test_update_and_delete_emit_audit_events_with_before_and_after(client, caplog):
    region = client.post("/api/regions", json={"code": "AUDR2", "name": "Audit Region 2"}).json()
    caplog.clear()

    with caplog.at_level(logging.INFO, logger="driftless.audit"):
        client.put(f"/api/regions/{region['id']}", json={"name": "Renamed"})
        client.delete(f"/api/regions/{region['id']}")

    events = [json.loads(record.message) for record in caplog.records if record.name == "driftless.audit"]
    assert [e["action"] for e in events] == ["update", "delete"]

    update_event = events[0]
    assert update_event["before"]["name"] == "Audit Region 2"
    assert update_event["after"]["name"] == "Renamed"

    delete_event = events[1]
    assert delete_event["before"]["name"] == "Renamed"
    assert delete_event["after"] is None


def test_config_value_write_emits_audit_event(client, caplog):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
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

    with caplog.at_level(logging.INFO, logger="driftless.audit"):
        resp = client.post("/api/values", json={"setting_id": setting["id"], "value": False})
    assert resp.status_code == 201

    events = [json.loads(record.message) for record in caplog.records if record.name == "driftless.audit"]
    config_value_events = [e for e in events if e["entity"] == "config-values"]
    assert len(config_value_events) == 1
    assert config_value_events[0]["after"]["value"] is False
