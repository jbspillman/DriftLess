from app.core.crud import make_crud_router
from app.models.catalog import Environment, Product, Region, UseCase
from app.schemas.catalog import (
    EnvironmentCreate,
    EnvironmentRead,
    EnvironmentUpdate,
    ProductCreate,
    ProductRead,
    ProductUpdate,
    RegionCreate,
    RegionRead,
    RegionUpdate,
    UseCaseCreate,
    UseCaseRead,
    UseCaseUpdate,
)

regions_router = make_crud_router(
    model=Region,
    create_schema=RegionCreate,
    update_schema=RegionUpdate,
    read_schema=RegionRead,
    prefix="/api/regions",
    tag="regions",
)

usecases_router = make_crud_router(
    model=UseCase,
    create_schema=UseCaseCreate,
    update_schema=UseCaseUpdate,
    read_schema=UseCaseRead,
    prefix="/api/usecases",
    tag="usecases",
)

environments_router = make_crud_router(
    model=Environment,
    create_schema=EnvironmentCreate,
    update_schema=EnvironmentUpdate,
    read_schema=EnvironmentRead,
    prefix="/api/environments",
    tag="environments",
)

products_router = make_crud_router(
    model=Product,
    create_schema=ProductCreate,
    update_schema=ProductUpdate,
    read_schema=ProductRead,
    prefix="/api/products",
    tag="products",
)
