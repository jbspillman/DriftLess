def _setup_scope(client):
    region = client.post("/api/regions", json={"code": "NAMR", "name": "North America"}).json()
    site = client.post(f"/api/regions/{region['id']}/sites", json={"code": "RDU", "name": "Raleigh"}).json()
    usecase = client.post("/api/usecases", json={"code": "UserFile", "name": "User File"}).json()
    env = client.post("/api/environments", json={"code": "PRD", "name": "Production"}).json()
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    version = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1"}).json()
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
    return {
        "region": region,
        "site": site,
        "usecase": usecase,
        "env": env,
        "product": product,
        "version": version,
        "setting": setting,
    }


def test_no_match_returns_null_value(client):
    ctx = _setup_scope(client)
    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    assert resp.status_code == 200
    body = resp.json()
    assert body["value"] is None
    assert body["matched_scope"] is None


def test_global_default_applies_when_no_override(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False, "created_by": "tester"})

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "region_id": ctx["region"]["id"],
            "site_id": ctx["site"]["id"],
            "usecase_id": ctx["usecase"]["id"],
            "product_version_id": ctx["version"]["id"],
            "environment_id": ctx["env"]["id"],
        },
    )
    assert resp.json()["value"] is False
    assert resp.json()["matched_scope"]["score"] == 0


def test_more_specific_usecase_override_wins_over_global(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False, "created_by": "tester"})
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "usecase_id": ctx["usecase"]["id"],
            "value": True,
            "created_by": "tester",
        },
    )

    resp = client.get(
        "/api/resolve",
        params={"setting_id": ctx["setting"]["id"], "usecase_id": ctx["usecase"]["id"]},
    )
    assert resp.json()["value"] is True

    # a target with no matching usecase falls back to the global default
    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    assert resp.json()["value"] is False


def test_environment_outweighs_site_and_usecase(client):
    ctx = _setup_scope(client)
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "usecase_id": ctx["usecase"]["id"],
            "site_id": ctx["site"]["id"],
            "value": False,
            "created_by": "tester",
        },
    )
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "environment_id": ctx["env"]["id"],
            "value": True,
            "created_by": "tester",
        },
    )

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "site_id": ctx["site"]["id"],
            "usecase_id": ctx["usecase"]["id"],
            "environment_id": ctx["env"]["id"],
        },
    )
    assert resp.json()["value"] is True


def test_non_matching_value_is_excluded_even_if_more_specific(client):
    ctx = _setup_scope(client)
    other_usecase = client.post("/api/usecases", json={"code": "Vault", "name": "Vault"}).json()
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False, "created_by": "tester"})
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "usecase_id": other_usecase["id"],
            "value": True,
            "created_by": "tester",
        },
    )

    resp = client.get(
        "/api/resolve",
        params={"setting_id": ctx["setting"]["id"], "usecase_id": ctx["usecase"]["id"]},
    )
    assert resp.json()["value"] is False


def test_resolve_renders_templates_with_placeholders(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": True, "created_by": "tester"})
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={
            "cli_get_template": "vserver nfs show -vserver {file_namespace}",
            "cli_set_template": "vserver nfs modify -vserver {file_namespace} -enabled {value}",
        },
    )

    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"], "file_namespace": "svm01"})
    data = resp.json()
    assert data["cli_get"] == "vserver nfs show -vserver svm01"
    assert data["cli_set"] == "vserver nfs modify -vserver svm01 -enabled True"
    assert data["render_error"] is None


def test_missing_placeholder_reports_render_error_not_500(client):
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"cli_get_template": "vserver nfs show -vserver {file_namespace}"},
    )

    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    assert resp.status_code == 200
    assert resp.json()["cli_get"] is None
    assert "file_namespace" in resp.json()["render_error"]


def test_bulk_resolve_returns_all_settings_for_product(client):
    ctx = _setup_scope(client)
    resp = client.get("/api/resolve/bulk", params={"product_id": ctx["product"]["id"]})
    assert resp.status_code == 200
    keys = [item["setting_key"] for item in resp.json()]
    assert keys == ["namespace.nfs.service.enabled"]
