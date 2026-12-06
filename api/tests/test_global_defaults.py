def test_global_default_crud(client):
    resp = client.post(
        "/api/global-defaults",
        json={"code": "NTP_STD", "name": "Standard NTP Servers", "value": ["10.0.0.1", "10.0.0.2"]},
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["value"] == ["10.0.0.1", "10.0.0.2"]

    resp = client.get("/api/global-defaults")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.put(f"/api/global-defaults/{created['id']}", json={"value": ["10.0.0.3"]})
    assert resp.status_code == 200
    assert resp.json()["value"] == ["10.0.0.3"]

    resp = client.delete(f"/api/global-defaults/{created['id']}")
    assert resp.status_code == 204
    assert client.get("/api/global-defaults").json() == []


def test_global_default_not_linked_to_product(client):
    # No product_id anywhere on GlobalDefault - it's intentionally platform-independent.
    resp = client.post(
        "/api/global-defaults",
        json={"code": "DNS_STD", "name": "Standard DNS Servers", "value": ["1.1.1.1"]},
    )
    assert resp.status_code == 201
    assert "product_id" not in resp.json()
