from sqlalchemy import JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class GlobalDefault(Base):
    """A reusable reference value (e.g. 'Standard NTP Servers'), called
    "Variable" in the UI, independent of any Product - meant to be copied as
    a starting point when creating a ConfigValue via "Prefill". Not resolved
    live (ConfigSetting templates never reference a GlobalDefault directly -
    see app/routers/resolve.py), but a ConfigValue created via Prefill does
    remember which GlobalDefault it came from (ConfigValue.source_variable_id)
    so an edit here can optionally be pushed out to everything that was
    prefilled from it - see GET/POST /api/global-defaults/{id}/impact and
    /apply. A ConfigValue typed independently (never prefilled) has no
    connection to any GlobalDefault and is never touched by that push."""

    __tablename__ = "global_defaults"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    value: Mapped[dict] = mapped_column(JSON, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
