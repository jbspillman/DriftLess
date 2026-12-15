from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import BusinessUnit, Environment, ProductVersion, Region, Site, UseCase
from app.models.config_setting import ConfigSetting
from app.models.config_value import ConfigValue, ConfigValueHistory
from app.models.user import User
from app.schemas.config_value import ConfigValueCreate, ConfigValueHistoryRead, ConfigValueRead, ConfigValueUpdate

MAX_HISTORY_ROWS = 5

router = APIRouter(prefix="/api/values", tags=["config-values"])

_DIMENSION_MODELS = {
    "region_id": Region,
    "site_id": Site,
    "business_unit_id": BusinessUnit,
    "usecase_id": UseCase,
    "product_version_id": ProductVersion,
    "environment_id": Environment,
}
_SCOPE_FIELDS = (*_DIMENSION_MODELS.keys(), "namespace_type")


def _is_global_default(config_value: ConfigValue) -> bool:
    return all(getattr(config_value, field) is None for field in _SCOPE_FIELDS)


def _validate_dimensions(data: dict, db: Session, setting: ConfigSetting) -> None:
    for field, model in _DIMENSION_MODELS.items():
        value = data.get(field)
        if value is not None and db.get(model, value) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{model.__name__} not found")
    usecase_id = data.get("usecase_id")
    if usecase_id is not None:
        usecase = db.get(UseCase, usecase_id)
        if usecase.product_id is not None and usecase.product_id != setting.product_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="This Pattern belongs to a different Product than this setting"
            )


def _get_value_or_404(value_id: int, db: Session) -> ConfigValue:
    config_value = db.get(ConfigValue, value_id)
    if config_value is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config value not found")
    return config_value


def _snapshot_history(config_value: ConfigValue, actor: str, db: Session) -> None:
    """Records the current (about-to-be-overwritten) state, then prunes to
    the MAX_HISTORY_ROWS most recent snapshots for this config value."""
    db.add(
        ConfigValueHistory(
            config_value_id=config_value.id,
            value=config_value.value,
            notes=config_value.notes,
            change_request_ref=config_value.change_request_ref,
            action="update",
            by=actor,
        )
    )
    db.flush()
    rows = db.scalars(
        select(ConfigValueHistory)
        .where(ConfigValueHistory.config_value_id == config_value.id)
        .order_by(ConfigValueHistory.at.desc(), ConfigValueHistory.id.desc())
    ).all()
    for stale in rows[MAX_HISTORY_ROWS:]:
        db.delete(stale)


@router.get("", response_model=list[ConfigValueRead])
def list_values(
    setting_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[ConfigValue]:
    stmt = select(ConfigValue)
    if setting_id is not None:
        stmt = stmt.where(ConfigValue.setting_id == setting_id)
    return list(db.scalars(stmt).all())


@router.post("", response_model=ConfigValueRead, status_code=status.HTTP_201_CREATED)
def create_value(
    payload: ConfigValueCreate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> ConfigValue:
    setting = db.get(ConfigSetting, payload.setting_id)
    if setting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config setting not found")
    data = payload.model_dump(mode="json")
    _validate_dimensions(data, db, setting)
    config_value = ConfigValue(**data, created_by=current_user.username)
    db.add(config_value)
    db.commit()
    db.refresh(config_value)
    emit_audit_event(
        action="create",
        entity="config-values",
        entity_id=config_value.id,
        actor=current_user.username,
        after=serialize_model(config_value),
    )
    return config_value


@router.get("/{value_id}", response_model=ConfigValueRead)
def get_value(
    value_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> ConfigValue:
    return _get_value_or_404(value_id, db)


@router.put("/{value_id}", response_model=ConfigValueRead)
def update_value(
    value_id: int,
    payload: ConfigValueUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> ConfigValue:
    config_value = _get_value_or_404(value_id, db)
    if config_value.is_locked:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Config value is locked - unlock it before editing")
    before = serialize_model(config_value)
    data = payload.model_dump(exclude_unset=True, mode="json")
    setting = db.get(ConfigSetting, config_value.setting_id)
    _validate_dimensions(data, db, setting)
    if _is_global_default(config_value) and any(field in data and data[field] is not None for field in _SCOPE_FIELDS):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This is the global default (all-null scope) - its scope can't be changed via edit, since that would "
            "repurpose the one row everything falls back to. Create a new override instead.",
        )
    _snapshot_history(config_value, current_user.username, db)
    for field, value in data.items():
        setattr(config_value, field, value)
    config_value.updated_by = current_user.username
    db.commit()
    db.refresh(config_value)
    emit_audit_event(
        action="update",
        entity="config-values",
        entity_id=config_value.id,
        actor=current_user.username,
        before=before,
        after=serialize_model(config_value),
    )
    return config_value


@router.delete("/{value_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_value(
    value_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> None:
    config_value = _get_value_or_404(value_id, db)
    if config_value.is_locked:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Config value is locked - unlock it before deleting")
    before = serialize_model(config_value)
    db.delete(config_value)
    db.commit()
    emit_audit_event(action="delete", entity="config-values", entity_id=value_id, actor=current_user.username, before=before)


@router.get("/{value_id}/history", response_model=list[ConfigValueHistoryRead])
def get_value_history(
    value_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> list[ConfigValueHistory]:
    _get_value_or_404(value_id, db)
    return list(
        db.scalars(
            select(ConfigValueHistory)
            .where(ConfigValueHistory.config_value_id == value_id)
            .order_by(ConfigValueHistory.at.desc(), ConfigValueHistory.id.desc())
        ).all()
    )


@router.post("/{value_id}/lock", response_model=ConfigValueRead)
def lock_value(
    value_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> ConfigValue:
    config_value = _get_value_or_404(value_id, db)
    if config_value.is_locked:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Config value is already locked")
    before = serialize_model(config_value)
    config_value.is_locked = True
    config_value.locked_by = current_user.username
    config_value.locked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(config_value)
    emit_audit_event(
        action="lock", entity="config-values", entity_id=config_value.id, actor=current_user.username, before=before, after=serialize_model(config_value)
    )
    return config_value


@router.post("/{value_id}/unlock", response_model=ConfigValueRead)
def unlock_value(
    value_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> ConfigValue:
    config_value = _get_value_or_404(value_id, db)
    if not config_value.is_locked:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Config value is not locked")
    before = serialize_model(config_value)
    config_value.is_locked = False
    config_value.locked_by = None
    config_value.locked_at = None
    db.commit()
    db.refresh(config_value)
    emit_audit_event(
        action="unlock", entity="config-values", entity_id=config_value.id, actor=current_user.username, before=before, after=serialize_model(config_value)
    )
    return config_value
