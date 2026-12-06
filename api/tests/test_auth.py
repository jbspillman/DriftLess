from tests.conftest import ADMIN_USERNAME, READ_ONLY_USERNAME


def test_register_and_me(anonymous_client):
    resp = anonymous_client.post("/api/auth/register", json={"username": "newuser", "password": "pw"})
    assert resp.status_code == 201
    assert resp.json()["is_admin"] is False

    resp = anonymous_client.get("/api/auth/me")
    assert resp.status_code == 200
    assert resp.json()["username"] == "newuser"


def test_admin_allowlist_grants_admin_flag(client):
    resp = client.get("/api/auth/me")
    assert resp.status_code == 200
    assert resp.json()["username"] == ADMIN_USERNAME
    assert resp.json()["is_admin"] is True


def test_duplicate_username_rejected(anonymous_client):
    anonymous_client.post("/api/auth/register", json={"username": "dupe", "password": "pw"})
    resp = anonymous_client.post("/api/auth/register", json={"username": "dupe", "password": "pw2"})
    assert resp.status_code == 409


def test_login_with_wrong_password_rejected(anonymous_client):
    anonymous_client.post("/api/auth/register", json={"username": "someone", "password": "correct"})
    anonymous_client.post("/api/auth/logout")
    resp = anonymous_client.post("/api/auth/login", json={"username": "someone", "password": "wrong"})
    assert resp.status_code == 401


def test_unauthenticated_requests_are_rejected(anonymous_client):
    assert anonymous_client.get("/api/regions").status_code == 401
    assert anonymous_client.post("/api/regions", json={"code": "X", "name": "X"}).status_code == 401


def test_read_only_user_can_read_but_not_write(read_only_client):
    resp = read_only_client.post("/api/regions", json={"code": "APAC", "name": "Asia Pacific"})
    assert resp.status_code == 403

    resp = read_only_client.get("/api/regions")
    assert resp.status_code == 200
    assert resp.json() == []


def test_read_only_user_is_not_flagged_admin(read_only_client):
    resp = read_only_client.get("/api/auth/me")
    assert resp.status_code == 200
    assert resp.json()["username"] == READ_ONLY_USERNAME
    assert resp.json()["is_admin"] is False


def test_health_endpoint_does_not_require_auth(anonymous_client):
    resp = anonymous_client.get("/health")
    assert resp.status_code == 200


def test_change_password_requires_correct_current_password(anonymous_client):
    anonymous_client.post("/api/auth/register", json={"username": "pwchange", "password": "original"})

    resp = anonymous_client.post(
        "/api/auth/change-password", json={"current_password": "wrong", "new_password": "newpw"}
    )
    assert resp.status_code == 401

    resp = anonymous_client.post(
        "/api/auth/change-password", json={"current_password": "original", "new_password": "newpw"}
    )
    assert resp.status_code == 204

    anonymous_client.post("/api/auth/logout")
    resp = anonymous_client.post("/api/auth/login", json={"username": "pwchange", "password": "original"})
    assert resp.status_code == 401

    resp = anonymous_client.post("/api/auth/login", json={"username": "pwchange", "password": "newpw"})
    assert resp.status_code == 200


def test_change_password_requires_authentication(anonymous_client):
    resp = anonymous_client.post(
        "/api/auth/change-password", json={"current_password": "x", "new_password": "y"}
    )
    assert resp.status_code == 401
