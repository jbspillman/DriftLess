from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Environment, FileCluster, ProductVersion, Site
from app.models.user import User
from app.schemas.catalog import FileClusterCreate, FileClusterRead, FileClusterUpdate

router = APIRouter(tags=["file-clusters"])


def _get_site_or_404(site_id: int, db: Session) -> Site:
    site = db.get(Site, site_id)
    if site is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Site not found")
    return site


def _get_cluster_or_404(cluster_id: int, db: Session) -> FileCluster:
    cluster = db.get(FileCluster, cluster_id)
    if cluster is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File cluster not found")
    return cluster


def _assert_version_and_environment_exist(data: dict, db: Session) -> None:
    if "product_version_id" in data and data["product_version_id"] is not None:
        if db.get(ProductVersion, data["product_version_id"]) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product version not found")
    if "environment_id" in data and data["environment_id"] is not None:
        if db.get(Environment, data["environment_id"]) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Environment not found")


@router.get("/api/sites/{site_id}/clusters", response_model=list[FileClusterRead])
def list_clusters(site_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> list[FileCluster]:
    _get_site_or_404(site_id, db)
    return list(db.scalars(select(FileCluster).where(FileCluster.site_id == site_id)).all())


@router.post("/api/sites/{site_id}/clusters", response_model=FileClusterRead, status_code=status.HTTP_201_CREATED)
def create_cluster(
    site_id: int, payload: FileClusterCreate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> FileCluster:
    _get_site_or_404(site_id, db)
    data = payload.model_dump()
    _assert_version_and_environment_exist(data, db)
    cluster = FileCluster(site_id=site_id, **data)
    db.add(cluster)
    db.commit()
    db.refresh(cluster)
    emit_audit_event(
        action="create", entity="file-clusters", entity_id=cluster.id, actor=current_user.username, after=serialize_model(cluster)
    )
    return cluster


@router.get("/api/clusters/{cluster_id}", response_model=FileClusterRead)
def get_cluster(cluster_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> FileCluster:
    return _get_cluster_or_404(cluster_id, db)


@router.put("/api/clusters/{cluster_id}", response_model=FileClusterRead)
def update_cluster(
    cluster_id: int, payload: FileClusterUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> FileCluster:
    cluster = _get_cluster_or_404(cluster_id, db)
    before = serialize_model(cluster)
    data = payload.model_dump(exclude_unset=True)
    _assert_version_and_environment_exist(data, db)
    for field, value in data.items():
        setattr(cluster, field, value)
    db.commit()
    db.refresh(cluster)
    emit_audit_event(
        action="update",
        entity="file-clusters",
        entity_id=cluster.id,
        actor=current_user.username,
        before=before,
        after=serialize_model(cluster),
    )
    return cluster


@router.delete("/api/clusters/{cluster_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cluster(cluster_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> None:
    cluster = _get_cluster_or_404(cluster_id, db)
    before = serialize_model(cluster)
    db.delete(cluster)
    db.commit()
    emit_audit_event(action="delete", entity="file-clusters", entity_id=cluster_id, actor=current_user.username, before=before)
