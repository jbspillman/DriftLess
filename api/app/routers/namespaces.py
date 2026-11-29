from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import FileCluster, UseCase
from app.models.namespace import Namespace
from app.models.user import User
from app.schemas.namespace import NamespaceCreate, NamespaceRead, NamespaceUpdate

router = APIRouter(tags=["namespaces"])


def _get_cluster_or_404(cluster_id: int, db: Session) -> FileCluster:
    cluster = db.get(FileCluster, cluster_id)
    if cluster is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File cluster not found")
    return cluster


def _get_namespace_or_404(namespace_id: int, db: Session) -> Namespace:
    namespace = db.get(Namespace, namespace_id)
    if namespace is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Namespace not found")
    return namespace


def _assert_usecase_exists(data: dict, db: Session) -> None:
    if "usecase_id" in data and data["usecase_id"] is not None:
        if db.get(UseCase, data["usecase_id"]) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UseCase not found")


@router.get("/api/clusters/{cluster_id}/namespaces", response_model=list[NamespaceRead])
def list_namespaces(cluster_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> list[Namespace]:
    _get_cluster_or_404(cluster_id, db)
    return list(db.scalars(select(Namespace).where(Namespace.cluster_id == cluster_id)).all())


@router.post("/api/clusters/{cluster_id}/namespaces", response_model=NamespaceRead, status_code=status.HTTP_201_CREATED)
def create_namespace(
    cluster_id: int, payload: NamespaceCreate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> Namespace:
    _get_cluster_or_404(cluster_id, db)
    data = payload.model_dump(mode="json")
    _assert_usecase_exists(data, db)
    namespace = Namespace(cluster_id=cluster_id, **data)
    db.add(namespace)
    db.commit()
    db.refresh(namespace)
    emit_audit_event(
        action="create", entity="namespaces", entity_id=namespace.id, actor=current_user.username, after=serialize_model(namespace)
    )
    return namespace


@router.get("/api/namespaces/{namespace_id}", response_model=NamespaceRead)
def get_namespace(namespace_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> Namespace:
    return _get_namespace_or_404(namespace_id, db)


@router.put("/api/namespaces/{namespace_id}", response_model=NamespaceRead)
def update_namespace(
    namespace_id: int, payload: NamespaceUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
) -> Namespace:
    namespace = _get_namespace_or_404(namespace_id, db)
    before = serialize_model(namespace)
    data = payload.model_dump(exclude_unset=True, mode="json")
    _assert_usecase_exists(data, db)
    for field, value in data.items():
        setattr(namespace, field, value)
    db.commit()
    db.refresh(namespace)
    emit_audit_event(
        action="update",
        entity="namespaces",
        entity_id=namespace.id,
        actor=current_user.username,
        before=before,
        after=serialize_model(namespace),
    )
    return namespace


@router.delete("/api/namespaces/{namespace_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_namespace(namespace_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> None:
    namespace = _get_namespace_or_404(namespace_id, db)
    before = serialize_model(namespace)
    db.delete(namespace)
    db.commit()
    emit_audit_event(action="delete", entity="namespaces", entity_id=namespace_id, actor=current_user.username, before=before)
