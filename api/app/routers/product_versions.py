from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Product, ProductVersion
from app.models.user import User
from app.schemas.catalog import ProductVersionCreate, ProductVersionRead, ProductVersionUpdate

router = APIRouter(tags=["product-versions"])


def _get_product_or_404(product_id: int, db: Session) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return product


def _get_version_or_404(version_id: int, db: Session) -> ProductVersion:
    version = db.get(ProductVersion, version_id)
    if version is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product version not found")
    return version


@router.get("/api/products/{product_id}/versions", response_model=list[ProductVersionRead])
def list_versions(
    product_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> list[ProductVersion]:
    _get_product_or_404(product_id, db)
    return list(db.scalars(select(ProductVersion).where(ProductVersion.product_id == product_id)).all())


@router.post(
    "/api/products/{product_id}/versions",
    response_model=ProductVersionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_version(
    product_id: int,
    payload: ProductVersionCreate,
    db: Session = Depends(get_db),
    _user: User = Depends(require_admin),
) -> ProductVersion:
    _get_product_or_404(product_id, db)
    version = ProductVersion(product_id=product_id, **payload.model_dump())
    db.add(version)
    db.commit()
    db.refresh(version)
    return version


@router.get("/api/product-versions/{version_id}", response_model=ProductVersionRead)
def get_version(
    version_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> ProductVersion:
    return _get_version_or_404(version_id, db)


@router.put("/api/product-versions/{version_id}", response_model=ProductVersionRead)
def update_version(
    version_id: int,
    payload: ProductVersionUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(require_admin),
) -> ProductVersion:
    version = _get_version_or_404(version_id, db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(version, field, value)
    db.commit()
    db.refresh(version)
    return version


@router.delete("/api/product-versions/{version_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_version(
    version_id: int, db: Session = Depends(get_db), _user: User = Depends(require_admin)
) -> None:
    version = _get_version_or_404(version_id, db)
    db.delete(version)
    db.commit()
