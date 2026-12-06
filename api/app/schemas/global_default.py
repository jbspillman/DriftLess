from typing import Any

from pydantic import BaseModel, ConfigDict


class GlobalDefaultCreate(BaseModel):
    code: str
    name: str
    value: Any
    description: str | None = None


class GlobalDefaultUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    value: Any = None
    description: str | None = None


class GlobalDefaultRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    value: Any
    description: str | None
