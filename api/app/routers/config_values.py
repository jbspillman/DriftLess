from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.catalog import Environment, ProductVersion, Region, Site, UseCase
from app.models.config_setting import ConfigSetting
from app.models.config_value import ConfigValue
from app.schemas.config_value import ConfigValueCreate, ConfigValueRead, ConfigValueUpdate

router = APIRouter(prefix="/api/values", tags=["config-values"])

_DIMENSION_MODELS = {
    "region_id": Region,
    "site_id": Site,
    "usecase_id": UseCase,
    "product_version_id": ProductVersion,
    "environment_id": Environment,
}


def _validate_dimensions(data: dict, db: Session) -> None:
    for field, model in _DIMENSION_MODELS.items():
        value = data.get(field)
        if value is not None and db.get(model, value) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{model.__name__} not found")


def _get_value_or_404(value_id: int, db: Session) -> ConfigValue:
    config_value = db.get(ConfigValue, value_id)
    if config_value is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config value not found")
    return config_value


@router.get("", response_model=list[ConfigValueRead])
def list_values(setting_id: int | None = Query(default=None), db: Session = Depends(get_db)) -> list[ConfigValue]:
    stmt = select(ConfigValue)
    if setting_id is not None:
        stmt = stmt.where(ConfigValue.setting_id == setting_id)
    return list(db.scalars(stmt).all())


@router.post("", response_model=ConfigValueRead, status_code=status.HTTP_201_CREATED)
def create_value(payload: ConfigValueCreate, db: Session = Depends(get_db)) -> ConfigValue:
    if db.get(ConfigSetting, payload.setting_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config setting not found")
    data = payload.model_dump(mode="json")
    _validate_dimensions(data, db)
    config_value = ConfigValue(**data)
    db.add(config_value)
    db.commit()
    db.refresh(config_value)
    return config_value


@router.get("/{value_id}", response_model=ConfigValueRead)
def get_value(value_id: int, db: Session = Depends(get_db)) -> ConfigValue:
    return _get_value_or_404(value_id, db)


@router.put("/{value_id}", response_model=ConfigValueRead)
def update_value(value_id: int, payload: ConfigValueUpdate, db: Session = Depends(get_db)) -> ConfigValue:
    config_value = _get_value_or_404(value_id, db)
    data = payload.model_dump(exclude_unset=True, mode="json")
    _validate_dimensions(data, db)
    for field, value in data.items():
        setattr(config_value, field, value)
    db.commit()
    db.refresh(config_value)
    return config_value


@router.delete("/{value_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_value(value_id: int, db: Session = Depends(get_db)) -> None:
    config_value = _get_value_or_404(value_id, db)
    db.delete(config_value)
    db.commit()
