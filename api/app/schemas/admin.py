from datetime import datetime

from pydantic import BaseModel


class AdminUserRead(BaseModel):
    id: int
    username: str
    is_admin: bool  # DB-stored grant - what this panel toggles
    is_admin_effective: bool  # combined with the env allowlist
    is_admin_via_allowlist: bool  # env allowlist grant alone - can't be revoked here
    created_at: datetime


class AdminUserUpdate(BaseModel):
    is_admin: bool


class SystemSettingsRead(BaseModel):
    syslog_host: str
    syslog_port: int


class SystemSettingsUpdate(BaseModel):
    syslog_host: str
    syslog_port: int
