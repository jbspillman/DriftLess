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
    site_number: str


class SiteUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    site_number: str | None = None


class SiteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    region_id: int
    code: str
    name: str
    site_number: str


class UseCaseCreate(BaseModel):
    product_id: int
    code: str
    name: str
    # Empty/omitted = applies to every region (same empty-means-all
    # convention as ConfigSetting.applicable_version_ids).
    applicable_region_ids: list[int] = []


class UseCaseUpdate(BaseModel):
    # product_id IS editable here (unlike ConfigSetting, where it's fixed at
    # creation) specifically so existing pre-this-column rows can be
    # assigned one after the fact - not meant to be reassigned routinely.
    product_id: int | None = None
    code: str | None = None
    name: str | None = None
    applicable_region_ids: list[int] | None = None


class UseCaseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int | None
    code: str
    name: str
    applicable_region_ids: list[int]
    effective_applicable_region_ids: list[int]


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


class SiteApprovedDesignCreate(BaseModel):
    usecase_id: int
    product_version_id: int
    notes: str | None = None


class SiteApprovedDesignCreateForUseCase(BaseModel):
    site_id: int
    product_version_id: int
    notes: str | None = None


class SiteApprovedDesignRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    site_id: int
    usecase_id: int
    product_version_id: int
    notes: str | None
