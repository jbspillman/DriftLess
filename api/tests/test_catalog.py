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
    resp = client.post("/api/regions/999/sites", json={"code": "RDU", "name": "Raleigh", "site_number": "00001"})
    assert resp.status_code == 404


def test_site_nested_under_region(client):
    region = client.post("/api/regions", json={"code": "EMEA", "name": "Europe"}).json()
    resp = client.post(f"/api/regions/{region['id']}/sites", json={"code": "LON", "name": "London", "site_number": "00001"})
    assert resp.status_code == 201
    site = resp.json()
    assert site["region_id"] == region["id"]

    resp = client.get(f"/api/regions/{region['id']}/sites")
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_site_number_unique_across_regions(client):
    region_a = client.post("/api/regions", json={"code": "EMEA", "name": "Europe"}).json()
    region_b = client.post("/api/regions", json={"code": "APAC", "name": "Asia Pacific"}).json()
    resp = client.post(f"/api/regions/{region_a['id']}/sites", json={"code": "LON", "name": "London", "site_number": "00070"})
    assert resp.status_code == 201

    # Same site_number under a different region must be rejected, even
    # though site_number is otherwise unrelated to code's per-region scope.
    resp = client.post(f"/api/regions/{region_b['id']}/sites", json={"code": "SYD", "name": "Sydney", "site_number": "00070"})
    assert resp.status_code == 409


def test_site_code_unique_per_region_not_globally(client):
    region_a = client.post("/api/regions", json={"code": "EMEA", "name": "Europe"}).json()
    region_b = client.post("/api/regions", json={"code": "APAC", "name": "Asia Pacific"}).json()
    resp = client.post(f"/api/regions/{region_a['id']}/sites", json={"code": "HQ", "name": "London", "site_number": "00070"})
    assert resp.status_code == 201

    # Same code under a different region is fine - code is only unique
    # within a region.
    resp = client.post(f"/api/regions/{region_b['id']}/sites", json={"code": "HQ", "name": "Sydney", "site_number": "00071"})
    assert resp.status_code == 201


def test_usecase_applicable_regions_empty_means_all(client):
    region_a = client.post("/api/regions", json={"code": "NAMR", "name": "North America"}).json()
    region_b = client.post("/api/regions", json={"code": "EMEA", "name": "Europe"}).json()
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    usecase = client.post("/api/usecases", json={"product_id": product["id"], "code": "UserFile", "name": "End User Services"}).json()
    assert usecase["applicable_region_ids"] == []
    assert sorted(usecase["effective_applicable_region_ids"]) == sorted([region_a["id"], region_b["id"]])


def test_usecase_applicable_regions_explicit_list_restricts(client):
    region_a = client.post("/api/regions", json={"code": "NAMR", "name": "North America"}).json()
    client.post("/api/regions", json={"code": "EMEA", "name": "Europe"})
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    resp = client.post(
        "/api/usecases",
        json={"product_id": product["id"], "code": "Vault", "name": "Archive Services", "applicable_region_ids": [region_a["id"]]},
    )
    assert resp.status_code == 201
    usecase = resp.json()
    assert usecase["applicable_region_ids"] == [region_a["id"]]
    assert usecase["effective_applicable_region_ids"] == [region_a["id"]]


def test_usecase_applicable_region_ids_unknown_region_404s(client):
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    resp = client.post(
        "/api/usecases", json={"product_id": product["id"], "code": "Vault", "name": "Archive Services", "applicable_region_ids": [999]}
    )
    assert resp.status_code == 404


def test_usecase_requires_existing_product(client):
    resp = client.post("/api/usecases", json={"product_id": 999, "code": "Vault", "name": "Archive Services"})
    assert resp.status_code == 404


def test_usecase_code_unique_per_product_not_globally(client):
    product_a = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    product_b = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    resp = client.post("/api/usecases", json={"product_id": product_a["id"], "code": "Vault", "name": "Archive Services"})
    assert resp.status_code == 201

    # Same code under a different product is fine.
    resp = client.post("/api/usecases", json={"product_id": product_b["id"], "code": "Vault", "name": "Archive Services"})
    assert resp.status_code == 201

    # Same code under the SAME product again is rejected.
    resp = client.post("/api/usecases", json={"product_id": product_a["id"], "code": "Vault", "name": "Archive Services 2"})
    assert resp.status_code == 409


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
