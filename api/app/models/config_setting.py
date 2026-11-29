import enum

from sqlalchemy import ForeignKey, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class DataType(str, enum.Enum):
    BOOL = "bool"
    INT = "int"
    STRING = "string"
    ENUM = "enum"
    JSON = "json"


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

    product = relationship("Product")

    @property
    def has_api(self) -> bool:
        return bool(self.api_get_template or self.api_set_template)
