from pydantic import BaseModel, ConfigDict


class PlaceholderDocCreate(BaseModel):
    code: str
    name: str
    description: str | None = None
    how_to_find: str | None = None


class PlaceholderDocUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    description: str | None = None
    how_to_find: str | None = None


class PlaceholderDocRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    description: str | None
    how_to_find: str | None
