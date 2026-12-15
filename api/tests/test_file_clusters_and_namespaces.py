def _setup_site_and_version(client):
    region = client.post("/api/regions", json={"code": "NAMR", "name": "North America"}).json()
    site = client.post(f"/api/regions/{region['id']}/sites", json={"code": "RDU", "name": "Raleigh", "site_number": "00001"}).json()
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    version = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1", "spec_content": "openapi: 3.0.0"}).json()
    env = client.post("/api/environments", json={"code": "PRD", "name": "Production"}).json()
    return site, version, env


def test_create_cluster_requires_existing_site(client):
    resp = client.post("/api/sites/999/clusters", json={"name": "cl01", "product_version_id": 1, "environment_id": 1})
    assert resp.status_code == 404


def test_create_cluster_validates_version_and_environment(client):
    site, _version, _env = _setup_site_and_version(client)
    resp = client.post(
        f"/api/sites/{site['id']}/clusters",
        json={"name": "cl01", "product_version_id": 999, "environment_id": 999},
    )
    assert resp.status_code == 404


def test_cluster_crud_lifecycle(client):
    site, version, env = _setup_site_and_version(client)
    resp = client.post(
        f"/api/sites/{site['id']}/clusters",
        json={"name": "cl01", "product_version_id": version["id"], "environment_id": env["id"]},
    )
    assert resp.status_code == 201
    cluster = resp.json()
    assert cluster["site_id"] == site["id"]

    resp = client.get(f"/api/sites/{site['id']}/clusters")
    assert len(resp.json()) == 1

    resp = client.put(f"/api/clusters/{cluster['id']}", json={"name": "cl01-renamed"})
    assert resp.json()["name"] == "cl01-renamed"

    resp = client.delete(f"/api/clusters/{cluster['id']}")
    assert resp.status_code == 204


def test_namespace_crud_with_type_and_usecase(client):
    site, version, env = _setup_site_and_version(client)
    cluster = client.post(
        f"/api/sites/{site['id']}/clusters",
        json={"name": "cl01", "product_version_id": version["id"], "environment_id": env["id"]},
    ).json()
    usecase = client.post("/api/usecases", json={"product_id": version["product_id"], "code": "AppLite", "name": "App Lite"}).json()

    admin_ns = client.post(f"/api/clusters/{cluster['id']}/namespaces", json={"name": "cl01", "type": "admin"})
    assert admin_ns.status_code == 201
    assert admin_ns.json()["type"] == "admin"
    assert admin_ns.json()["usecase_id"] is None

    data_ns = client.post(
        f"/api/clusters/{cluster['id']}/namespaces",
        json={"name": "svm_applitez", "type": "data", "usecase_id": usecase["id"]},
    )
    assert data_ns.status_code == 201
    assert data_ns.json()["usecase_id"] == usecase["id"]

    resp = client.get(f"/api/clusters/{cluster['id']}/namespaces")
    assert len(resp.json()) == 2

    resp = client.delete(f"/api/namespaces/{admin_ns.json()['id']}")
    assert resp.status_code == 204


def test_namespace_uuid_roundtrips(client):
    site, version, env = _setup_site_and_version(client)
    cluster = client.post(
        f"/api/sites/{site['id']}/clusters",
        json={"name": "cl01", "product_version_id": version["id"], "environment_id": env["id"]},
    ).json()

    admin_ns = client.post(
        f"/api/clusters/{cluster['id']}/namespaces",
        json={"name": "cl01", "type": "admin", "uuid": "7d47d9b1-0000-0000-0000-000000000000"},
    ).json()
    assert admin_ns["uuid"] == "7d47d9b1-0000-0000-0000-000000000000"

    resp = client.put(f"/api/namespaces/{admin_ns['id']}", json={"uuid": "new-uuid-value"})
    assert resp.json()["uuid"] == "new-uuid-value"


def test_namespace_create_requires_existing_usecase(client):
    site, version, env = _setup_site_and_version(client)
    cluster = client.post(
        f"/api/sites/{site['id']}/clusters",
        json={"name": "cl01", "product_version_id": version["id"], "environment_id": env["id"]},
    ).json()
    resp = client.post(f"/api/clusters/{cluster['id']}/namespaces", json={"name": "ns1", "type": "data", "usecase_id": 999})
    assert resp.status_code == 404
