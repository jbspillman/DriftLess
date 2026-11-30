from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class SystemSettings(Base):
    """A singleton row (id is always 1) of runtime-editable settings that
    would otherwise require an env var + restart - currently just the
    syslog target for audit events. Falls back to the DRIFTLESS_SYSLOG_HOST/
    PORT env defaults until an admin saves a value here (see app.core.audit).
    """

    __tablename__ = "system_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    syslog_host: Mapped[str] = mapped_column(String(255), nullable=False)
    syslog_port: Mapped[int] = mapped_column(Integer, nullable=False)
