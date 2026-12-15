from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import ProductVersion, Site, SiteApprovedDesign, UseCase
from app.models.user import User
from app.schemas.catalog import SiteApprovedDesignCreate, SiteApprovedDesignRead, SiteApprovedDesignCreateForUseCase

router = APIRouter(tags=["site-approved-designs"])


def _get_site_or_404(site_id: int, db: Session) -> Site:
    site = db.get(Site, site_id)
    if site is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Site not found")
    return site


def _get_usecase_or_404(usecase_id: int, db: Session) -> UseCase:
    usecase = db.get(UseCase, usecase_id)
    if usecase is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UseCase not found")
    return usecase


def _create_design(
    site_id: int, usecase_id: int, product_version_id: int, notes: str | None, db: Session, current_user: User
) -> SiteApprovedDesign:
    _get_site_or_404(site_id, db)
    usecase = _get_usecase_or_404(usecase_id, db)
    version = db.get(ProductVersion, product_version_id)
    if version is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product version not found")
    if usecase.product_id is not None and version.product_id != usecase.product_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="This Product Version does not belong to this Pattern's Product"
        )
    existing = db.scalars(
        select(SiteApprovedDesign).where(
            SiteApprovedDesign.site_id == site_id,
            SiteApprovedDesign.usecase_id == usecase_id,
            SiteApprovedDesign.product_version_id == product_version_id,
        )
    ).first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This design is already approved for this site")
    design = SiteApprovedDesign(site_id=site_id, usecase_id=usecase_id, product_version_id=product_version_id, notes=notes)
    db.add(design)
    db.commit()
    db.refresh(design)
    emit_audit_event(
        action="create", entity="site-approved-designs", entity_id=design.id, actor=current_user.username, after=serialize_model(design)
    )
    return design


@router.get("/api/sites/{site_id}/approved-designs", response_model=list[SiteApprovedDesignRead])
def list_approved_designs(
    site_id: int,
    usecase_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[SiteApprovedDesign]:
    _get_site_or_404(site_id, db)
    stmt = select(SiteApprovedDesign).where(SiteApprovedDesign.site_id == site_id)
    if usecase_id is not None:
        stmt = stmt.where(SiteApprovedDesign.usecase_id == usecase_id)
    return list(db.scalars(stmt).all())


@router.post("/api/sites/{site_id}/approved-designs", response_model=SiteApprovedDesignRead, status_code=status.HTTP_201_CREATED)
def create_approved_design(
    site_id: int,
    payload: SiteApprovedDesignCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> SiteApprovedDesign:
    return _create_design(site_id, payload.usecase_id, payload.product_version_id, payload.notes, db, current_user)


@router.get("/api/usecases/{usecase_id}/approved-designs", response_model=list[SiteApprovedDesignRead])
def list_approved_designs_for_usecase(
    usecase_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> list[SiteApprovedDesign]:
    _get_usecase_or_404(usecase_id, db)
    return list(db.scalars(select(SiteApprovedDesign).where(SiteApprovedDesign.usecase_id == usecase_id)).all())


@router.post(
    "/api/usecases/{usecase_id}/approved-designs", response_model=SiteApprovedDesignRead, status_code=status.HTTP_201_CREATED
)
def create_approved_design_for_usecase(
    usecase_id: int,
    payload: SiteApprovedDesignCreateForUseCase,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> SiteApprovedDesign:
    return _create_design(payload.site_id, usecase_id, payload.product_version_id, payload.notes, db, current_user)


@router.delete("/api/site-approved-designs/{design_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_approved_design(design_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> None:
    design = db.get(SiteApprovedDesign, design_id)
    if design is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approved design not found")
    before = serialize_model(design)
    db.delete(design)
    db.commit()
    emit_audit_event(action="delete", entity="site-approved-designs", entity_id=design_id, actor=current_user.username, before=before)
