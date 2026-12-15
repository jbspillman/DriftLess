from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.crud import make_crud_router
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import BusinessUnit, Environment, Product, Region, UseCase
from app.models.user import User
from app.schemas.catalog import (
    BusinessUnitCreate,
    BusinessUnitRead,
    BusinessUnitUpdate,
    EnvironmentCreate,
    EnvironmentRead,
    EnvironmentUpdate,
    ProductCreate,
    ProductRead,
    ProductUpdate,
    RegionCreate,
    RegionRead,
    RegionUpdate,
    UseCaseCreate,
    UseCaseRead,
    UseCaseUpdate,
)

regions_router = make_crud_router(
    model=Region,
    create_schema=RegionCreate,
    update_schema=RegionUpdate,
    read_schema=RegionRead,
    prefix="/api/regions",
    tag="regions",
)


def _resolve_applicable_regions(region_ids: list[int], db: Session) -> list[Region]:
    if not region_ids:
        return []
    regions = list(db.scalars(select(Region).where(Region.id.in_(region_ids))).all())
    missing = set(region_ids) - {r.id for r in regions}
    if missing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Region(s) not found: {sorted(missing)}")
    return regions


usecases_router = APIRouter(prefix="/api/usecases", tags=["usecases"])


def _commit_usecase_or_409(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="This code is already used by another Pattern for this Product."
        ) from exc


@usecases_router.get("", response_model=list[UseCaseRead])
def list_usecases(
    product_id: int | None = Query(default=None), db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> list[UseCase]:
    stmt = select(UseCase)
    if product_id is not None:
        stmt = stmt.where(UseCase.product_id == product_id)
    return list(db.scalars(stmt).all())


@usecases_router.post("", response_model=UseCaseRead, status_code=status.HTTP_201_CREATED)
def create_usecase(payload: UseCaseCreate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> UseCase:
    if db.get(Product, payload.product_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    data = payload.model_dump()
    region_ids = data.pop("applicable_region_ids", [])
    usecase = UseCase(**data)
    usecase.applicable_regions = _resolve_applicable_regions(region_ids, db)
    db.add(usecase)
    _commit_usecase_or_409(db)
    db.refresh(usecase)
    emit_audit_event(action="create", entity="usecases", entity_id=usecase.id, actor=current_user.username, after=serialize_model(usecase))
    return usecase


@usecases_router.get("/{usecase_id}", response_model=UseCaseRead)
def get_usecase(usecase_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> UseCase:
    usecase = db.get(UseCase, usecase_id)
    if usecase is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="usecases not found")
    return usecase


@usecases_router.put("/{usecase_id}", response_model=UseCaseRead)
def update_usecase(
    usecase_id: int, payload: UseCaseUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> UseCase:
    usecase = db.get(UseCase, usecase_id)
    if usecase is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="usecases not found")
    before = serialize_model(usecase)
    data = payload.model_dump(exclude_unset=True)
    if "product_id" in data and data["product_id"] is not None and db.get(Product, data["product_id"]) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    region_ids_set = "applicable_region_ids" in data
    region_ids = data.pop("applicable_region_ids", None)
    for field, value in data.items():
        setattr(usecase, field, value)
    if region_ids_set:
        usecase.applicable_regions = _resolve_applicable_regions(region_ids or [], db)
    _commit_usecase_or_409(db)
    db.refresh(usecase)
    emit_audit_event(
        action="update", entity="usecases", entity_id=usecase.id, actor=current_user.username, before=before, after=serialize_model(usecase)
    )
    return usecase


@usecases_router.delete("/{usecase_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_usecase(usecase_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> None:
    usecase = db.get(UseCase, usecase_id)
    if usecase is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="usecases not found")
    before = serialize_model(usecase)
    db.delete(usecase)
    db.commit()
    emit_audit_event(action="delete", entity="usecases", entity_id=usecase_id, actor=current_user.username, before=before)


business_units_router = make_crud_router(
    model=BusinessUnit,
    create_schema=BusinessUnitCreate,
    update_schema=BusinessUnitUpdate,
    read_schema=BusinessUnitRead,
    prefix="/api/business-units",
    tag="business-units",
)

environments_router = make_crud_router(
    model=Environment,
    create_schema=EnvironmentCreate,
    update_schema=EnvironmentUpdate,
    read_schema=EnvironmentRead,
    prefix="/api/environments",
    tag="environments",
)

products_router = make_crud_router(
    model=Product,
    create_schema=ProductCreate,
    update_schema=ProductUpdate,
    read_schema=ProductRead,
    prefix="/api/products",
    tag="products",
)
