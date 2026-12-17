from typing import Any

from pydantic import BaseModel, ConfigDict


class GlobalDefaultCreate(BaseModel):
    code: str
    name: str
    value: Any
    description: str | None = None


class GlobalDefaultUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    value: Any = None
    description: str | None = None


class GlobalDefaultRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    value: Any
    description: str | None


class VariableImpactItem(BaseModel):
    """One ConfigValue that was created via "Prefill from Variable" against
    this GlobalDefault - see GET /api/global-defaults/{id}/impact. Scope
    fields mirror ConfigValueRead so the frontend can reuse its existing
    scopeSummary() helper instead of a second server-rendered summary."""

    config_value_id: int
    setting_id: int
    setting_key: str
    region_id: int | None
    site_id: int | None
    business_unit_id: int | None
    usecase_id: int | None
    product_version_id: int | None
    environment_id: int | None
    namespace_type: str | None
    current_value: Any
    is_locked: bool


class VariableApplyRequest(BaseModel):
    value: Any


class VariableApplyResult(BaseModel):
    updated_config_value_ids: list[int]
    skipped_locked_config_value_ids: list[int]
