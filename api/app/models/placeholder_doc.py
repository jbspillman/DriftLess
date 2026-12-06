from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class PlaceholderDoc(Base):
    """Documentation for a template placeholder (e.g. `admin_namespace_uuid`)
    used in CLI/API templates - what it means and how to find its real value
    on a live system. Purely reference material maintained by Engineering;
    not tied by foreign key to the fixed placeholder params in
    app.routers.resolve, since it's meant to cover whichever ones are worth
    documenting, not enforce a closed set."""

    __tablename__ = "placeholder_docs"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    how_to_find: Mapped[str | None] = mapped_column(Text, nullable=True)
