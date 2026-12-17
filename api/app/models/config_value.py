from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, String, Text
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
    business_unit_id: Mapped[int | None] = mapped_column(ForeignKey("business_units.id"), nullable=True)
    usecase_id: Mapped[int | None] = mapped_column(ForeignKey("usecases.id"), nullable=True)
    product_version_id: Mapped[int | None] = mapped_column(ForeignKey("product_versions.id"), nullable=True)
    environment_id: Mapped[int | None] = mapped_column(ForeignKey("environments.id"), nullable=True)
    # Not a FK - a classification filter (admin/data), not a reference to a specific record.
    namespace_type: Mapped[str | None] = mapped_column(String(16), nullable=True)

    value: Mapped[dict] = mapped_column(JSON, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The request/ticket that justified this override - notes stays free-text "why it differs".
    change_request_ref: Mapped[str | None] = mapped_column(String(128), nullable=True)

    # Set when this value was created via "Prefill from Variable" (see
    # AddLayerForm/GlobalDefaultEditForm in the frontend) - lets editing that
    # GlobalDefault later offer to push the new value out here too (see
    # GET/POST /api/global-defaults/{id}/impact and /apply). Null for a value
    # typed independently, which a Variable edit never touches.
    source_variable_id: Mapped[int | None] = mapped_column(ForeignKey("global_defaults.id"), nullable=True)

    created_by: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow, nullable=False)
    updated_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, onupdate=_utcnow, nullable=True)

    # Once locked, update_value/delete_value both refuse to act until
    # explicitly unlocked - the "tested and closed out" signal that makes a
    # value trustworthy for a build tool to consume.
    is_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    locked_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    locked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    setting = relationship("ConfigSetting")


class ConfigValueHistory(Base):
    """Snapshot of a ConfigValue taken right before it was overwritten by an
    update - capped at the 5 most recent rows per config_value_id (see
    app.routers.config_values). No row is created on initial create, since
    there's nothing prior to snapshot yet."""

    __tablename__ = "config_value_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    config_value_id: Mapped[int] = mapped_column(ForeignKey("config_values.id"), nullable=False)

    value: Mapped[dict] = mapped_column(JSON, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    change_request_ref: Mapped[str | None] = mapped_column(String(128), nullable=True)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    by: Mapped[str] = mapped_column(String(128), nullable=False)
    at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow, nullable=False)
