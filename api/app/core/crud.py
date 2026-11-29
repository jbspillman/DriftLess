from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.user import User


def make_crud_router(
    *,
    model: type[Any],
    create_schema: type[BaseModel],
    update_schema: type[BaseModel],
    read_schema: type[BaseModel],
    prefix: str,
    tag: str,
) -> APIRouter:
    """Builds a standard list/create/get/update/delete router for a flat catalog model.

    Reads require any logged-in user; writes require the admin allowlist
    and emit a syslog audit event.
    """
    router = APIRouter(prefix=prefix, tags=[tag])

    @router.get("", response_model=list[read_schema])
    def list_items(db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> list[Any]:
        return list(db.scalars(select(model)).all())

    @router.post("", response_model=read_schema, status_code=status.HTTP_201_CREATED)
    def create_item(
        payload: create_schema,  # type: ignore[valid-type]
        db: Session = Depends(get_db),
        current_user: User = Depends(require_admin),
    ) -> Any:
        item = model(**payload.model_dump())
        db.add(item)
        db.commit()
        db.refresh(item)
        emit_audit_event(action="create", entity=tag, entity_id=item.id, actor=current_user.username, after=serialize_model(item))
        return item

    @router.get("/{item_id}", response_model=read_schema)
    def get_item(item_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)) -> Any:
        item = db.get(model, item_id)
        if item is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{tag} not found")
        return item

    @router.put("/{item_id}", response_model=read_schema)
    def update_item(
        item_id: int,
        payload: update_schema,  # type: ignore[valid-type]
        db: Session = Depends(get_db),
        current_user: User = Depends(require_admin),
    ) -> Any:
        item = db.get(model, item_id)
        if item is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{tag} not found")
        before = serialize_model(item)
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(item, field, value)
        db.commit()
        db.refresh(item)
        emit_audit_event(
            action="update", entity=tag, entity_id=item.id, actor=current_user.username, before=before, after=serialize_model(item)
        )
        return item

    @router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_item(
        item_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)
    ) -> None:
        item = db.get(model, item_id)
        if item is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{tag} not found")
        before = serialize_model(item)
        db.delete(item)
        db.commit()
        emit_audit_event(action="delete", entity=tag, entity_id=item_id, actor=current_user.username, before=before)

    return router
