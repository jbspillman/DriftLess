from typing import Any

from pydantic import BaseModel


class MatchedScope(BaseModel):
    config_value_id: int
    region_id: int | None
    site_id: int | None
    business_unit_id: int | None
    usecase_id: int | None
    product_version_id: int | None
    environment_id: int | None
    namespace_type: str | None
    score: int


class ResolvedSettingRead(BaseModel):
    setting_id: int
    setting_key: str
    resource_level: str
    value: Any | None
    matched_scope: MatchedScope | None
    applicable: bool
    api_get: dict | None
    api_set: dict | None
    cli_get: str | None
    cli_set: str | None
    render_error: str | None = None
