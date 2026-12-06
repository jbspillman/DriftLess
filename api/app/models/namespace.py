import enum

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class NamespaceType(str, enum.Enum):
    """ONTAP SVM / OneFS Access Zone classification.

    Admin: cluster-wide settings (base/global, sometimes region/site/usecase
    specific). Data: customer-facing NFS/SMB access points. Both are
    independently layerable - see namespace_type on ConfigValue.
    """

    ADMIN = "admin"
    DATA = "data"


class Namespace(Base):
    __tablename__ = "namespaces"
    __table_args__ = (UniqueConstraint("cluster_id", "name", name="uq_namespace_name_per_cluster"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    cluster_id: Mapped[int] = mapped_column(ForeignKey("file_clusters.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    type: Mapped[str] = mapped_column(String(16), nullable=False)
    usecase_id: Mapped[int | None] = mapped_column(ForeignKey("usecases.id"), nullable=True)
    # Recorded by hand when known (e.g. an ONTAP SVM's UUID) - DriftLess never
    # connects to a live cluster to look this up, same as `name` above.
    uuid: Mapped[str | None] = mapped_column(String(64), nullable=True)

    cluster = relationship("FileCluster", back_populates="namespaces")
    usecase = relationship("UseCase")
