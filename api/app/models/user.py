from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """A local account.

    Effective admin-ness is `is_admin OR username in DRIFTLESS_ADMIN_USERNAMES`
    (see app.core.security.user_is_admin) - the env allowlist remains a
    standing bootstrap/break-glass grant that can't be revoked from the UI,
    while `is_admin` here is what the Admin panel's user management
    actually toggles day-to-day.
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow, nullable=False)
