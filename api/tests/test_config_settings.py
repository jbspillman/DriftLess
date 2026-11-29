def _make_product(client, code="ONTAP", name="NetApp ONTAP"):
    return client.post("/api/products", json={"code": code, "name": name}).json()


def test_create_requires_existing_product(client):
    resp = client.post(
        "/api/settings",
        json={
            "product_id": 999,
            "key": "namespace.nfs.service.enabled",
            "display_name": "NFS Service Admin State",
            "data_type": "bool",
            "resource_level": "namespace",
        },
    )
    assert resp.status_code == 404


def test_create_and_get_setting_with_templates(client):
    product = _make_product(client)
    payload = {
        "product_id": product["id"],
        "key": "namespace.nfs.service.enabled",
        "display_name": "NFS Service Admin State",
        "data_type": "bool",
        "resource_level": "namespace",
        "api_get_template": {"method": "GET", "path": "/api/protocols/nfs/services/{file_namespace}"},
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/protocols/nfs/services/{file_namespace}",
            "body": {"enabled": "{value}"},
        },
        "cli_get_template": "vserver nfs show -vserver {file_namespace}",
        "cli_set_template": "vserver nfs modify -vserver {file_namespace} -enabled {value}",
        "external_control_policy_id": "CP-STG-0010",
        "external_config_setting_id": "CS-ONTAP-0100",
    }
    resp = client.post("/api/settings", json=payload)
    assert resp.status_code == 201
    setting = resp.json()
    assert setting["has_api"] is True
    assert setting["api_get_template"]["path"] == "/api/protocols/nfs/services/{file_namespace}"

    resp = client.get(f"/api/settings/{setting['id']}")
    assert resp.status_code == 200
    assert resp.json()["key"] == "namespace.nfs.service.enabled"


def test_cli_only_setting_has_api_false(client):
    product = _make_product(client)
    payload = {
        "product_id": product["id"],
        "key": "cluster.security.login_banner_text",
        "display_name": "CLI Login Banner Text",
        "data_type": "string",
        "resource_level": "cluster",
        "cli_get_template": "security login banner show",
        "cli_set_template": 'security login banner modify -message "{value}"',
    }
    resp = client.post("/api/settings", json=payload)
    assert resp.status_code == 201
    assert resp.json()["has_api"] is False


def test_filter_by_has_api_and_resource_level(client):
    product = _make_product(client)
    client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "namespace.nfs.service.enabled",
            "display_name": "NFS Service Admin State",
            "data_type": "bool",
            "resource_level": "namespace",
            "api_get_template": {"method": "GET", "path": "/x"},
        },
    )
    client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "cluster.security.login_banner_text",
            "display_name": "CLI Login Banner Text",
            "data_type": "string",
            "resource_level": "cluster",
        },
    )

    resp = client.get("/api/settings", params={"has_api": "false"})
    assert resp.status_code == 200
    cli_only = resp.json()
    assert len(cli_only) == 1
    assert cli_only[0]["key"] == "cluster.security.login_banner_text"

    resp = client.get("/api/settings", params={"resource_level": "namespace"})
    assert resp.status_code == 200
    namespace_settings = resp.json()
    assert len(namespace_settings) == 1
    assert namespace_settings[0]["key"] == "namespace.nfs.service.enabled"


def test_update_setting(client):
    product = _make_product(client)
    setting = client.post(
        "/api/settings",
        json={
            "product_id": product["id"],
            "key": "path.autosize.max_percent",
            "display_name": "Volume Autosize Max Grow Threshold (%)",
            "data_type": "int",
            "resource_level": "path",
        },
    ).json()

    resp = client.put(f"/api/settings/{setting['id']}", json={"description": "Updated description"})
    assert resp.status_code == 200
    assert resp.json()["description"] == "Updated description"
