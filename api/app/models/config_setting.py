import enum
from datetime import date

from sqlalchemy import Boolean, Column, Date, ForeignKey, JSON, String, Table, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class DataType(str, enum.Enum):
    BOOL = "bool"
    INT = "int"
    STRING = "string"
    ENUM = "enum"
    JSON = "json"
    # A JSON array where each element is applied via its own separate CLI/API
    # call (e.g. NTP servers - the vendor API only ever creates one at a
    # time, there's no single "set the whole list" request) - see
    # resolve.py's per-element rendering for LIST-typed values.
    LIST = "list"


class ResourceLevel(str, enum.Enum):
    """Which physical/logical object a setting targets.

    "namespace" is this org's unifying term for a NetApp SVM or a Dell
    OneFS Access Zone - see docs/architecture.md.
    """

    CLUSTER = "cluster"
    NAMESPACE = "namespace"
    STORAGE_POOL = "storage_pool"
    PATH = "path"
    SHARE_EXPORT = "share_export"


# Which ProductVersions a setting explicitly applies to (empty = "applies
# to every version of the setting's product" - see
# ConfigSetting.effective_applicable_version_ids). Applies the same way
# regardless of product (ONTAP, OneFS, or anything added later).
config_setting_applicable_versions = Table(
    "config_setting_applicable_versions",
    Base.metadata,
    Column("setting_id", ForeignKey("config_settings.id"), primary_key=True),
    Column("product_version_id", ForeignKey("product_versions.id"), primary_key=True),
)


class ConfigSetting(Base):
    __tablename__ = "config_settings"
    __table_args__ = (UniqueConstraint("product_id", "key", name="uq_setting_key_per_product"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    key: Mapped[str] = mapped_column(String(256), nullable=False)
    display_name: Mapped[str] = mapped_column(String(256), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    data_type: Mapped[str] = mapped_column(String(32), nullable=False)
    resource_level: Mapped[str] = mapped_column(String(32), nullable=False)

    api_get_template: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    api_set_template: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    cli_get_template: Mapped[str | None] = mapped_column(Text, nullable=True)
    cli_set_template: Mapped[str | None] = mapped_column(Text, nullable=True)

    external_control_policy_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    external_config_setting_id: Mapped[str | None] = mapped_column(String(128), nullable=True)

    # Marks values (e.g. timestamps) that should never be literally
    # drift-checked - purely documentation for whoever consumes the
    # resolved setting, not enforced by this app.
    is_dynamic_value: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Documents the vendor enhancement request tracking a currently-missing
    # REST API (relevant when has_api is False) - the expected release date
    # is Engineering's own estimate, not a vendor commitment.
    vendor_rfe_reference: Mapped[str | None] = mapped_column(String(128), nullable=True)
    vendor_rfe_expected_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    # Which NamespaceType(s) (admin/data) this setting applies to - empty/null
    # means "applies to both", same empty-means-all rule as applicable_versions.
    # Plain JSON list of strings (not a relationship) since NamespaceType is a
    # fixed two-value enum, not a catalog table.
    applicable_namespace_types: Mapped[list | None] = mapped_column(JSON, nullable=True)

    product = relationship("Product")
    applicable_versions = relationship("ProductVersion", secondary=config_setting_applicable_versions)

    @property
    def has_api(self) -> bool:
        return bool(self.api_get_template or self.api_set_template)

    @property
    def applicable_version_ids(self) -> list[int]:
        return [v.id for v in self.applicable_versions]

    @property
    def effective_applicable_version_ids(self) -> list[int]:
        """What this setting actually applies to right now: the explicit
        list if one was set, else every version of its product (unset = all)."""
        if self.applicable_versions:
            return [v.id for v in self.applicable_versions]
        return [v.id for v in self.product.versions]

    @property
    def effective_applicable_namespace_types(self) -> list[str]:
        """Explicit list if one was set, else both admin and data (unset = all)."""
        if self.applicable_namespace_types:
            return list(self.applicable_namespace_types)
        return ["admin", "data"]
