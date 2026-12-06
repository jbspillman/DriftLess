from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Product, ProductVersion
from app.models.config_setting import ConfigSetting, ResourceLevel
from app.models.user import User
from app.schemas.config_setting import ConfigSettingCreate, ConfigSettingDuplicateRequest, ConfigSettingRead, ConfigSettingUpdate

router = APIRouter(prefix="/api/settings", tags=["config-settings"])


def _get_setting_or_404(setting_id: int, db: Session) -> ConfigSetting:
    setting = db.get(ConfigSetting, setting_id)
    if setting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config setting not found")
    return setting


def _assert_product_exists(product_id: int, db: Session) -> None:
    if db.get(Product, product_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")


def _assert_key_unique(product_id: int, key: str, db: Session, *, exclude_id: int | None = None) -> None:
    stmt = select(ConfigSetting).where(ConfigSetting.product_id == product_id, ConfigSetting.key == key)
    if exclude_id is not None:
        stmt = stmt.where(ConfigSetting.id != exclude_id)
    if db.scalars(stmt).first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="A setting with this key already exists for this product"
        )


def _coerce_date_fields(data: dict) -> None:
    """model_dump(mode="json") serializes date fields to ISO strings, but the
    SQLite Date column expects an actual date object - convert back in place."""
    raw = data.get("vendor_rfe_expected_date")
    if isinstance(raw, str):
        data["vendor_rfe_expected_date"] = date.fromisoformat(raw)


def _resolve_applicable_versions(version_ids: list[int], product_id: int, db: Session) -> list[ProductVersion]:
    if not version_ids:
        return []
    versions = list(db.scalars(select(ProductVersion).where(ProductVersion.id.in_(version_ids))).all())
    found_ids = {v.id for v in versions}
    missing = set(version_ids) - found_ids
    if missing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Product version(s) not found: {sorted(missing)}")
    wrong_product = [v.id for v in versions if v.product_id != product_id]
    if wrong_product:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Version(s) {wrong_product} do not belong to this setting's product",
        )
    return versions


@router.get("", response_model=list[ConfigSettingRead])
def list_settings(
    product_id: int | None = Query(default=None),
    resource_level: ResourceLevel | None = Query(default=None),
    has_api: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[ConfigSetting]:
    stmt = select(ConfigSetting)
    if product_id is not None:
        stmt = stmt.where(ConfigSetting.product_id == product_id)
    if resource_level is not None:
        stmt = stmt.where(ConfigSetting.resource_level == resource_level.value)
    settings = list(db.scalars(stmt).all())
    if has_api is not None:
        settings = [s for s in settings if s.has_api == has_api]
    return settings


@router.post("", response_model=ConfigSettingRead, status_code=status.HTTP_201_CREATED)
def create_setting(
    payload: ConfigSettingCreate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> ConfigSetting:
    _assert_product_exists(payload.product_id, db)
    _assert_key_unique(payload.product_id, payload.key, db)
    data = payload.model_dump(mode="json")
    _coerce_date_fields(data)
    version_ids = data.pop("applicable_version_ids", [])
    versions = _resolve_applicable_versions(version_ids, payload.product_id, db)
    setting = ConfigSetting(**data)
    setting.applicable_versions = versions
    db.add(setting)
    db.commit()
    db.refresh(setting)
    emit_audit_event(
        action="create", entity="config-settings", entity_id=setting.id, actor=current_user.username, after=serialize_model(setting)
    )
    return setting


@router.get("/{setting_id}", response_model=ConfigSettingRead)
def get_setting(
    setting_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> ConfigSetting:
    return _get_setting_or_404(setting_id, db)


@router.put("/{setting_id}", response_model=ConfigSettingRead)
def update_setting(
    setting_id: int,
    payload: ConfigSettingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> ConfigSetting:
    setting = _get_setting_or_404(setting_id, db)
    before = serialize_model(setting)
    data = payload.model_dump(exclude_unset=True, mode="json")
    _coerce_date_fields(data)
    if "key" in data and data["key"] != setting.key:
        _assert_key_unique(setting.product_id, data["key"], db, exclude_id=setting.id)
    version_ids_set = "applicable_version_ids" in data
    version_ids = data.pop("applicable_version_ids", None)
    for field, value in data.items():
        setattr(setting, field, value)
    if version_ids_set:
        setting.applicable_versions = _resolve_applicable_versions(version_ids or [], setting.product_id, db)
    db.commit()
    db.refresh(setting)
    emit_audit_event(
        action="update",
        entity="config-settings",
        entity_id=setting.id,
        actor=current_user.username,
        before=before,
        after=serialize_model(setting),
    )
    return setting


@router.post("/{setting_id}/duplicate", response_model=ConfigSettingRead, status_code=status.HTTP_201_CREATED)
def duplicate_setting(
    setting_id: int,
    payload: ConfigSettingDuplicateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> ConfigSetting:
    """Copies every field of an existing setting (templates, flags,
    applicable versions/namespace types) onto a new one under the same
    product with a new key - for a near-identical variant that only needs
    minor changes afterward. Does NOT copy ConfigValue overrides - a new
    setting starts with no values, same as creating one from scratch, so
    Engineering still explicitly decides what it resolves to."""
    source = _get_setting_or_404(setting_id, db)
    _assert_key_unique(source.product_id, payload.new_key, db)
    copy = ConfigSetting(
        product_id=source.product_id,
        key=payload.new_key,
        display_name=source.display_name,
        description=source.description,
        data_type=source.data_type,
        resource_level=source.resource_level,
        api_get_template=source.api_get_template,
        api_set_template=source.api_set_template,
        cli_get_template=source.cli_get_template,
        cli_set_template=source.cli_set_template,
        external_control_policy_id=source.external_control_policy_id,
        external_config_setting_id=source.external_config_setting_id,
        is_dynamic_value=source.is_dynamic_value,
        vendor_rfe_reference=source.vendor_rfe_reference,
        vendor_rfe_expected_date=source.vendor_rfe_expected_date,
        applicable_namespace_types=source.applicable_namespace_types,
    )
    copy.applicable_versions = list(source.applicable_versions)
    db.add(copy)
    db.commit()
    db.refresh(copy)
    emit_audit_event(
        action="create",
        entity="config-settings",
        entity_id=copy.id,
        actor=current_user.username,
        after=serialize_model(copy),
    )
    return copy


@router.delete("/{setting_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_setting(
    setting_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> None:
    setting = _get_setting_or_404(setting_id, db)
    before = serialize_model(setting)
    db.delete(setting)
    db.commit()
    emit_audit_event(action="delete", entity="config-settings", entity_id=setting_id, actor=current_user.username, before=before)
