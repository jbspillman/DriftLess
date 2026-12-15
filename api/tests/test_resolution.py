def _setup_scope(client):
    region = client.post("/api/regions", json={"code": "NAMR", "name": "North America"}).json()
    site = client.post(f"/api/regions/{region['id']}/sites", json={"code": "RDU", "name": "Raleigh", "site_number": "00001"}).json()
    env = client.post("/api/environments", json={"code": "PRD", "name": "Production"}).json()
    product = client.post("/api/products", json={"code": "ONTAP", "name": "NetApp ONTAP"}).json()
    usecase = client.post("/api/usecases", json={"product_id": product["id"], "code": "UserFile", "name": "User File"}).json()
    version = client.post(f"/api/products/{product['id']}/versions", json={"version": "9.14.1", "spec_content": "openapi: 3.0.0"}).json()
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
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False})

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
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False})
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "usecase_id": ctx["usecase"]["id"],
            "value": True,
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
        },
    )
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "environment_id": ctx["env"]["id"],
            "value": True,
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
    other_usecase = client.post("/api/usecases", json={"product_id": ctx["product"]["id"], "code": "Vault", "name": "Vault"}).json()
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False})
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "usecase_id": other_usecase["id"],
            "value": True,
        },
    )

    resp = client.get(
        "/api/resolve",
        params={"setting_id": ctx["setting"]["id"], "usecase_id": ctx["usecase"]["id"]},
    )
    assert resp.json()["value"] is False


def test_resolve_renders_templates_with_placeholders(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": True})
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
    # Lowercase, not Python's "True" - matches real CLI/JSON boolean syntax.
    assert data["cli_set"] == "vserver nfs modify -vserver svm01 -enabled true"
    assert data["render_error"] is None


def test_api_set_body_sole_placeholder_keeps_real_type(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": False})
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"api_set_template": {"method": "PUT", "path": "/protocols/nfs", "body": {"enabled": "{value}"}}},
    )

    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    data = resp.json()
    # A real JSON boolean, not the string "false" or "False" - the sole
    # placeholder in a body field keeps the resolved value's actual type.
    assert data["api_set"]["body"] == {"enabled": False}
    assert data["render_error"] is None


def test_api_set_body_placeholder_embedded_in_text_still_stringifies(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "value": True})
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"api_set_template": {"method": "PUT", "path": "/protocols/nfs", "body": {"enabled": "state={value}"}}},
    )

    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    data = resp.json()
    # Not a sole placeholder (there's surrounding text) - falls back to
    # lowercase string interpolation, same as a CLI template would.
    assert data["api_set"]["body"] == {"enabled": "state=true"}


def test_missing_placeholder_renders_literally_instead_of_failing(client):
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"cli_get_template": "vserver nfs show -vserver {file_namespace}"},
    )

    resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    assert resp.status_code == 200
    assert resp.json()["cli_get"] == "vserver nfs show -vserver {file_namespace}"
    assert resp.json()["render_error"] is None


def test_some_placeholders_supplied_others_left_literal(client):
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"cli_get_template": "sim show {admin_namespace} vs {data_namespace}"},
    )

    resp = client.get(
        "/api/resolve",
        params={"setting_id": ctx["setting"]["id"], "admin_namespace": "cluster01"},
    )
    assert resp.json()["cli_get"] == "sim show cluster01 vs {data_namespace}"
    assert resp.json()["render_error"] is None


def test_bulk_resolve_returns_all_settings_for_product(client):
    ctx = _setup_scope(client)
    resp = client.get("/api/resolve/bulk", params={"product_id": ctx["product"]["id"]})
    assert resp.status_code == 200
    keys = [item["setting_key"] for item in resp.json()]
    assert keys == ["namespace.nfs.service.enabled"]


def test_namespace_type_layers_independently(client):
    ctx = _setup_scope(client)
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "namespace_type": "admin", "value": False})
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "namespace_type": "data", "value": True})

    admin_resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"], "namespace_type": "admin"})
    assert admin_resp.json()["value"] is False

    data_resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"], "namespace_type": "data"})
    assert data_resp.json()["value"] is True

    # no namespace_type target matches neither (both rows are scoped) - falls back to no match
    neither_resp = client.get("/api/resolve", params={"setting_id": ctx["setting"]["id"]})
    assert neither_resp.json()["value"] is None


def test_namespace_type_outweighs_usecase_but_not_product_version(client):
    ctx = _setup_scope(client)
    client.post(
        "/api/values",
        json={"setting_id": ctx["setting"]["id"], "usecase_id": ctx["usecase"]["id"], "value": False},
    )
    client.post("/api/values", json={"setting_id": ctx["setting"]["id"], "namespace_type": "data", "value": True})
    client.post(
        "/api/values",
        json={"setting_id": ctx["setting"]["id"], "product_version_id": ctx["version"]["id"], "value": False},
    )

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "usecase_id": ctx["usecase"]["id"],
            "namespace_type": "data",
        },
    )
    assert resp.json()["value"] is True  # namespace_type (20) beats usecase (10)

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "namespace_type": "data",
            "product_version_id": ctx["version"]["id"],
        },
    )
    assert resp.json()["value"] is False  # product_version (100) beats namespace_type (20)


def test_arbitrary_placeholder_names_work_without_backend_changes(client):
    """Placeholders are not an enumerated list - any query param that isn't a
    scope dimension is treated as a template placeholder, so Engineering can
    invent new ones (documented in the Placeholders catalog) freely."""
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"cli_get_template": "sim show {admin_namespace_ontap_name} vs {data_namespace_ontap_uuid}"},
    )
    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "admin_namespace_ontap_name": "cluster01",
            "data_namespace_ontap_uuid": "7d47d9b1-0000-0000-0000-000000000000",
        },
    )
    data = resp.json()
    assert data["cli_get"] == "sim show cluster01 vs 7d47d9b1-0000-0000-0000-000000000000"
    assert data["render_error"] is None


def test_business_unit_outweighs_site_and_region_but_not_usecase(client):
    ctx = _setup_scope(client)
    business_unit = client.post("/api/business-units", json={"code": "CARDSVC", "name": "Card Services"}).json()

    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "region_id": ctx["region"]["id"],
            "site_id": ctx["site"]["id"],
            "value": False,
        },
    )
    client.post(
        "/api/values",
        json={
            "setting_id": ctx["setting"]["id"],
            "business_unit_id": business_unit["id"],
            "value": True,
        },
    )

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "region_id": ctx["region"]["id"],
            "site_id": ctx["site"]["id"],
            "business_unit_id": business_unit["id"],
        },
    )
    assert resp.json()["value"] is True  # business_unit (7) beats site (5) and region (1)

    client.post(
        "/api/values",
        json={"setting_id": ctx["setting"]["id"], "usecase_id": ctx["usecase"]["id"], "value": False},
    )

    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "business_unit_id": business_unit["id"],
            "usecase_id": ctx["usecase"]["id"],
        },
    )
    assert resp.json()["value"] is False  # usecase (10) beats business_unit (7)


def test_admin_namespace_and_data_namespace_placeholders(client):
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={
            "cli_get_template": "sim show admin={admin_namespace} data={data_namespace}p",
        },
    )
    resp = client.get(
        "/api/resolve",
        params={"setting_id": ctx["setting"]["id"], "admin_namespace": "cluster01", "data_namespace": "svm01"},
    )
    data = resp.json()
    assert data["cli_get"] == "sim show admin=cluster01 data=svm01p"
    assert data["render_error"] is None


def test_admin_namespace_and_file_namespace_are_independent_placeholders(client):
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={"cli_get_template": "sim show {file_namespace} vs {admin_namespace}"},
    )
    resp = client.get(
        "/api/resolve",
        params={"setting_id": ctx["setting"]["id"], "file_namespace": "generic01", "admin_namespace": "cluster01"},
    )
    assert resp.json()["cli_get"] == "sim show generic01 vs cluster01"


def test_admin_namespace_uuid_placeholder_for_uuid_addressed_apis(client):
    ctx = _setup_scope(client)
    client.put(
        f"/api/settings/{ctx['setting']['id']}",
        json={
            "api_get_template": {
                "method": "GET",
                "path": "/api/svm/svms/{admin_namespace_uuid}",
            }
        },
    )
    resp = client.get(
        "/api/resolve",
        params={
            "setting_id": ctx["setting"]["id"],
            "admin_namespace_uuid": "7d47d9b1-0000-0000-0000-000000000000",
        },
    )
    data = resp.json()
    assert data["api_get"]["path"] == "/api/svm/svms/7d47d9b1-0000-0000-0000-000000000000"
    assert data["render_error"] is None
