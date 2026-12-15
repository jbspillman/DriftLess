from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers.admin import router as admin_router
from app.routers.auth import router as auth_router
from app.routers.catalog import (
    business_units_router,
    environments_router,
    products_router,
    regions_router,
    usecases_router,
)
from app.routers.config_settings import router as config_settings_router
from app.routers.config_values import router as config_values_router
from app.routers.file_clusters import router as file_clusters_router
from app.routers.global_default import router as global_defaults_router
from app.routers.namespaces import router as namespaces_router
from app.routers.placeholder_doc import router as placeholder_docs_router
from app.routers.product_versions import router as product_versions_router
from app.routers.resolve import router as resolve_router
from app.routers.site_approved_designs import router as site_approved_designs_router
from app.routers.sites import router as sites_router

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(regions_router)
app.include_router(business_units_router)
app.include_router(sites_router)
app.include_router(usecases_router)
app.include_router(environments_router)
app.include_router(products_router)
app.include_router(product_versions_router)
app.include_router(file_clusters_router)
app.include_router(global_defaults_router)
app.include_router(namespaces_router)
app.include_router(placeholder_docs_router)
app.include_router(config_settings_router)
app.include_router(config_values_router)
app.include_router(resolve_router)
app.include_router(site_approved_designs_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "app": settings.app_name}
