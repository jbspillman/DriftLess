def test_region_crud(client):
    resp = client.post("/api/regions", json={"code": "NAMR", "name": "North America"})
    assert resp.status_code == 201
    region = resp.json()
    assert region["code"] == "NAMR"

    resp = client.get("/api/regions")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.put(f"/api/regions/{region['id']}", json={"name": "N. America"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "N. America"

    resp = client.delete(f"/api/regions/{region['id']}")
    assert resp.status_code == 204
    assert client.get("/api/regions").json() == []


def test_site_requires_existing_region(client):
    resp = client.post("/api/regions/999/sites", json={"code": "RDU", "name": "Raleigh"})
    assert resp.status_code == 404


def test_site_nested_under_region(client):
    region = client.post("/api/regions", json={"code": "EMEA", "name": "Europe"}).json()
    resp = client.post(f"/api/regions/{region['id']}/sites", json={"code": "LON", "name": "London"})
    assert resp.status_code == 201
    site = resp.json()
    assert site["region_id"] == region["id"]

    resp = client.get(f"/api/regions/{region['id']}/sites")
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_product_version_nested_under_product(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    resp = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1"})
    assert resp.status_code == 201
    version = resp.json()
    assert version["product_id"] == product["id"]

    resp = client.get(f"/api/products/{product['id']}/versions")
    assert resp.status_code == 200
    assert len(resp.json()) == 1
