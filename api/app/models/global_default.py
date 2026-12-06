from sqlalchemy import JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class GlobalDefault(Base):
    """A reusable reference value (e.g. 'Standard NTP Servers') independent
    of any Product - meant to be copied as a one-time starting point when
    creating a ConfigValue, not linked/resolved live. Picking one just
    pre-fills a value in the UI; there is no ongoing relationship stored
    anywhere once that happens."""

    __tablename__ = "global_defaults"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    value: Mapped[dict] = mapped_column(JSON, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
