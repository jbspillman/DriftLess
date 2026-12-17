from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.crud import make_crud_router
from app.core.db import get_db
from app.core.deps import require_admin
from app.models.config_setting import ConfigSetting
from app.models.config_value import ConfigValue
from app.models.global_default import GlobalDefault
from app.models.user import User
from app.routers.config_values import _snapshot_history
from app.schemas.global_default import (
    GlobalDefaultCreate,
    GlobalDefaultRead,
    GlobalDefaultUpdate,
    VariableApplyRequest,
    VariableApplyResult,
    VariableImpactItem,
)

router = make_crud_router(
    model=GlobalDefault,
    create_schema=GlobalDefaultCreate,
    update_schema=GlobalDefaultUpdate,
    read_schema=GlobalDefaultRead,
    prefix="/api/global-defaults",
    tag="global-defaults",
)


def _sourced_config_values(variable_id: int, db: Session) -> list[ConfigValue]:
    return list(db.scalars(select(ConfigValue).where(ConfigValue.source_variable_id == variable_id)).all())


@router.get("/{variable_id}/impact", response_model=list[VariableImpactItem])
def get_variable_impact(
    variable_id: int, db: Session = Depends(get_db), _user: User = Depends(require_admin)
) -> list[dict]:
    """Every ConfigValue that was created via "Prefill from Variable" against
    this GlobalDefault - lets the UI show what editing it would touch before
    anyone commits to /apply. A ConfigValue typed independently (never
    prefilled) never shows up here, by design - see GlobalDefault.__doc__."""
    if db.get(GlobalDefault, variable_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variable not found")
    items = []
    for cv in _sourced_config_values(variable_id, db):
        setting = db.get(ConfigSetting, cv.setting_id)
        items.append(
            {
                "config_value_id": cv.id,
                "setting_id": cv.setting_id,
                "setting_key": setting.key if setting else f"(deleted setting #{cv.setting_id})",
                "region_id": cv.region_id,
                "site_id": cv.site_id,
                "business_unit_id": cv.business_unit_id,
                "usecase_id": cv.usecase_id,
                "product_version_id": cv.product_version_id,
                "environment_id": cv.environment_id,
                "namespace_type": cv.namespace_type,
                "current_value": cv.value,
                "is_locked": cv.is_locked,
            }
        )
    return items


@router.post("/{variable_id}/apply", response_model=VariableApplyResult)
def apply_variable(
    variable_id: int,
    payload: VariableApplyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    """Pushes payload.value out to every unlocked ConfigValue sourced from
    this Variable (does NOT itself update the GlobalDefault's own value -
    the frontend calls the normal PUT /api/global-defaults/{id} for that,
    same payload.value, so the Variable's own row and its dependents end up
    consistent). Locked ConfigValues are skipped, not force-updated - see
    GlobalDefault.__doc__ for why. Each update goes through the same
    snapshot-history path as a normal edit, so it's a real audited change
    per row, not a silent bulk overwrite."""
    if db.get(GlobalDefault, variable_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variable not found")
    updated: list[int] = []
    skipped: list[int] = []
    for cv in _sourced_config_values(variable_id, db):
        if cv.is_locked:
            skipped.append(cv.id)
            continue
        _snapshot_history(cv, current_user.username, db)
        cv.value = payload.value
        cv.updated_by = current_user.username
        updated.append(cv.id)
    db.commit()
    return {"updated_config_value_ids": updated, "skipped_locked_config_value_ids": skipped}
