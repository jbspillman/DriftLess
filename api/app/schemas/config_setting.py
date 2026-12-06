from datetime import date
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.models.config_setting import DataType, ResourceLevel
from app.models.namespace import NamespaceType


class ApiTemplate(BaseModel):
    method: str
    path: str
    # Any JSON value, not just an object - some APIs take a bare string,
    # array, or scalar body rather than a JSON object.
    body: Any | None = None


class ConfigSettingCreate(BaseModel):
    product_id: int
    key: str
    display_name: str
    description: str | None = None
    data_type: DataType
    resource_level: ResourceLevel
    api_get_template: ApiTemplate | None = None
    api_set_template: ApiTemplate | None = None
    cli_get_template: str | None = None
    cli_set_template: str | None = None
    external_control_policy_id: str | None = None
    external_config_setting_id: str | None = None
    is_dynamic_value: bool = False
    vendor_rfe_reference: str | None = None
    vendor_rfe_expected_date: date | None = None
    # Empty/omitted = applies to every version of this setting's product.
    applicable_version_ids: list[int] = []
    # Empty/omitted = applies to both admin and data namespaces.
    applicable_namespace_types: list[NamespaceType] = []


class ConfigSettingUpdate(BaseModel):
    key: str | None = None
    display_name: str | None = None
    description: str | None = None
    data_type: DataType | None = None
    resource_level: ResourceLevel | None = None
    api_get_template: ApiTemplate | None = None
    api_set_template: ApiTemplate | None = None
    cli_get_template: str | None = None
    cli_set_template: str | None = None
    external_control_policy_id: str | None = None
    external_config_setting_id: str | None = None
    is_dynamic_value: bool | None = None
    vendor_rfe_reference: str | None = None
    vendor_rfe_expected_date: date | None = None
    applicable_version_ids: list[int] | None = None
    applicable_namespace_types: list[NamespaceType] | None = None


class ConfigSettingDuplicateRequest(BaseModel):
    new_key: str


class ConfigSettingRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    key: str
    display_name: str
    description: str | None
    data_type: DataType
    resource_level: ResourceLevel
    api_get_template: ApiTemplate | None
    api_set_template: ApiTemplate | None
    cli_get_template: str | None
    cli_set_template: str | None
    external_control_policy_id: str | None
    external_config_setting_id: str | None
    is_dynamic_value: bool
    vendor_rfe_reference: str | None
    vendor_rfe_expected_date: date | None
    has_api: bool
    applicable_version_ids: list[int]
    effective_applicable_version_ids: list[int]
    applicable_namespace_types: list[NamespaceType]
    effective_applicable_namespace_types: list[NamespaceType]
