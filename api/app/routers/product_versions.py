import json

import yaml
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Product, ProductVersion
from app.models.config_value import ConfigValue
from app.models.user import User
from app.schemas.catalog import (
    CopyVersionOverridesRequest,
    CopyVersionOverridesResult,
    ProductVersionCreate,
    ProductVersionRead,
    ProductVersionUpdate,
)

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


def _parse_spec_endpoints(spec_content: str) -> list[dict] | None:
    """Best-effort [{method, path, summary}] extraction from a swagger/
    OpenAPI spec's `paths` section - for Engineering to browse, never to
    auto-decide anything. Returns None (not an error) on anything that
    doesn't parse or doesn't look like an OpenAPI document."""
    try:
        document = yaml.safe_load(spec_content)
    except yaml.YAMLError:
        try:
            document = json.loads(spec_content)
        except json.JSONDecodeError:
            return None
    if not isinstance(document, dict):
        return None
    paths = document.get("paths")
    if not isinstance(paths, dict):
        return None
    http_methods = {"get", "put", "post", "delete", "patch", "options", "head"}
    endpoints: list[dict] = []
    for path, operations in paths.items():
        if not isinstance(operations, dict):
            continue
        for method, operation in operations.items():
            if method.lower() not in http_methods:
                continue
            summary = operation.get("summary") if isinstance(operation, dict) else None
            endpoints.append({"method": method.upper(), "path": path, "summary": summary})
    return endpoints or None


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
    current_user: User = Depends(require_admin),
) -> ProductVersion:
    _get_product_or_404(product_id, db)
    data = payload.model_dump()
    data["spec_endpoints"] = _parse_spec_endpoints(data["spec_content"])
    version = ProductVersion(product_id=product_id, **data)
    db.add(version)
    db.commit()
    db.refresh(version)
    emit_audit_event(
        action="create", entity="product-versions", entity_id=version.id, actor=current_user.username, after=serialize_model(version)
    )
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
    current_user: User = Depends(require_admin),
) -> ProductVersion:
    version = _get_version_or_404(version_id, db)
    before = serialize_model(version)
    data = payload.model_dump(exclude_unset=True)
    if "spec_content" in data:
        data["spec_endpoints"] = _parse_spec_endpoints(data["spec_content"])
    for field, value in data.items():
        setattr(version, field, value)
    db.commit()
    db.refresh(version)
    emit_audit_event(
        action="update",
        entity="product-versions",
        entity_id=version.id,
        actor=current_user.username,
        before=before,
        after=serialize_model(version),
    )
    return version


@router.delete("/api/product-versions/{version_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_version(
    version_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> None:
    version = _get_version_or_404(version_id, db)
    before = serialize_model(version)
    db.delete(version)
    db.commit()
    emit_audit_event(action="delete", entity="product-versions", entity_id=version_id, actor=current_user.username, before=before)


@router.post("/api/product-versions/{version_id}/copy-overrides-to", response_model=CopyVersionOverridesResult)
def copy_overrides_to(
    version_id: int,
    payload: CopyVersionOverridesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    """Copies ConfigValues specifically scoped to this version onto another
    version of the same product. Overrides with product_version_id=null
    (applying regardless of version via the normal layered resolution)
    are intentionally NOT copied - they already apply to the target
    version without any action needed.
    """
    source = _get_version_or_404(version_id, db)
    target = _get_version_or_404(payload.target_version_id, db)
    if source.id == target.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Source and target version must be different")
    if source.product_id != target.product_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Source and target version must belong to the same product"
        )

    source_values = db.scalars(select(ConfigValue).where(ConfigValue.product_version_id == source.id)).all()
    copied = 0
    skipped = 0
    for cv in source_values:
        duplicate = db.scalars(
            select(ConfigValue).where(
                ConfigValue.setting_id == cv.setting_id,
                ConfigValue.region_id == cv.region_id,
                ConfigValue.site_id == cv.site_id,
                ConfigValue.business_unit_id == cv.business_unit_id,
                ConfigValue.usecase_id == cv.usecase_id,
                ConfigValue.product_version_id == target.id,
                ConfigValue.environment_id == cv.environment_id,
                ConfigValue.namespace_type == cv.namespace_type,
            )
        ).first()
        if duplicate is not None:
            skipped += 1
            continue
        new_cv = ConfigValue(
            setting_id=cv.setting_id,
            region_id=cv.region_id,
            site_id=cv.site_id,
            business_unit_id=cv.business_unit_id,
            usecase_id=cv.usecase_id,
            product_version_id=target.id,
            environment_id=cv.environment_id,
            namespace_type=cv.namespace_type,
            value=cv.value,
            notes=cv.notes,
            change_request_ref=cv.change_request_ref,
            created_by=current_user.username,
        )
        db.add(new_cv)
        db.flush()
        emit_audit_event(
            action="create", entity="config-values", entity_id=new_cv.id, actor=current_user.username, after=serialize_model(new_cv)
        )
        copied += 1
    db.commit()
    return {"copied": copied, "skipped": skipped}
