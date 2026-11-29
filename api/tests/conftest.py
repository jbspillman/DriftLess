import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  ensures models are registered on Base.metadata
from app.core.config import settings
from app.core.db import Base, get_db
from app.main import app

ADMIN_USERNAME = "admin-test"
ADMIN_PASSWORD = "admin-test-password"
READ_ONLY_USERNAME = "readonly-test"
READ_ONLY_PASSWORD = "readonly-test-password"


def _make_test_client() -> TestClient:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session_local = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = testing_session_local()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


@pytest.fixture()
def client():
    """A TestClient logged in as an admin user (on the allowlist).

    Most tests exercise admin-gated writes, so this is the default. Use
    `anonymous_client` or `read_only_client` to test the auth gates
    themselves.
    """
    if ADMIN_USERNAME not in settings.admin_usernames:
        settings.admin_usernames.append(ADMIN_USERNAME)
    with _make_test_client() as test_client:
        test_client.post("/api/auth/register", json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD})
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def anonymous_client():
    """A TestClient sharing the same in-memory DB wiring, but never logged in."""
    with _make_test_client() as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def read_only_client(anonymous_client):
    """A TestClient logged in as a user who is NOT on the admin allowlist."""
    anonymous_client.post(
        "/api/auth/register", json={"username": READ_ONLY_USERNAME, "password": READ_ONLY_PASSWORD}
    )
    return anonymous_client
