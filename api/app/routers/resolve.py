from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.config_setting import ConfigSetting
from app.models.config_value import ConfigValue
from app.models.namespace import NamespaceType
from app.models.user import User
from app.schemas.resolve import ResolvedSettingRead
from app.services.resolution import ScopeTarget, render_template, resolve_setting

router = APIRouter(prefix="/api/resolve", tags=["resolve"])

PLACEHOLDER_PARAMS = (
    "file_cluster",
    "file_namespace",
    "admin_namespace",
    "admin_namespace_uuid",
    "data_namespace",
    "file_storage_pool",
    "file_path",
    "file_share_export_name",
)


def _build_placeholders(
    file_cluster: str | None,
    file_namespace: str | None,
    admin_namespace: str | None,
    admin_namespace_uuid: str | None,
    data_namespace: str | None,
    file_storage_pool: str | None,
    file_path: str | None,
    file_share_export_name: str | None,
) -> dict[str, str]:
    # Omit unsupplied placeholders entirely (rather than defaulting to "")
    # so templates referencing them raise KeyError and surface a clear
    # render_error, instead of silently producing a broken command string.
    # admin_namespace/data_namespace exist alongside the generic
    # file_namespace for calls that need to reference both an admin and a
    # data namespace in the same template (e.g. "{data_namespace}p").
    # admin_namespace_uuid covers ONTAP REST calls that address an SVM by
    # its UUID rather than by svm.name.
    raw = {
        "file_cluster": file_cluster,
        "file_namespace": file_namespace,
        "admin_namespace": admin_namespace,
        "admin_namespace_uuid": admin_namespace_uuid,
        "data_namespace": data_namespace,
        "file_storage_pool": file_storage_pool,
        "file_path": file_path,
        "file_share_export_name": file_share_export_name,
    }
    return {key: value for key, value in raw.items() if value is not None}


def _render_for_setting(setting: ConfigSetting, value: Any, placeholders: dict[str, str]) -> dict[str, Any]:
    set_placeholders = {**placeholders, "value": value}
    try:
        return {
            "api_get": render_template(setting.api_get_template, placeholders),
            "api_set": render_template(setting.api_set_template, set_placeholders),
            "cli_get": render_template(setting.cli_get_template, placeholders),
            "cli_set": render_template(setting.cli_set_template, set_placeholders),
            "render_error": None,
        }
    except KeyError as exc:
        return {
            "api_get": None,
            "api_set": None,
            "cli_get": None,
            "cli_set": None,
            "render_error": f"Missing placeholder {exc} required to render templates for setting '{setting.key}'",
        }


def _is_applicable(setting: ConfigSetting, target_version_id: int | None) -> bool:
    # No specific version targeted - can't judge either way, so don't block.
    if target_version_id is None:
        return True
    return target_version_id in setting.effective_applicable_version_ids


def _resolve_item(db: Session, setting: ConfigSetting, target: ScopeTarget, placeholders: dict[str, str]) -> dict:
    resolved = resolve_setting(db, setting.id, target)
    value = resolved.config_value.value if resolved else None
    matched_scope = None
    if resolved:
        cv: ConfigValue = resolved.config_value
        matched_scope = {
            "region_id": cv.region_id,
            "site_id": cv.site_id,
            "business_unit_id": cv.business_unit_id,
            "usecase_id": cv.usecase_id,
            "product_version_id": cv.product_version_id,
            "environment_id": cv.environment_id,
            "namespace_type": cv.namespace_type,
            "score": resolved.score,
        }
    return {
        "setting_key": setting.key,
        "resource_level": setting.resource_level,
        "value": value,
        "matched_scope": matched_scope,
        "applicable": _is_applicable(setting, target.product_version_id),
        **_render_for_setting(setting, value, placeholders),
    }


@router.get("", response_model=ResolvedSettingRead)
def resolve_single(
    setting_id: int = Query(...),
    region_id: int | None = Query(default=None),
    site_id: int | None = Query(default=None),
    business_unit_id: int | None = Query(default=None),
    usecase_id: int | None = Query(default=None),
    product_version_id: int | None = Query(default=None),
    environment_id: int | None = Query(default=None),
    namespace_type: NamespaceType | None = Query(default=None),
    file_cluster: str | None = Query(default=None),
    file_namespace: str | None = Query(default=None),
    admin_namespace: str | None = Query(default=None),
    admin_namespace_uuid: str | None = Query(default=None),
    data_namespace: str | None = Query(default=None),
    file_storage_pool: str | None = Query(default=None),
    file_path: str | None = Query(default=None),
    file_share_export_name: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> dict:
    setting = db.get(ConfigSetting, setting_id)
    if setting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config setting not found")

    target = ScopeTarget(
        region_id=region_id,
        site_id=site_id,
        business_unit_id=business_unit_id,
        usecase_id=usecase_id,
        product_version_id=product_version_id,
        environment_id=environment_id,
        namespace_type=namespace_type.value if namespace_type else None,
    )
    placeholders = _build_placeholders(
        file_cluster,
        file_namespace,
        admin_namespace,
        admin_namespace_uuid,
        data_namespace,
        file_storage_pool,
        file_path,
        file_share_export_name,
    )
    return _resolve_item(db, setting, target, placeholders)


@router.get("/bulk", response_model=list[ResolvedSettingRead])
def resolve_bulk(
    product_id: int = Query(...),
    region_id: int | None = Query(default=None),
    site_id: int | None = Query(default=None),
    business_unit_id: int | None = Query(default=None),
    usecase_id: int | None = Query(default=None),
    product_version_id: int | None = Query(default=None),
    environment_id: int | None = Query(default=None),
    namespace_type: NamespaceType | None = Query(default=None),
    file_cluster: str | None = Query(default=None),
    file_namespace: str | None = Query(default=None),
    admin_namespace: str | None = Query(default=None),
    admin_namespace_uuid: str | None = Query(default=None),
    data_namespace: str | None = Query(default=None),
    file_storage_pool: str | None = Query(default=None),
    file_path: str | None = Query(default=None),
    file_share_export_name: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[dict]:
    settings = list(db.scalars(select(ConfigSetting).where(ConfigSetting.product_id == product_id)).all())
    target = ScopeTarget(
        region_id=region_id,
        site_id=site_id,
        business_unit_id=business_unit_id,
        usecase_id=usecase_id,
        product_version_id=product_version_id,
        environment_id=environment_id,
        namespace_type=namespace_type.value if namespace_type else None,
    )
    placeholders = _build_placeholders(
        file_cluster,
        file_namespace,
        admin_namespace,
        admin_namespace_uuid,
        data_namespace,
        file_storage_pool,
        file_path,
        file_share_export_name,
    )
    return [_resolve_item(db, setting, target, placeholders) for setting in settings]
