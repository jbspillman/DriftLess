from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class ConfigValueCreate(BaseModel):
    setting_id: int
    region_id: int | None = None
    site_id: int | None = None
    usecase_id: int | None = None
    product_version_id: int | None = None
    environment_id: int | None = None
    value: Any
    notes: str | None = None
    # Accepted directly from the client for now - Phase 4 auth will derive
    # this from the session instead and remove it from the request body.
    created_by: str


class ConfigValueUpdate(BaseModel):
    region_id: int | None = None
    site_id: int | None = None
    usecase_id: int | None = None
    product_version_id: int | None = None
    environment_id: int | None = None
    value: Any = None
    notes: str | None = None
    updated_by: str | None = None


class ConfigValueRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    setting_id: int
    region_id: int | None
    site_id: int | None
    usecase_id: int | None
    product_version_id: int | None
    environment_id: int | None
    value: Any
    notes: str | None
    created_by: str
    created_at: datetime
    updated_by: str | None
    updated_at: datetime | None
