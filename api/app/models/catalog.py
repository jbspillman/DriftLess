from sqlalchemy import ForeignKey, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class Region(Base):
    __tablename__ = "regions"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)

    sites: Mapped[list["Site"]] = relationship(back_populates="region", cascade="all, delete-orphan")


class Site(Base):
    __tablename__ = "sites"
    __table_args__ = (UniqueConstraint("region_id", "code", name="uq_site_region_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    region_id: Mapped[int] = mapped_column(ForeignKey("regions.id"), nullable=False)
    code: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)

    region: Mapped["Region"] = relationship(back_populates="sites")
    clusters: Mapped[list["FileCluster"]] = relationship(back_populates="site", cascade="all, delete-orphan")


class UseCase(Base):
    __tablename__ = "usecases"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)


class BusinessUnit(Base):
    """Org/compliance-driven grouping (e.g. Card Services) - independent of
    Region (geography/regulatory), so a cluster can be scoped by both at once."""

    __tablename__ = "business_units"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)


class Environment(Base):
    __tablename__ = "environments"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)

    versions: Mapped[list["ProductVersion"]] = relationship(back_populates="product", cascade="all, delete-orphan")


class ProductVersion(Base):
    __tablename__ = "product_versions"
    __table_args__ = (UniqueConstraint("product_id", "version", name="uq_version_per_product"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    version: Mapped[str] = mapped_column(String(64), nullable=False)
    # Required on every onboarding, even if unchanged from the prior minor
    # release - forces a fresh verification pass rather than a silent
    # carry-forward. Raw swagger/OpenAPI YAML or JSON text.
    spec_content: Mapped[str] = mapped_column(Text, nullable=False)
    # Best-effort [{method, path, summary}] parsed from spec_content at
    # upload time, for Engineering to browse when looking for settings that
    # could move off CLI-only - never used to auto-decide anything.
    spec_endpoints: Mapped[list | None] = mapped_column(JSON, nullable=True)

    product: Mapped["Product"] = relationship(back_populates="versions")


class FileCluster(Base):
    """A real (or planned) cluster - the physical/logical unit Namespaces live on."""

    __tablename__ = "file_clusters"
    __table_args__ = (UniqueConstraint("site_id", "name", name="uq_cluster_name_per_site"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), nullable=False)
    product_version_id: Mapped[int] = mapped_column(ForeignKey("product_versions.id"), nullable=False)
    environment_id: Mapped[int] = mapped_column(ForeignKey("environments.id"), nullable=False)

    site: Mapped["Site"] = relationship(back_populates="clusters")
    namespaces: Mapped[list["Namespace"]] = relationship(back_populates="cluster", cascade="all, delete-orphan")
