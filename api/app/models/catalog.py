from sqlalchemy import Column, ForeignKey, JSON, String, Table, Text, UniqueConstraint, select
from sqlalchemy.orm import Mapped, mapped_column, object_session, relationship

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
    # External real-estate system's site number (e.g. "00070") - globally
    # unique across all regions, unlike `code` which is only unique per-region.
    # Kept as a string so a leading zero isn't silently dropped.
    site_number: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)

    region: Mapped["Region"] = relationship(back_populates="sites")
    clusters: Mapped[list["FileCluster"]] = relationship(back_populates="site", cascade="all, delete-orphan")


# Which Regions a UseCase/Pattern explicitly applies to (empty = "applies
# to every region" - same empty-means-all convention as
# ConfigSetting.applicable_version_ids). This is a software-style
# applicability constraint (which patterns exist where), not a physical
# capacity constraint - see SiteApprovedDesign for that, which is
# deliberately the opposite (empty = none, deny-by-default).
usecase_applicable_regions = Table(
    "usecase_applicable_regions",
    Base.metadata,
    Column("usecase_id", ForeignKey("usecases.id"), primary_key=True),
    Column("region_id", ForeignKey("regions.id"), primary_key=True),
)


class UseCase(Base):
    """A Pattern belongs to exactly one Product (e.g. "UserFile for ONTAP" and
    "UserFile for OneFS" are separate rows) - RBAC/NFS/etc. settings already
    differ by product catalog, so a pattern conflating both doesn't make
    sense. `product_id` is nullable at the DB level only to avoid breaking
    rows that predate this column - every new UseCase must specify one
    (enforced in the Create schema), and existing untagged rows should be
    assigned one via the edit form."""

    __tablename__ = "usecases"
    __table_args__ = (UniqueConstraint("product_id", "code", name="uq_usecase_product_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"), nullable=True)
    code: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)

    product = relationship("Product")
    applicable_regions = relationship("Region", secondary=usecase_applicable_regions)

    @property
    def applicable_region_ids(self) -> list[int]:
        return [r.id for r in self.applicable_regions]

    @property
    def effective_applicable_region_ids(self) -> list[int]:
        """What this UseCase actually applies to right now: the explicit
        list if one was set, else every region (unset = all)."""
        if self.applicable_regions:
            return [r.id for r in self.applicable_regions]
        session = object_session(self)
        if session is None:
            return []
        return [r.id for r in session.scalars(select(Region)).all()]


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


class SiteApprovedDesign(Base):
    """An explicit (site, usecase, product_version) triple Engineering has
    approved - e.g. a site too small for a 32-node OneFS cluster simply has
    no row approving that version there. Deliberately deny-by-default: no
    row for a given (site, usecase) means nothing is approved there yet,
    the opposite of the empty-means-all convention used elsewhere (see
    UseCase.effective_applicable_region_ids) - this constrains physical/
    business reality, not software applicability, so there's no safe
    "unset" default."""

    __tablename__ = "site_approved_designs"
    __table_args__ = (UniqueConstraint("site_id", "usecase_id", "product_version_id", name="uq_site_usecase_version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), nullable=False)
    usecase_id: Mapped[int] = mapped_column(ForeignKey("usecases.id"), nullable=False)
    product_version_id: Mapped[int] = mapped_column(ForeignKey("product_versions.id"), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    site: Mapped["Site"] = relationship()
    usecase: Mapped["UseCase"] = relationship()
    product_version: Mapped["ProductVersion"] = relationship()
