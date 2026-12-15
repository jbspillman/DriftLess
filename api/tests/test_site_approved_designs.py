def _setup_site_usecase_version(client):
    region = client.post("/api/regions", json={"code": "NAMR", "name": "North America"}).json()
    site = client.post(
        f"/api/regions/{region['id']}/sites", json={"code": "RDU", "name": "Raleigh", "site_number": "00001"}
    ).json()
    product = client.post("/api/products", json={"code": "ONEFS", "name": "Dell OneFS"}).json()
    usecase = client.post("/api/usecases", json={"product_id": product["id"], "code": "Vault", "name": "Archive Services"}).json()
    version = client.post(
        f"/api/products/{product['id']}/versions", json={"version": "9.10.0.0", "spec_content": "n/a"}
    ).json()
    return site, usecase, version, product


def test_no_approved_designs_by_default(client):
    site, usecase, _version, _product = _setup_site_usecase_version(client)
    resp = client.get(f"/api/sites/{site['id']}/approved-designs")
    assert resp.status_code == 200
    assert resp.json() == []


def test_create_and_list_approved_design(client):
    site, usecase, version, product = _setup_site_usecase_version(client)
    resp = client.post(
        f"/api/sites/{site['id']}/approved-designs",
        json={"usecase_id": usecase["id"], "product_version_id": version["id"], "notes": "small site, archive only"},
    )
    assert resp.status_code == 201
    design = resp.json()
    assert design["site_id"] == site["id"]
    assert design["usecase_id"] == usecase["id"]
    assert design["product_version_id"] == version["id"]

    resp = client.get(f"/api/sites/{site['id']}/approved-designs")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    # A different usecase at the same site still has nothing approved -
    # deny-by-default per (site, usecase), not per site alone.
    other_usecase = client.post(
        "/api/usecases", json={"product_id": product["id"], "code": "UserFile", "name": "End User Services"}
    ).json()
    resp = client.get(f"/api/sites/{site['id']}/approved-designs", params={"usecase_id": other_usecase["id"]})
    assert resp.status_code == 200
    assert resp.json() == []


def test_duplicate_approved_design_rejected(client):
    site, usecase, version, _product = _setup_site_usecase_version(client)
    payload = {"usecase_id": usecase["id"], "product_version_id": version["id"]}
    assert client.post(f"/api/sites/{site['id']}/approved-designs", json=payload).status_code == 201
    resp = client.post(f"/api/sites/{site['id']}/approved-designs", json=payload)
    assert resp.status_code == 409


def test_delete_approved_design(client):
    site, usecase, version, _product = _setup_site_usecase_version(client)
    design = client.post(
        f"/api/sites/{site['id']}/approved-designs",
        json={"usecase_id": usecase["id"], "product_version_id": version["id"]},
    ).json()
    resp = client.delete(f"/api/site-approved-designs/{design['id']}")
    assert resp.status_code == 204
    assert client.get(f"/api/sites/{site['id']}/approved-designs").json() == []


def test_approved_design_rejects_mismatched_product(client):
    site, usecase, _version, _product = _setup_site_usecase_version(client)
    other_product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    other_version = client.post(
        f"/api/products/{other_product['id']}/versions", json={"version": "9.10.1", "spec_content": "n/a"}
    ).json()
    resp = client.post(
        f"/api/sites/{site['id']}/approved-designs",
        json={"usecase_id": usecase["id"], "product_version_id": other_version["id"]},
    )
    assert resp.status_code == 400


def test_approved_design_requires_existing_site_usecase_version(client):
    site, usecase, version, _product = _setup_site_usecase_version(client)
    resp = client.post(
        f"/api/sites/999/approved-designs", json={"usecase_id": usecase["id"], "product_version_id": version["id"]}
    )
    assert resp.status_code == 404

    resp = client.post(f"/api/sites/{site['id']}/approved-designs", json={"usecase_id": 999, "product_version_id": version["id"]})
    assert resp.status_code == 404

    resp = client.post(f"/api/sites/{site['id']}/approved-designs", json={"usecase_id": usecase["id"], "product_version_id": 999})
    assert resp.status_code == 404


def test_create_and_list_approved_design_from_usecase_side(client):
    site, usecase, version, _product = _setup_site_usecase_version(client)
    resp = client.post(
        f"/api/usecases/{usecase['id']}/approved-designs",
        json={"site_id": site["id"], "product_version_id": version["id"], "notes": "from the pattern side"},
    )
    assert resp.status_code == 201
    design = resp.json()
    assert design["site_id"] == site["id"]
    assert design["usecase_id"] == usecase["id"]

    # Same underlying data, visible from both the site's view and the
    # usecase's view.
    assert len(client.get(f"/api/sites/{site['id']}/approved-designs").json()) == 1
    assert len(client.get(f"/api/usecases/{usecase['id']}/approved-designs").json()) == 1


def test_usecase_side_list_spans_multiple_sites(client):
    site, usecase, version, product = _setup_site_usecase_version(client)
    region2 = client.post("/api/regions", json={"code": "EMEA", "name": "Europe"}).json()
    site2 = client.post(
        f"/api/regions/{region2['id']}/sites", json={"code": "DUB", "name": "Dublin", "site_number": "00002"}
    ).json()
    client.post(f"/api/usecases/{usecase['id']}/approved-designs", json={"site_id": site["id"], "product_version_id": version["id"]})
    client.post(f"/api/usecases/{usecase['id']}/approved-designs", json={"site_id": site2["id"], "product_version_id": version["id"]})
    resp = client.get(f"/api/usecases/{usecase['id']}/approved-designs")
    assert resp.status_code == 200
    assert {d["site_id"] for d in resp.json()} == {site["id"], site2["id"]}
