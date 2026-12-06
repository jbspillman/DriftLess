from pydantic import BaseModel, ConfigDict

from app.models.namespace import NamespaceType


class NamespaceCreate(BaseModel):
    name: str
    type: NamespaceType
    usecase_id: int | None = None
    uuid: str | None = None


class NamespaceUpdate(BaseModel):
    name: str | None = None
    type: NamespaceType | None = None
    usecase_id: int | None = None
    uuid: str | None = None


class NamespaceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    cluster_id: int
    name: str
    type: NamespaceType
    usecase_id: int | None
    uuid: str | None
