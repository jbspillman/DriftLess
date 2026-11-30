from typing import TYPE_CHECKING

from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from passlib.context import CryptContext

from app.core.config import settings

if TYPE_CHECKING:
    from app.models.user import User

SESSION_COOKIE_NAME = "driftless_session"
SESSION_MAX_AGE_SECONDS = 60 * 60 * 8  # 8 hours

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
_serializer = URLSafeTimedSerializer(settings.secret_key, salt="driftless-session")


def hash_password(password: str) -> str:
    return _pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _pwd_context.verify(password, password_hash)


def create_session_token(username: str) -> str:
    return _serializer.dumps({"username": username})


def read_session_token(token: str) -> str | None:
    try:
        data = _serializer.loads(token, max_age=SESSION_MAX_AGE_SECONDS)
    except (BadSignature, SignatureExpired):
        return None
    return data.get("username")


def is_admin_via_allowlist(username: str) -> bool:
    """The env-var bootstrap/break-glass grant - always on, can't be revoked from the UI."""
    return username.lower() in {name.lower() for name in settings.admin_usernames}


def user_is_admin(user: "User") -> bool:
    """Effective admin-ness: the DB-stored grant (toggleable from the Admin panel)
    OR the standing env-var allowlist grant."""
    return user.is_admin or is_admin_via_allowlist(user.username)
