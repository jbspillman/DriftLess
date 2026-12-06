from pydantic import BaseModel, ConfigDict


class RegionCreate(BaseModel):
    code: str
    name: str


class RegionUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class RegionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class SiteCreate(BaseModel):
    code: str
    name: str


class SiteUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class SiteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    region_id: int
    code: str
    name: str


class UseCaseCreate(BaseModel):
    code: str
    name: str


class UseCaseUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class UseCaseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class BusinessUnitCreate(BaseModel):
    code: str
    name: str


class BusinessUnitUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class BusinessUnitRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class EnvironmentCreate(BaseModel):
    code: str
    name: str


class EnvironmentUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class EnvironmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class ProductCreate(BaseModel):
    code: str
    name: str


class ProductUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class ProductVersionCreate(BaseModel):
    version: str
    spec_content: str


class ProductVersionUpdate(BaseModel):
    version: str | None = None
    spec_content: str | None = None


class ProductVersionEndpoint(BaseModel):
    method: str
    path: str
    summary: str | None = None


class ProductVersionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    version: str
    spec_content: str
    spec_endpoints: list[ProductVersionEndpoint] | None


class CopyVersionOverridesRequest(BaseModel):
    target_version_id: int


class CopyVersionOverridesResult(BaseModel):
    copied: int
    skipped: int


class FileClusterCreate(BaseModel):
    name: str
    product_version_id: int
    environment_id: int


class FileClusterUpdate(BaseModel):
    name: str | None = None
    product_version_id: int | None = None
    environment_id: int | None = None


class FileClusterRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    site_id: int
    product_version_id: int
    environment_id: int
