from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Region, Site
from app.models.user import User
from app.schemas.catalog import SiteCreate, SiteRead, SiteUpdate

router = APIRouter(tags=["sites"])


def _get_region_or_404(region_id: int, db: Session) -> Region:
    region = db.get(Region, region_id)
    if region is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Region not found")
    return region


def _get_site_or_404(site_id: int, db: Session) -> Site:
    site = db.get(Site, site_id)
    if site is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Site not found")
    return site


@router.get("/api/regions/{region_id}/sites", response_model=list[SiteRead])
def list_sites(
    region_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)
) -> list[Site]:
    _get_region_or_404(region_id, db)
    return list(db.scalars(select(Site).where(Site.region_id == region_id)).all())


@router.post("/api/regions/{region_id}/sites", response_model=SiteRead, status_code=status.HTTP_201_CREATED)
def create_site(
    region_id: int, payload: SiteCreate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> Site:
    _get_region_or_404(region_id, db)
    site = Site(region_id=region_id, **payload.model_dump())
    db.add(site)
    db.commit()
    db.refresh(site)
    emit_audit_event(action="create", entity="sites", entity_id=site.id, actor=current_user.username, after=serialize_model(site))
    return site


@router.get("/api/sites/{site_id}", response_model=SiteRead)
def get_site(site_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> Site:
    return _get_site_or_404(site_id, db)


@router.put("/api/sites/{site_id}", response_model=SiteRead)
def update_site(
    site_id: int, payload: SiteUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> Site:
    site = _get_site_or_404(site_id, db)
    before = serialize_model(site)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(site, field, value)
    db.commit()
    db.refresh(site)
    emit_audit_event(
        action="update", entity="sites", entity_id=site.id, actor=current_user.username, before=before, after=serialize_model(site)
    )
    return site


@router.delete("/api/sites/{site_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_site(site_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> None:
    site = _get_site_or_404(site_id, db)
    before = serialize_model(site)
    db.delete(site)
    db.commit()
    emit_audit_event(action="delete", entity="sites", entity_id=site_id, actor=current_user.username, before=before)
