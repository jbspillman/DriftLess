from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import emit_audit_event, serialize_model
from app.core.config import settings
from app.core.db import get_db
from app.core.deps import require_admin
from app.core.security import is_admin_via_allowlist, user_is_admin
from app.models.system_settings import SystemSettings
from app.models.user import User
from app.schemas.admin import AdminUserRead, AdminUserUpdate, SystemSettingsRead, SystemSettingsUpdate

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _user_admin_response(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "is_admin": user.is_admin,
        "is_admin_effective": user_is_admin(user),
        "is_admin_via_allowlist": is_admin_via_allowlist(user.username),
        "created_at": user.created_at,
    }


@router.get("/users", response_model=list[AdminUserRead])
def list_users(db: Session = Depends(get_db), _admin: User = Depends(require_admin)) -> list[dict]:
    users = db.scalars(select(User)).all()
    return [_user_admin_response(u) for u in users]


@router.put("/users/{user_id}", response_model=AdminUserRead)
def set_user_admin(
    user_id: int,
    payload: AdminUserUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
) -> dict:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    before = serialize_model(target)
    target.is_admin = payload.is_admin
    db.commit()
    db.refresh(target)
    emit_audit_event(
        action="update",
        entity="users",
        entity_id=target.id,
        actor=current_admin.username,
        before=before,
        after=serialize_model(target),
    )
    return _user_admin_response(target)


def _get_or_create_settings(db: Session) -> SystemSettings:
    row = db.get(SystemSettings, 1)
    if row is None:
        row = SystemSettings(id=1, syslog_host=settings.syslog_host, syslog_port=settings.syslog_port)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/settings", response_model=SystemSettingsRead)
def get_system_settings(db: Session = Depends(get_db), _admin: User = Depends(require_admin)) -> SystemSettings:
    return _get_or_create_settings(db)


@router.put("/settings", response_model=SystemSettingsRead)
def update_system_settings(
    payload: SystemSettingsUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
) -> SystemSettings:
    row = _get_or_create_settings(db)
    before = serialize_model(row)
    row.syslog_host = payload.syslog_host
    row.syslog_port = payload.syslog_port
    db.commit()
    db.refresh(row)
    emit_audit_event(
        action="update",
        entity="system-settings",
        entity_id=row.id,
        actor=current_admin.username,
        before=before,
        after=serialize_model(row),
    )
    return row
