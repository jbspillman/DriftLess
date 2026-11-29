from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ConfigValue(Base):
    """A layered policy assignment.

    Each nullable scope FK is a wildcard when null - the resolution
    engine (app.services.resolution) picks the most specific match
    among all rows for a given setting. See docs/architecture.md.
    """

    __tablename__ = "config_values"

    id: Mapped[int] = mapped_column(primary_key=True)
    setting_id: Mapped[int] = mapped_column(ForeignKey("config_settings.id"), nullable=False)

    region_id: Mapped[int | None] = mapped_column(ForeignKey("regions.id"), nullable=True)
    site_id: Mapped[int | None] = mapped_column(ForeignKey("sites.id"), nullable=True)
    usecase_id: Mapped[int | None] = mapped_column(ForeignKey("usecases.id"), nullable=True)
    product_version_id: Mapped[int | None] = mapped_column(ForeignKey("product_versions.id"), nullable=True)
    environment_id: Mapped[int | None] = mapped_column(ForeignKey("environments.id"), nullable=True)
    # Not a FK - a classification filter (admin/data), not a reference to a specific record.
    namespace_type: Mapped[str | None] = mapped_column(String(16), nullable=True)

    value: Mapped[dict] = mapped_column(JSON, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_by: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow, nullable=False)
    updated_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, onupdate=_utcnow, nullable=True)

    setting = relationship("ConfigSetting")
