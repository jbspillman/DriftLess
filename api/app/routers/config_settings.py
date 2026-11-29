from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Product
from app.models.config_setting import ConfigSetting, ResourceLevel
from app.models.user import User
from app.schemas.config_setting import ConfigSettingCreate, ConfigSettingRead, ConfigSettingUpdate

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
    setting = ConfigSetting(**payload.model_dump(mode="json"))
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
    if "key" in data and data["key"] != setting.key:
        _assert_key_unique(setting.product_id, data["key"], db, exclude_id=setting.id)
    for field, value in data.items():
        setattr(setting, field, value)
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


@router.delete("/{setting_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_setting(
    setting_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> None:
    setting = _get_setting_or_404(setting_id, db)
    before = serialize_model(setting)
    db.delete(setting)
    db.commit()
    emit_audit_event(action="delete", entity="config-settings", entity_id=setting_id, actor=current_user.username, before=before)
