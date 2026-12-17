from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.models.namespace import NamespaceType


class ConfigValueCreate(BaseModel):
    setting_id: int
    region_id: int | None = None
    site_id: int | None = None
    business_unit_id: int | None = None
    usecase_id: int | None = None
    product_version_id: int | None = None
    environment_id: int | None = None
    namespace_type: NamespaceType | None = None
    value: Any
    notes: str | None = None
    change_request_ref: str | None = None
    # Set when this value was created via "Prefill from Variable" - see
    # GlobalDefault.__doc__ for what this enables.
    source_variable_id: int | None = None


class ConfigValueUpdate(BaseModel):
    region_id: int | None = None
    site_id: int | None = None
    business_unit_id: int | None = None
    usecase_id: int | None = None
    product_version_id: int | None = None
    environment_id: int | None = None
    namespace_type: NamespaceType | None = None
    value: Any = None
    notes: str | None = None
    change_request_ref: str | None = None
    source_variable_id: int | None = None


class ConfigValueRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    setting_id: int
    region_id: int | None
    site_id: int | None
    business_unit_id: int | None
    usecase_id: int | None
    product_version_id: int | None
    environment_id: int | None
    namespace_type: NamespaceType | None
    value: Any
    notes: str | None
    change_request_ref: str | None
    created_by: str
    created_at: datetime
    updated_by: str | None
    updated_at: datetime | None
    is_locked: bool
    locked_by: str | None
    locked_at: datetime | None
    source_variable_id: int | None


class ConfigValueHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    config_value_id: int
    value: Any
    notes: str | None
    change_request_ref: str | None
    action: str
    by: str
    at: datetime
