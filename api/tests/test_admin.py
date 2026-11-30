from tests.conftest import ADMIN_PASSWORD, ADMIN_USERNAME


def test_list_users_requires_admin(read_only_client):
    resp = read_only_client.get("/api/admin/users")
    assert resp.status_code == 403


def _restore_admin_session(client):
    # register()/login() both set the session cookie to the account just
    # used - restore the admin session after creating/switching to another
    # user on the same client (they all share one DB via dependency_overrides).
    client.post("/api/auth/login", json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD})


def test_list_users(client):
    client.post("/api/auth/register", json={"username": "plain-user", "password": "pw123"})
    _restore_admin_session(client)

    resp = client.get("/api/admin/users")
    assert resp.status_code == 200
    usernames = {u["username"] for u in resp.json()}
    assert ADMIN_USERNAME in usernames
    assert "plain-user" in usernames

    admin_entry = next(u for u in resp.json() if u["username"] == ADMIN_USERNAME)
    assert admin_entry["is_admin_via_allowlist"] is True
    assert admin_entry["is_admin_effective"] is True
    # DB-stored grant is independent of the allowlist grant
    assert admin_entry["is_admin"] is False

    plain_entry = next(u for u in resp.json() if u["username"] == "plain-user")
    assert plain_entry["is_admin_via_allowlist"] is False
    assert plain_entry["is_admin_effective"] is False


def test_grant_and_revoke_admin_via_db_flag(client):
    client.post("/api/auth/register", json={"username": "promote-me", "password": "pw123"})
    _restore_admin_session(client)
    target = next(u for u in client.get("/api/admin/users").json() if u["username"] == "promote-me")

    resp = client.put(f"/api/admin/users/{target['id']}", json={"is_admin": True})
    assert resp.status_code == 200
    assert resp.json()["is_admin"] is True
    assert resp.json()["is_admin_effective"] is True

    # the newly-promoted user can now use admin-gated endpoints themselves
    client.post("/api/auth/login", json={"username": "promote-me", "password": "pw123"})
    assert client.get("/api/admin/users").status_code == 200

    _restore_admin_session(client)
    resp = client.put(f"/api/admin/users/{target['id']}", json={"is_admin": False})
    assert resp.status_code == 200
    assert resp.json()["is_admin"] is False
    assert resp.json()["is_admin_effective"] is False


def test_allowlist_admin_cannot_be_revoked_via_db_flag(client):
    # ADMIN_USERNAME is admin purely via the env allowlist (is_admin DB flag
    # starts False) - explicitly setting is_admin=False is a no-op for
    # effective admin status, since the allowlist grant stands regardless.
    me = client.get("/api/auth/me").json()
    resp = client.put(f"/api/admin/users/{me['id']}", json={"is_admin": False})
    assert resp.status_code == 200
    assert resp.json()["is_admin"] is False
    assert resp.json()["is_admin_effective"] is True


def test_set_user_admin_requires_existing_user(client):
    resp = client.put("/api/admin/users/999999", json={"is_admin": True})
    assert resp.status_code == 404


def test_settings_requires_admin(read_only_client):
    assert read_only_client.get("/api/admin/settings").status_code == 403
    assert read_only_client.put("/api/admin/settings", json={"syslog_host": "x", "syslog_port": 1}).status_code == 403


def test_get_settings_creates_default_row(client):
    resp = client.get("/api/admin/settings")
    assert resp.status_code == 200
    assert "syslog_host" in resp.json()
    assert "syslog_port" in resp.json()


def test_update_settings_persists(client):
    resp = client.put("/api/admin/settings", json={"syslog_host": "beastserver.beastmode.local.net", "syslog_port": 514})
    assert resp.status_code == 200
    assert resp.json() == {"syslog_host": "beastserver.beastmode.local.net", "syslog_port": 514}

    resp = client.get("/api/admin/settings")
    assert resp.json() == {"syslog_host": "beastserver.beastmode.local.net", "syslog_port": 514}
