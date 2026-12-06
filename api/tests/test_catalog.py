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


def test_business_unit_crud(client):
    resp = client.post("/api/business-units", json={"code": "CARDSVC", "name": "Card Services"})
    assert resp.status_code == 201
    unit = resp.json()
    assert unit["code"] == "CARDSVC"

    resp = client.get("/api/business-units")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.put(f"/api/business-units/{unit['id']}", json={"name": "Card Services AMER"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Card Services AMER"

    resp = client.delete(f"/api/business-units/{unit['id']}")
    assert resp.status_code == 204
    assert client.get("/api/business-units").json() == []


def test_product_version_requires_spec_content(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    resp = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1"})
    assert resp.status_code == 422


def test_product_version_parses_spec_endpoints_from_openapi_yaml(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    spec = """
openapi: 3.0.0
paths:
  /api/security/banner:
    get:
      summary: Get the security banner
    patch:
      summary: Update the security banner
  /api/svm/svms:
    get:
      summary: List SVMs
"""
    resp = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1", "spec_content": spec})
    assert resp.status_code == 201
    version = resp.json()
    assert version["spec_content"] == spec
    endpoints = {(e["method"], e["path"]) for e in version["spec_endpoints"]}
    assert endpoints == {("GET", "/api/security/banner"), ("PATCH", "/api/security/banner"), ("GET", "/api/svm/svms")}


def test_product_version_malformed_spec_still_saves_with_null_endpoints(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    resp = client.post(
        f"/api/products/{product['id']}/versions",
        json={"version": "9.14.1", "spec_content": "not: valid: yaml: : :"},
    )
    assert resp.status_code == 201
    version = resp.json()
    assert version["spec_content"] == "not: valid: yaml: : :"
    assert version["spec_endpoints"] is None


def test_product_version_nested_under_product(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    resp = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1", "spec_content": "openapi: 3.0.0"})
    assert resp.status_code == 201
    version = resp.json()
    assert version["product_id"] == product["id"]

    resp = client.get(f"/api/products/{product['id']}/versions")
    assert resp.status_code == 200
    assert len(resp.json()) == 1
